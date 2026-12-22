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

/** 캐시에 있는 주소만 즉시 돌려준다 (첫 화면 자리 표시 방지) */
export function peekCookbookPhotoUrls(refs: string[]): (string | null)[] {
  const urls = peekPhotoUrls(
    refs.map((ref) => (/^https?:\/\//.test(ref) ? '' : ref)),
    COOKBOOK_PHOTO_BUCKET,
  );
  return refs.map((ref, index) => (/^https?:\/\//.test(ref) ? ref : urls[index]));
}
