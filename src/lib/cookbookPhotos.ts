/**
 * 쿡북 기록 사진 — 여행 사진(src/lib/tripPhotos.ts)과 같은 방식 (v1.19.65).
 *
 * CookEntry.photoUrl 문자열 하나로 가리킨다.
 *   - `local:<id>`  이 기기(IndexedDB)에만 있는 사진 — SQL 실행 전·게스트·오프라인
 *   - `<id>.jpg`    Supabase Storage 비공개 버킷(cookbook-photos)의 경로.
 *                   어느 쿡북 공간·기록 것인지는 cookbook_photos 표가 들고 있고,
 *                   표·버킷 권한 규칙이 쿡북 멤버만 보게 막는다(supabase/cookbook.sql).
 * 표시는 서명 URL(1시간)로 한다. 기기에만 있던 사진은 표·버킷이 준비되면
 * migrateLocalCookbookPhotos 가 올려서 경로로 바꾼다.
 */

import { supabase } from './supabase';
import {
  deleteLocalPhoto,
  forgetSignedPhoto,
  isLocalPhoto,
  peekPhotoUrls,
  readLocalPhoto,
  rememberPhotoBytes,
  resolvePhotoUrls,
} from './tripPhotos';

export const COOKBOOK_PHOTO_BUCKET = 'cookbook-photos';

function newPhotoId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 사진을 버킷에 올리고 경로를 돌려준다.
 * 메타데이터 행을 먼저 넣어야 버킷 권한 규칙이 "어느 쿡북 사진인지"를 알 수 있다.
 * 업로드가 실패하면 행을 지워 빈 참조가 남지 않게 한다.
 */
export async function uploadCookbookPhoto(
  spaceId: string,
  entryId: string,
  blob: Blob,
  myEmail: string,
): Promise<string> {
  const id = newPhotoId();
  const path = `${id}.jpg`;
  const { error: rowError } = await supabase.from('cookbook_photos').insert({
    id,
    ledger_id: spaceId,
    entry_id: entryId,
    storage_path: path,
    created_by: myEmail.toLowerCase(),
  });
  if (rowError) throw rowError;
  const { error: uploadError } = await supabase.storage
    .from(COOKBOOK_PHOTO_BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (uploadError) {
    await supabase.from('cookbook_photos').delete().eq('id', id);
    (uploadError as { photoStage?: string }).photoStage = 'storage';
    throw uploadError;
  }
  rememberPhotoBytes(COOKBOOK_PHOTO_BUCKET, path, blob);
  return path;
}

/** 사진 한 장 삭제 — 기기 사진은 기기에서, 클라우드 사진은 행·파일 모두 (실패해도 화면에서는 뺀다) */
export async function deleteCookbookPhoto(ref: string): Promise<void> {
  if (!ref || /^https?:\/\//.test(ref)) return;
  if (isLocalPhoto(ref)) {
    await deleteLocalPhoto(ref).catch(() => undefined);
    return;
  }
  await supabase.from('cookbook_photos').delete().eq('storage_path', ref);
  await supabase.storage.from(COOKBOOK_PHOTO_BUCKET).remove([ref]);
  forgetSignedPhoto(COOKBOOK_PHOTO_BUCKET, ref);
}

/** 사진 참조 목록을 화면에 쓸 주소로 바꾼다 (못 찾으면 null — 자리 표시로 물러난다) */
export async function resolveCookbookPhotoUrls(refs: string[]): Promise<(string | null)[]> {
  const urls = await resolvePhotoUrls(
    refs.map((ref) => (/^https?:\/\//.test(ref) ? '' : ref)),
    COOKBOOK_PHOTO_BUCKET,
  );
  return refs.map((ref, index) => (/^https?:\/\//.test(ref) ? ref : urls[index]));
}

/**
 * 기기에만 있던 기록 사진을 클라우드로 올린다 (표·버킷 준비 후).
 * 하나라도 실패하면(인프라 없음·권한·오프라인) 그 자리에서 멈추고,
 * 바꾼 기록만 돌려준다. 바뀐 게 없으면 빈 배열.
 */
export async function migrateLocalCookbookPhotos<T extends { id: string; photoUrl: string }>(
  spaceId: string,
  entries: T[],
  myEmail: string,
): Promise<T[]> {
  const changed: T[] = [];
  for (const entry of entries) {
    if (!isLocalPhoto(entry.photoUrl)) continue;
    const blob = await readLocalPhoto(entry.photoUrl).catch(() => null);
    if (!blob) continue;
    try {
      const path = await uploadCookbookPhoto(spaceId, entry.id, blob, myEmail);
      changed.push({ ...entry, photoUrl: path });
      await deleteLocalPhoto(entry.photoUrl).catch(() => undefined);
    } catch {
      break;
    }
  }
  return changed;
}

/* ------------------------------------------------------------------ 메뉴 사진 구하기 */

/**
 * AI 자동완성 때 사진이 비어 있으면 음식 이름으로 메뉴 사진 한 장을 구한다.
 *
 * 예전엔 Openverse만 찾았는데, 익명 검색 한도가 하루 10회라 몇 번 눌러 보면
 * 429로 막혀 "사진은 구하지 못했어요"가 떴다. 그래서 한도가 넉넉한 곳부터 찾는다.
 *   1. 위키백과(한국어→영어) 문서 대표 사진 — 음식 이름과 정확히 맞는 메뉴 사진
 *   2. Wikimedia Commons 검색 — 자유 라이선스(CC0·PD·CC BY·CC BY-SA)만
 *   3. Openverse — 마지막 수단이라 검색 한 번만 쓴다
 * 받은 사진은 직접 고른 사진과 똑같이 줄여서 기록과 함께 저장되므로, 원본 주소가
 * 나중에 사라져도 기록 사진은 남는다. 못 구하면 null — 기존 동작 그대로 둔다.
 */
export interface MenuPhoto {
  blob: Blob;
  /** 화면에 보여 줄 출처 문구 (예: "Wikimedia Commons · CC BY-SA 4.0") */
  credit: string;
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function downloadImage(url: string): Promise<Blob | null> {
  try {
    const response = await fetchWithTimeout(url, 10000);
    if (!response.ok) return null;
    const blob = await response.blob();
    /* 너무 작으면 썸네일·깨진 파일일 수 있어 버린다 */
    if (!blob.type.startsWith('image/') || blob.size < 8000) return null;
    return blob;
  } catch {
    return null;
  }
}

const stripHtml = (value: string) =>
  value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/** 위키백과 문서 대표 사진 — 음식 이름 문서가 있으면 그 사진이 곧 메뉴 사진이다 */
async function wikipediaPhoto(title: string): Promise<MenuPhoto | null> {
  for (const lang of ['ko', 'en']) {
    try {
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        prop: 'pageimages',
        piprop: 'thumbnail',
        pithumbsize: '1200',
        redirects: '1',
        titles: title,
        origin: '*',
      });
      const response = await fetchWithTimeout(
        `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`,
        8000,
      );
      if (!response.ok) continue;
      const data = (await response.json()) as {
        query?: { pages?: Record<string, { thumbnail?: { source?: string; width?: number } }> };
      };
      const page = Object.values(data.query?.pages ?? {})[0];
      const source = page?.thumbnail?.source;
      if (!source || (page.thumbnail?.width ?? 0) < 400) continue;
      const blob = await downloadImage(source.split('?')[0]);
      if (blob) return { blob, credit: '위키백과 대표 사진' };
    } catch {
      continue;
    }
  }
  return null;
}

interface CommonsInfo {
  thumburl?: string;
  url?: string;
  width?: number;
  mime?: string;
  extmetadata?: Record<string, { value?: string }>;
}

/** Wikimedia Commons 검색 — 출처를 적어 주는 조건으로 쓸 수 있는 라이선스만 받는다 */
async function commonsPhoto(query: string): Promise<MenuPhoto | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        generator: 'search',
        gsrsearch: `${query} filetype:bitmap`,
        gsrnamespace: '6',
        gsrlimit: '12',
        prop: 'imageinfo',
        iiprop: 'url|size|mime|extmetadata',
        iiurlwidth: '1200',
        origin: '*',
      });
      const response = await fetchWithTimeout(
        `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
        8000,
      );
      if (!response.ok) return null;
      const data = (await response.json()) as {
        error?: { code?: string };
        query?: { pages?: Record<string, { index?: number; imageinfo?: CommonsInfo[] }> };
      };
      /* 검색이 붐빌 때(cirrussearch-too-busy)는 잠깐 쉬었다 한 번만 다시 묻는다 */
      if (data.error) {
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      const infos = Object.values(data.query?.pages ?? {})
        .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
        .map((page) => page.imageinfo?.[0])
        .filter((info): info is CommonsInfo => Boolean(info));
      for (const info of infos) {
        if (info.mime !== 'image/jpeg' && info.mime !== 'image/png') continue;
        if ((info.width ?? 0) < 700) continue;
        const license = info.extmetadata?.LicenseShortName?.value ?? '';
        if (!/^(CC0|Public domain|PD|CC BY(?!-NC|-ND))/i.test(license)) continue;
        const blob = await downloadImage(info.thumburl ?? info.url ?? '');
        if (!blob) continue;
        const artist = stripHtml(info.extmetadata?.Artist?.value ?? '');
        return {
          blob,
          credit: `Wikimedia Commons · ${license}${artist ? ` · ${artist}` : ''}`,
        };
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

interface OpenverseResult {
  url?: string;
  thumbnail?: string;
  license?: string;
  creator?: string;
  width?: number;
}

/** Openverse — 익명 검색 한도(하루 10회)가 있어 마지막에 한 번만 쓴다 */
async function openversePhoto(query: string): Promise<MenuPhoto | null> {
  try {
    const params = new URLSearchParams({
      q: query,
      /* 출처 문구를 함께 보여 주므로 CC BY·CC BY-SA까지 넓혀야 한식 사진이 잡힌다 */
      license: 'cc0,pdm,by,by-sa',
      extension: 'jpg,png',
      mature: 'false',
      page_size: '12',
    });
    const response = await fetchWithTimeout(
      `https://api.openverse.org/v1/images/?${params.toString()}`,
      8000,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { results?: OpenverseResult[] };
    const candidates = (data.results ?? [])
      .filter((result) => result.url || result.thumbnail)
      .sort((a, b) => Number((b.width ?? 0) >= 700) - Number((a.width ?? 0) >= 700));
    for (const candidate of candidates.slice(0, 3)) {
      const blob =
        (candidate.url ? await downloadImage(candidate.url) : null) ??
        (candidate.thumbnail ? await downloadImage(candidate.thumbnail) : null);
      if (!blob) continue;
      const license = (candidate.license ?? '').toUpperCase();
      return {
        blob,
        credit: `Openverse${license ? ` · ${license}` : ''}${
          candidate.creator ? ` · ${candidate.creator}` : ''
        }`,
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 메뉴 사진 한 장을 구한다 (못 구하면 null).
 * queries[0]은 AI가 준 영어 검색어, title은 음식 이름이다.
 * 긴 검색어는 단어 전부를 요구해 결과가 비기 쉬워 앞 두 단어만으로도 찾는다.
 */
export async function fetchMenuPhoto(queries: string[], title = ''): Promise<MenuPhoto | null> {
  const cleaned = [...new Set(queries.map((query) => query.trim()).filter(Boolean))];
  const name = (title || cleaned[1] || '').trim();
  if (name) {
    const fromWikipedia = await wikipediaPhoto(name);
    if (fromWikipedia) return fromWikipedia;
  }
  const searchTerms = [
    ...new Set(
      [cleaned[0], cleaned[0]?.split(/\s+/).slice(0, 2).join(' '), name].filter(
        (term): term is string => Boolean(term),
      ),
    ),
  ];
  for (const term of searchTerms) {
    const fromCommons = await commonsPhoto(term);
    if (fromCommons) return fromCommons;
  }
  if (searchTerms.length) return openversePhoto(searchTerms[searchTerms.length - 1]);
  return null;
}

/** 캐시에 있는 주소만 즉시 돌려준다 (첫 화면 자리 표시 방지) */
export function peekCookbookPhotoUrls(refs: string[]): (string | null)[] {
  const urls = peekPhotoUrls(
    refs.map((ref) => (/^https?:\/\//.test(ref) ? '' : ref)),
    COOKBOOK_PHOTO_BUCKET,
  );
  return refs.map((ref, index) => (/^https?:\/\//.test(ref) ? ref : urls[index]));
}
