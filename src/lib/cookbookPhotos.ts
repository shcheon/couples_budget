/**
 * 쿡북 기록 사진 — 여행 사진(src/lib/tripPhotos.ts)과 같은 방식 (v1.19.65).
 *
 * CookEntry.photoUrl 문자열 하나로 가리킨다. 사진은 최대 3장까지,
 * 참조를 줄바꿈으로 이어 붙여 담는다(한 장이면 참조 하나 그대로).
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

/** 기록·도전 하나에 넣을 수 있는 사진 장수 */
export const COOKBOOK_PHOTO_MAX = 3;

/** photoUrl 문자열(줄바꿈으로 이은 참조들)을 참조 목록으로 */
export function splitCookbookPhotoRefs(photoUrl: string): string[] {
  return photoUrl
    .split('\n')
    .map((ref) => ref.trim())
    .filter(Boolean)
    .slice(0, COOKBOOK_PHOTO_MAX);
}

/** 참조 목록을 photoUrl 문자열로 (최대 3장) */
export function joinCookbookPhotoRefs(refs: string[]): string {
  return refs.filter(Boolean).slice(0, COOKBOOK_PHOTO_MAX).join('\n');
}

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

/** photoUrl 문자열에 든 사진 전부 삭제 */
export async function deleteCookbookPhotos(photoUrl: string): Promise<void> {
  for (const ref of splitCookbookPhotoRefs(photoUrl)) {
    await deleteCookbookPhoto(ref).catch(() => undefined);
  }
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
    const refs = splitCookbookPhotoRefs(entry.photoUrl);
    if (!refs.some(isLocalPhoto)) continue;
    const nextRefs = [...refs];
    let entryChanged = false;
    let failed = false;
    for (let index = 0; index < nextRefs.length; index += 1) {
      const ref = nextRefs[index];
      if (!isLocalPhoto(ref)) continue;
      const blob = await readLocalPhoto(ref).catch(() => null);
      if (!blob) continue;
      try {
        nextRefs[index] = await uploadCookbookPhoto(spaceId, entry.id, blob, myEmail);
        entryChanged = true;
        await deleteLocalPhoto(ref).catch(() => undefined);
      } catch {
        failed = true;
        break;
      }
    }
    if (entryChanged) changed.push({ ...entry, photoUrl: joinCookbookPhotoRefs(nextRefs) });
    if (failed) break;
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
