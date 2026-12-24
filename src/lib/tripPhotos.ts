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

/* 화면 표시 폭(휴대폰 약 390 CSS px, 고해상도 3배까지 약 1170px)에 맞춰
   긴 쪽 1200px 로 줄인다. 1600px·품질 0.82 였을 때보다 화소 수가 약 44% 적어
   피드·썸네일에서 내려받는 양이 그만큼 준다(기존 사진은 그대로다). */
const MAX_SIDE = 1200;

/** 업로드 전 긴 쪽 1200px JPEG 로 줄인다 (원본이 작으면 그대로 다시 굽기만 한다) */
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
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.78));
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
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (uploadError) {
    await supabase.from('trip_photos').delete().eq('id', id);
    /* 행은 들어갔는데 파일이 막힌 경우(버킷 없음·버킷 정책)를 구분한다 —
       읽기 전용으로 오인해 사진을 버리면 안 된다 */
    (uploadError as { photoStage?: string }).photoStage = 'storage';
    throw uploadError;
  }
  rememberPhotoBytes(TRIP_PHOTO_BUCKET, path, blob);
  return path;
}

/**
 * 사진 순서 저장 — 클라우드 사진 행의 sort_order 를 새 순서대로 맞춘다.
 * 기기 사진(local:)은 서버 행이 없어 건너뛰고, 올릴 때 그 자리 순서로 들어간다.
 * 실제로 바뀐 행 수를 돌려준다 — 읽기 전용이면 0이라 화면에서 안내할 수 있다.
 */
export async function updateTripPhotoOrder(photos: string[]): Promise<number> {
  let changed = 0;
  await Promise.all(
    photos.map(async (ref, index) => {
      if (isLocalPhoto(ref)) return;
      const { data, error } = await supabase
        .from('trip_photos')
        .update({ sort_order: index })
        .eq('storage_path', ref)
        .select('storage_path');
      if (!error && Array.isArray(data)) changed += data.length;
    }),
  );
  return changed;
}

/** 사진 한 장 삭제 — 기기 사진은 기기에서, 클라우드 사진은 행·파일 모두 (실패해도 화면에서는 뺀다) */
export async function deleteTripPhoto(ref: string): Promise<void> {
  if (isLocalPhoto(ref)) {
    await deleteLocalPhoto(ref).catch(() => undefined);
    return;
  }
  await supabase.from('trip_photos').delete().eq('storage_path', ref);
  await supabase.storage.from(TRIP_PHOTO_BUCKET).remove([ref]);
  forgetSignedPhoto(TRIP_PHOTO_BUCKET, ref);
}

/* 서명 URL 캐시 — 메모리만이 아니라 localStorage 에도 둔다.
   새로고침할 때마다 새 서명 URL 을 받으면 주소(토큰)가 달라져 브라우저가
   같은 사진을 다시 내려받는다. 만료(1시간) 전에 같은 주소를 재사용하면
   브라우저 캐시가 그대로 걸린다. 사진 경로는 무작위 UUID 라 주소만으로는
   다른 사진을 열 수 없고, 만료가 지나면 버린다. */
const SIGNED_CACHE_KEY = 'rb_signed_photo_urls';
const SIGNED_TTL_MS = 55 * 60 * 1000;
const signedCache = new Map<string, { url: string; until: number }>();
let signedCacheLoaded = false;

function loadSignedCache(): void {
  if (signedCacheLoaded) return;
  signedCacheLoaded = true;
  try {
    const raw = localStorage.getItem(SIGNED_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, { url?: string; until?: number }>;
    const now = Date.now();
    Object.entries(parsed).forEach(([key, value]) => {
      if (value?.url && typeof value.until === 'number' && value.until > now) {
        signedCache.set(key, { url: value.url, until: value.until });
      }
    });
  } catch {
    /* 캐시는 없어도 동작한다 */
  }
}

function saveSignedCache(): void {
  try {
    const now = Date.now();
    const entries = [...signedCache.entries()]
      .filter(([, value]) => value.until > now)
      .sort((a, b) => b[1].until - a[1].until)
      .slice(0, 300);
    localStorage.setItem(SIGNED_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* 저장 공간이 없어도 메모리 캐시로 동작한다 */
  }
}

export function forgetSignedPhoto(bucket: string, ref: string): void {
  loadSignedCache();
  if (signedCache.delete(`${bucket}/${ref}`)) saveSignedCache();
  const objectUrl = photoObjectUrls.get(`${bucket}/${ref}`);
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    photoObjectUrls.delete(`${bucket}/${ref}`);
  }
  void deleteCachedPhotoBytes(bucket, ref);
}

/* 사진 바이트 자체를 기기 캐시(Cache Storage)에 둔다.
   서명 URL 은 1시간이면 만료돼 주소(토큰)가 바뀌고, 주소가 바뀌면 브라우저
   HTTP 캐시가 있어도 같은 사진을 서버에서 다시 내려받는다 — "매번 서버에
   접속해서 가져오는" 느낌의 정체다. 한 번 본 사진은 바이트를 기기에 남겨
   다음부터는 서버 접속 없이 바로 띄우고, 처음 보는 사진만 서명 URL 로
   내려받으면서 뒤에서 캐시에 채운다. 경로는 무작위 UUID 라 사진이 바뀌는
   일이 없어(교체는 새 경로) 만료 걱정 없이 재사용할 수 있다. */
const PHOTO_BYTES_CACHE = 'rb-photo-bytes-v1';
const PHOTO_BYTES_MAX = 240;
const photoObjectUrls = new Map<string, string>();

function photoBytesKey(bucket: string, ref: string): string {
  return `https://rb-photo-cache.local/${bucket}/${ref}`;
}

async function cachedPhotoObjectUrl(bucket: string, ref: string): Promise<string | null> {
  const memo = photoObjectUrls.get(`${bucket}/${ref}`);
  if (memo) return memo;
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(PHOTO_BYTES_CACHE);
    const hit = await cache.match(photoBytesKey(bucket, ref));
    if (!hit) return null;
    const blob = await hit.blob();
    if (blob.size === 0) return null;
    const url = URL.createObjectURL(blob);
    photoObjectUrls.set(`${bucket}/${ref}`, url);
    return url;
  } catch {
    return null;
  }
}

/** 서명 URL 로 받은 사진을 뒤에서 기기 캐시에 채운다 (표시는 기다리지 않는다) */
function warmPhotoBytesCache(bucket: string, ref: string, signedUrl: string): void {
  if (typeof caches === 'undefined') return;
  void (async () => {
    try {
      const cache = await caches.open(PHOTO_BYTES_CACHE);
      if (await cache.match(photoBytesKey(bucket, ref))) return;
      const response = await fetch(signedUrl);
      if (!response.ok) return;
      await cache.put(photoBytesKey(bucket, ref), response.clone());
      const keys = await cache.keys();
      if (keys.length > PHOTO_BYTES_MAX) {
        await Promise.all(keys.slice(0, keys.length - PHOTO_BYTES_MAX).map((key) => cache.delete(key)));
      }
    } catch {
      /* 캐시는 없어도 서명 URL 로 표시된다 */
    }
  })();
}

/** 방금 올린 사진은 바이트를 이미 갖고 있으니 캐시에 바로 넣어 다시 받지 않게 한다 */
export function rememberPhotoBytes(bucket: string, ref: string, blob: Blob): void {
  if (typeof caches === 'undefined') return;
  void (async () => {
    try {
      const cache = await caches.open(PHOTO_BYTES_CACHE);
      await cache.put(
        photoBytesKey(bucket, ref),
        new Response(blob, { headers: { 'Content-Type': blob.type || 'image/jpeg' } }),
      );
    } catch {
      /* 캐시는 없어도 서명 URL 로 표시된다 */
    }
  })();
}

async function deleteCachedPhotoBytes(bucket: string, ref: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(PHOTO_BYTES_CACHE);
    await cache.delete(photoBytesKey(bucket, ref));
  } catch {
    /* 지우지 못해도 화면에서는 이미 빠졌다 */
  }
}

function cachedSignedUrl(bucket: string, path: string): string | null {
  loadSignedCache();
  const hit = signedCache.get(`${bucket}/${path}`);
  return hit && hit.until > Date.now() ? hit.url : null;
}

/* 카드마다 따로 부르던 서명 URL 발급을 한 번으로 모은다.
   여행 피드는 카드 수만큼, 쿡북은 기록 수만큼 요청이 나가 첫 사진이
   그만큼 늦었다. 같은 틱에 모인 경로를 버킷별로 한 요청으로 발급한다. */
interface SignedBatch {
  paths: Set<string>;
  waiters: { paths: string[]; resolve: (urls: Map<string, string>) => void }[];
}
const signedBatches = new Map<string, SignedBatch>();

function flushSignedBatch(bucket: string): void {
  const batch = signedBatches.get(bucket);
  if (!batch) return;
  signedBatches.delete(bucket);
  const paths = [...batch.paths];
  void (async () => {
    const issued = new Map<string, string>();
    try {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
      if (!error && Array.isArray(data)) {
        const until = Date.now() + SIGNED_TTL_MS;
        data.forEach((item) => {
          if (item.signedUrl && item.path) {
            signedCache.set(`${bucket}/${item.path}`, { url: item.signedUrl, until });
            issued.set(item.path, item.signedUrl);
          }
        });
        if (issued.size > 0) saveSignedCache();
      }
    } catch {
      /* 발급 실패 시 자리 표시로 물러난다 */
    }
    batch.waiters.forEach(({ paths: wanted, resolve }) => {
      const out = new Map<string, string>();
      wanted.forEach((path) => {
        const url = issued.get(path) ?? cachedSignedUrl(bucket, path);
        if (url) out.set(path, url);
      });
      resolve(out);
    });
  })();
}

function signedUrls(paths: string[], bucket: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const missing: string[] = [];
  [...new Set(paths)].forEach((path) => {
    const hit = cachedSignedUrl(bucket, path);
    if (hit) out.set(path, hit);
    else missing.push(path);
  });
  if (missing.length === 0) return Promise.resolve(out);
  return new Promise((resolve) => {
    let batch = signedBatches.get(bucket);
    if (!batch) {
      batch = { paths: new Set(), waiters: [] };
      signedBatches.set(bucket, batch);
      queueMicrotask(() => flushSignedBatch(bucket));
    }
    missing.forEach((path) => batch.paths.add(path));
    batch.waiters.push({
      paths: missing,
      resolve: (issued) => {
        issued.forEach((url, path) => out.set(path, url));
        resolve(out);
      },
    });
  });
}

/** 캐시에 있는 주소만 즉시 돌려준다 (첫 화면에서 자리 표시가 번쩍이지 않게) */
export function peekPhotoUrls(
  refs: string[],
  bucket: string = TRIP_PHOTO_BUCKET,
): (string | null)[] {
  return refs.map((ref) => {
    if (!ref) return null;
    if (isLocalPhoto(ref)) return localUrlCache.get(ref) ?? null;
    return photoObjectUrls.get(`${bucket}/${ref}`) ?? cachedSignedUrl(bucket, ref);
  });
}

/** 사진 참조 목록을 화면에 쓸 주소로 바꾼다 (못 찾으면 null — 자리 표시로 물러난다) */
export async function resolvePhotoUrls(
  refs: string[],
  bucket: string = TRIP_PHOTO_BUCKET,
): Promise<(string | null)[]> {
  const remotePaths = [...new Set(refs.filter((ref) => ref && !isLocalPhoto(ref)))];
  /* 기기 캐시에 바이트가 있는 사진은 서버 접속 없이 바로 띄운다.
     캐시에 없는 것만 서명 URL 을 발급받아 내려받고, 받은 김에 캐시에 채운다. */
  const cachedEntries = await Promise.all(
    remotePaths.map(async (ref) => [ref, await cachedPhotoObjectUrl(bucket, ref)] as const),
  );
  const cachedByRef = new Map(cachedEntries.filter(([, url]) => url) as [string, string][]);
  const uncachedPaths = remotePaths.filter((ref) => !cachedByRef.has(ref));
  /* 기기 사진 읽기와 서명 URL 발급을 겹쳐서 기다린다 (한쪽이 다른 쪽을 막지 않게) */
  const signedPromise =
    uncachedPaths.length > 0
      ? signedUrls(uncachedPaths, bucket).then((signed) => {
          signed.forEach((url, ref) => warmPhotoBytesCache(bucket, ref, url));
          return signed;
        })
      : Promise.resolve(new Map<string, string>());
  const localPromise = Promise.all(
    refs.map(async (ref) => {
      if (!ref || !isLocalPhoto(ref)) return null;
      const cached = localUrlCache.get(ref);
      if (cached) return cached;
      const blob = await readLocalPhoto(ref).catch(() => null);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      localUrlCache.set(ref, url);
      return url;
    }),
  );
  const [signed, local] = await Promise.all([signedPromise, localPromise]);
  return refs.map((ref, index) => {
    if (!ref) return null;
    return isLocalPhoto(ref) ? local[index] : (cachedByRef.get(ref) ?? signed.get(ref) ?? null);
  });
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
