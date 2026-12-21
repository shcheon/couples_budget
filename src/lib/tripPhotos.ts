/**
 * 여행 사진 — 피드 카드 사진 자리에 실제 사진을 넣는다 (v1.19.63).
 *
 * 사진 한 장은 UserTrip.photos 안의 문자열 하나로 가리킨다.
 *   - `local:<id>`      이 기기(IndexedDB)에만 있는 사진 — SQL 실행 전·게스트·오프라인
 *   - `<id>.jpg`        Supabase Storage 비공개 버킷(trip-photos)의 경로.
 *                       어느 여행 것인지는 trip_photos 표가 들고 있고, 표·버킷
 *                       권한 규칙이 그 여행 멤버만 보게 막는다(supabase/trip_photos.sql).
 * 표시는 서명 URL(1시간)로 한다. 기기에만 있던 사진은 표·버킷이 준비되면
 * migrateLocalTripPhotos 가 올려서 경로로 바꾼다.
 */

import { supabase } from './supabase';

export const TRIP_PHOTO_BUCKET = 'trip-photos';
export const LOCAL_PHOTO_PREFIX = 'local:';

export function isLocalPhoto(ref: string): boolean {
  return ref.startsWith(LOCAL_PHOTO_PREFIX);
}

function newPhotoId(): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return rand;
}

/* ------------------------------------------------------------------ 리사이즈 */

const MAX_SIDE = 1600;

/** 업로드 전 긴 쪽 1600px JPEG 로 줄인다 (원본이 작으면 그대로 다시 굽기만 한다) */
export async function resizePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bitmap = null;
  }
  let width: number;
  let height: number;
  let draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  if (bitmap) {
    width = bitmap.width;
    height = bitmap.height;
    const bmp = bitmap;
    draw = (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h);
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('사진을 읽지 못했어요.'));
        el.src = url;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
      draw = (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h);
      const blob = await paintToJpeg(width, height, draw);
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  try {
    return await paintToJpeg(width, height, draw);
  } finally {
    bitmap.close();
  }
}

async function paintToJpeg(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): Promise<Blob> {
  if (!width || !height) throw new Error('사진을 읽지 못했어요.');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('사진을 줄이지 못했어요.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  draw(ctx, w, h);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  if (!blob) throw new Error('사진을 줄이지 못했어요.');
  return blob;
}

/* ------------------------------------------------------------------ 기기 저장 (IndexedDB) */

const DB_NAME = 'rb_trip_photos';
const STORE = 'photos';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('기기 저장소를 열지 못했어요.'));
  });
}

async function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('기기 저장에 실패했어요.'));
    });
  } finally {
    db.close();
  }
}

/** 기기에만 저장하고 `local:<id>` 참조를 돌려준다 */
export async function saveLocalPhoto(blob: Blob): Promise<string> {
  const id = newPhotoId();
  await idb('readwrite', (store) => store.put(blob, id));
  return `${LOCAL_PHOTO_PREFIX}${id}`;
}

export async function readLocalPhoto(ref: string): Promise<Blob | null> {
  const id = ref.slice(LOCAL_PHOTO_PREFIX.length);
  const blob = await idb<Blob | undefined>('readonly', (store) => store.get(id) as IDBRequest<Blob | undefined>);
  return blob ?? null;
}

export async function deleteLocalPhoto(ref: string): Promise<void> {
  const id = ref.slice(LOCAL_PHOTO_PREFIX.length);
  await idb('readwrite', (store) => store.delete(id));
  const cached = localUrlCache.get(ref);
  if (cached) {
    URL.revokeObjectURL(cached);
    localUrlCache.delete(ref);
  }
}

const localUrlCache = new Map<string, string>();

/* ------------------------------------------------------------------ 오류 구분 */

/** 표·버킷이 아직 없을 때의 오류인지 (SQL 실행 전) — 이때는 기기 저장으로 물러난다 */
export function isPhotoInfraMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  const message = String(e?.message ?? error ?? '');
  if (e?.code === 'PGRST205' || e?.code === '42P01') return true;
  return /bucket not found/i.test(message) || /(trip_photos|cookbook_photos)/.test(message) && /(does not exist|schema cache|could not find)/i.test(message);
}

/** 읽기 전용 멤버라 못 올리는 경우인지 */
export function isPhotoPermissionDenied(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  const message = String(e?.message ?? error ?? '');
  return e?.code === '42501' || /row-level security/i.test(message);
}

/* ------------------------------------------------------------------ 클라우드 (Storage + trip_photos) */

/**
 * 사진을 버킷에 올리고 경로를 돌려준다.
 * 메타데이터 행을 먼저 넣어야 버킷 권한 규칙이 "어느 여행 사진인지"를 알 수 있다.
 * 업로드가 실패하면 행을 지워 빈 참조가 남지 않게 한다.
 */
export async function uploadTripPhoto(
  remoteTripId: string,
  blob: Blob,
  sortOrder: number,
  myEmail: string,
): Promise<string> {
  const id = newPhotoId();
  const path = `${id}.jpg`;
  const { error: rowError } = await supabase.from('trip_photos').insert({
    id,
    trip_id: remoteTripId,
    storage_path: path,
    sort_order: sortOrder,
    created_by: myEmail.toLowerCase(),
  });
  if (rowError) throw rowError;
  const { error: uploadError } = await supabase.storage
    .from(TRIP_PHOTO_BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (uploadError) {
    await supabase.from('trip_photos').delete().eq('id', id);
    throw uploadError;
  }
  return path;
}

/** 사진 한 장 삭제 — 기기 사진은 기기에서, 클라우드 사진은 행·파일 모두 (실패해도 화면에서는 뺀다) */
export async function deleteTripPhoto(ref: string): Promise<void> {
  if (isLocalPhoto(ref)) {
    await deleteLocalPhoto(ref).catch(() => undefined);
    return;
  }
  await supabase.from('trip_photos').delete().eq('storage_path', ref);
  await supabase.storage.from(TRIP_PHOTO_BUCKET).remove([ref]);
  signedCache.delete(`${TRIP_PHOTO_BUCKET}/${ref}`);
}

const signedCache = new Map<string, { url: string; until: number }>();

async function signedUrls(paths: string[], bucket: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const missing: string[] = [];
  const now = Date.now();
  paths.forEach((path) => {
    const hit = signedCache.get(`${bucket}/${path}`);
    if (hit && hit.until > now) out.set(path, hit.url);
    else missing.push(path);
  });
  if (missing.length > 0) {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(missing, 3600);
    if (!error && Array.isArray(data)) {
      data.forEach((item) => {
        if (item.signedUrl && item.path) {
          signedCache.set(`${bucket}/${item.path}`, { url: item.signedUrl, until: now + 55 * 60 * 1000 });
          out.set(item.path, item.signedUrl);
        }
      });
    }
  }
  return out;
}

/** 사진 참조 목록을 화면에 쓸 주소로 바꾼다 (못 찾으면 null — 자리 표시로 물러난다) */
export async function resolvePhotoUrls(
  refs: string[],
  bucket: string = TRIP_PHOTO_BUCKET,
): Promise<(string | null)[]> {
  const remotePaths = refs.filter((ref) => ref && !isLocalPhoto(ref));
  const signed = remotePaths.length > 0 ? await signedUrls(remotePaths, bucket) : new Map<string, string>();
  return Promise.all(
    refs.map(async (ref) => {
      if (!ref) return null;
      if (!isLocalPhoto(ref)) return signed.get(ref) ?? null;
      const cached = localUrlCache.get(ref);
      if (cached) return cached;
      const blob = await readLocalPhoto(ref).catch(() => null);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      localUrlCache.set(ref, url);
      return url;
    }),
  );
}

/**
 * 기기에만 있던 사진을 클라우드로 올린다 (표·버킷 준비 후).
 * 하나라도 인프라 없음/권한 오류면 그 자리에서 멈추고, 바꾼 목록만 돌려준다.
 * 바뀐 게 없으면 null.
 */
export async function migrateLocalTripPhotos(
  remoteTripId: string,
  refs: string[],
  myEmail: string,
): Promise<string[] | null> {
  if (!refs.some(isLocalPhoto)) return null;
  const next = [...refs];
  let changed = false;
  for (let i = 0; i < next.length; i += 1) {
    const ref = next[i];
    if (!isLocalPhoto(ref)) continue;
    const blob = await readLocalPhoto(ref).catch(() => null);
    if (!blob) continue;
    try {
      const path = await uploadTripPhoto(remoteTripId, blob, i, myEmail);
      next[i] = path;
      changed = true;
      await deleteLocalPhoto(ref).catch(() => undefined);
    } catch {
      break;
    }
  }
  return changed ? next : null;
}
