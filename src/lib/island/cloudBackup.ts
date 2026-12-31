/**
 * 봉봉 아일랜드 Phase 11 — Supabase 자동 백업 · 충돌 규칙 (GDD §11 · §10-G ⑦ · 부록 B).
 *
 * - 로컬 `localStorage` 가 1차 원본이다. 이 모듈은 그 스냅샷을 독립 `bongbong_saves` 테이블에 조용히 복사한다.
 * - **로그인된 Supabase 유저가 있을 때만** 동작한다. 게스트 모드(`rb_guest_mode`)·미로그인은
 *   아무 요청도 보내지 않고 로컬 저장만 유지한다(콘솔 오류 0).
 * - 자동 백업 시점: 60초 주기(`BACKUP_INTERVAL_MS`) + 메뉴/앱 닫을 때(pagehide·visibilitychange·언마운트)
 *   + 02:00 하루 정산 때. 실제 타이머·이벤트 연결은 `useIslandCloudBackup.ts` 훅이 맡는다.
 * - **충돌 규칙** (GDD §10-G ⑦): `save_version` 이 큰 쪽 우선, 같으면 `updated_at` 최신 우선,
 *   진 쪽은 `bongbong_save_logs` 에 최근 10개까지 스냅샷으로 남겨 복원할 수 있게 한다.
 *   두 기기에서 저장 리비전이 크게 벌어졌으면(`MANUAL_CONFLICT_REVISION_GAP` 이상 · 다른 기기) 자동으로
 *   덮지 않고 사용자 선택을 기다린다.
 * - 오프라인·실패: 로컬 저장을 그대로 두고 상태만 `offline`/`error` 로 바꾼다. 다음 60초 주기에 조용히 재시도한다.
 * - 아래 순수 함수(`resolveConflict` · `isBackupDue` · `nextBackupAt`)와 `IslandCloudBackup` 은
 *   전송 계층(`CloudBackupTransport`)을 주입받아 단위 검사로 검증한다.
 */
import { isGuestMode } from '../guest';
import { normalizeSave } from './storage';
import type { IslandSave } from './types';

export const ISLAND_CLOUD_TABLE = 'bongbong_saves';
export const ISLAND_CLOUD_LOG_TABLE = 'bongbong_save_logs';
export const ISLAND_BACKUP_SLOT = 1;
/** 자동 백업 주기 — 60초 (GDD §10-G ⑦) */
export const BACKUP_INTERVAL_MS = 60_000;
/** 로그 스냅샷 보관 개수 — 최근 10개 (GDD §10-G ⑦) */
export const BACKUP_LOG_KEEP = 10;
/** 저장 리비전이 이만큼 벌어지고 다른 기기면 자동으로 덮지 않고 선택을 묻는다 */
export const MANUAL_CONFLICT_REVISION_GAP = 100;
export const DEVICE_ID_KEY = 'rb_bongbong_island_device_id';
export const LAST_BACKUP_KEY = 'rb_bongbong_island_last_backup';

export interface RemoteSaveRow {
  id: string;
  user_id?: string;
  slot?: number;
  schema_version: number;
  save_version: number;
  state: unknown;
  play_time_sec?: number | null;
  game_day?: number | null;
  device_id?: string | null;
  created_at?: string;
  updated_at: string;
}

export interface RemoteSaveInput {
  user_id: string;
  slot: number;
  schema_version: number;
  save_version: number;
  state: unknown;
  play_time_sec: number | null;
  game_day: number | null;
  device_id: string | null;
  updated_at: string;
}

/** 백업 전송 계층 — Supabase 구현과 단위 검사용 가짜 구현이 같은 모양을 쓴다 */
export interface CloudBackupTransport {
  getUserId(): Promise<string | null>;
  fetchRemote(userId: string, slot: number): Promise<RemoteSaveRow | null>;
  upsertRemote(row: RemoteSaveInput): Promise<RemoteSaveRow | null>;
  insertLog(saveId: string, saveVersion: number, state: unknown): Promise<boolean>;
  pruneLogs(saveId: string, keep: number): Promise<void>;
}

export type BackupStatus = 'guest' | 'signed_out' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudBackupUiState {
  status: BackupStatus;
  /** 마지막으로 서버에 올라간 시각 (ISO) */
  lastBackupAt: string | null;
  /** 마지막으로 서버와 맞춘 시각 (ISO) */
  lastSyncAt: string | null;
  /** 서버에 있는 저장 리비전 */
  remoteVersion: number | null;
  lastError: string | null;
  /** 큰 차이 충돌 — 사용자 선택 대기 */
  requiresConfirm: boolean;
  pendingRemote: IslandSave | null;
}

export function initialBackupUiState(): CloudBackupUiState {
  return {
    status: 'idle',
    lastBackupAt: null,
    lastSyncAt: null,
    remoteVersion: null,
    lastError: null,
    requiresConfirm: false,
    pendingRemote: null,
  };
}

/* ------------------------------------------------------------------ */
/* 순수 규칙                                                            */
/* ------------------------------------------------------------------ */

function timeOf(value: string | null | undefined): number {
  if (!value) return 0;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : 0;
}

export interface ConflictResolution {
  winner: 'local' | 'remote' | 'equal';
  reason: 'save_version' | 'updated_at' | 'identical';
  /** 두 기기에서 리비전이 크게 벌어짐 — 자동 채택하지 않고 사용자에게 묻는다 */
  requiresConfirm: boolean;
}

/**
 * GDD §10-G ⑦ 충돌 규칙.
 *  1) `save_version` 이 큰 쪽이 이긴다.
 *  2) 같으면 `updated_at` 이 최신인 쪽이 이긴다.
 *  3) 둘 다 같으면 같음(아무것도 안 함).
 *  4) 이긴 쪽이 있더라도 다른 기기이면서 리비전 차이가 `MANUAL_CONFLICT_REVISION_GAP` 이상이면
 *     자동으로 덮지 않고 `requiresConfirm` 을 세워 사용자 선택을 받는다.
 */
export function resolveConflict(
  local: Pick<IslandSave, 'save_version' | 'updated_at'>,
  remote: Pick<IslandSave, 'save_version' | 'updated_at'> | Pick<RemoteSaveRow, 'save_version' | 'updated_at'>,
  localDeviceId?: string | null,
  remoteDeviceId?: string | null,
): ConflictResolution {
  const lv = Number(local.save_version);
  const rv = Number(remote.save_version);
  const lt = timeOf(local.updated_at);
  const rt = timeOf(remote.updated_at);
  const differentDevice = Boolean(localDeviceId && remoteDeviceId && localDeviceId !== remoteDeviceId);

  if (lv !== rv) {
    const winner = lv > rv ? 'local' : 'remote';
    return {
      winner,
      reason: 'save_version',
      requiresConfirm: differentDevice && Math.abs(lv - rv) >= MANUAL_CONFLICT_REVISION_GAP,
    };
  }
  if (lt !== rt) {
    return {
      winner: lt > rt ? 'local' : 'remote',
      reason: 'updated_at',
      requiresConfirm: false,
    };
  }
  return { winner: 'equal', reason: 'identical', requiresConfirm: false };
}

/** 마지막 시도(성공·실패 모두)로부터 60초가 지났는지 — 자동(타이머) 백업 쓰로틀 */
export function isBackupDue(lastAttemptAt: number, now: number, intervalMs: number = BACKUP_INTERVAL_MS): boolean {
  if (!Number.isFinite(lastAttemptAt) || lastAttemptAt <= 0) return true;
  return now - lastAttemptAt >= intervalMs;
}

/** 다음 자동 백업이 돌 시각 */
export function nextBackupAt(lastAttemptAt: number, intervalMs: number = BACKUP_INTERVAL_MS): number {
  if (!Number.isFinite(lastAttemptAt) || lastAttemptAt <= 0) return 0;
  return lastAttemptAt + intervalMs;
}

/** 서버 행을 로컬과 같은 `IslandSave` 모양으로 바꾼다 (낮은 스키마는 마이그레이션) */
export function normalizeRemoteRow(row: RemoteSaveRow | null | undefined, now: Date = new Date()): IslandSave | null {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.save_version !== 'number' || typeof row.schema_version !== 'number') return null;
  return normalizeSave(
    {
      save_version: row.save_version,
      schema_version: row.schema_version,
      updated_at: row.updated_at,
      state: row.state,
    },
    now,
  );
}

/** 이 기기의 id — 충돌 안내(다른 기기인지)에만 쓴다 */
export function getDeviceId(): string {
  try {
    const saved = window.localStorage.getItem(DEVICE_ID_KEY);
    if (saved) return saved;
    const id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return 'device-unknown';
  }
}

export function readLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

function writeLastBackupAt(iso: string): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    /* 저장 막힌 브라우저에서는 이번 화면 상태만 유지 */
  }
}

/* ------------------------------------------------------------------ */
/* Supabase 전송 계층 — 실패해도 조용히 null (콘솔 오류 없음)             */
/* ------------------------------------------------------------------ */

async function loadSupabase() {
  const mod = await import('../supabase');
  return mod.supabase;
}

export function createSupabaseBackupTransport(): CloudBackupTransport {
  return {
    async getUserId() {
      try {
        if (isGuestMode()) return null;
        const supabase = await loadSupabase();
        const { data, error } = await supabase.auth.getSession();
        if (error) return null;
        return data.session?.user?.id ?? null;
      } catch {
        return null;
      }
    },
    async fetchRemote(userId, slot) {
      try {
        const supabase = await loadSupabase();
        const { data, error } = await supabase
          .from(ISLAND_CLOUD_TABLE)
          .select('*')
          .eq('user_id', userId)
          .eq('slot', slot)
          .maybeSingle();
        if (error || !data) return null;
        return data as unknown as RemoteSaveRow;
      } catch {
        return null;
      }
    },
    async upsertRemote(row) {
      try {
        const supabase = await loadSupabase();
        const { data, error } = await supabase
          .from(ISLAND_CLOUD_TABLE)
          .upsert(row, { onConflict: 'user_id,slot' })
          .select('*')
          .maybeSingle();
        if (error || !data) return null;
        return data as unknown as RemoteSaveRow;
      } catch {
        return null;
      }
    },
    async insertLog(saveId, saveVersion, state) {
      try {
        const supabase = await loadSupabase();
        const { error } = await supabase.from(ISLAND_CLOUD_LOG_TABLE).insert({
          save_id: saveId,
          save_version: saveVersion,
          state,
        });
        return !error;
      } catch {
        return false;
      }
    },
    async pruneLogs(saveId, keep) {
      try {
        const supabase = await loadSupabase();
        const { data, error } = await supabase
          .from(ISLAND_CLOUD_LOG_TABLE)
          .select('id')
          .eq('save_id', saveId)
          .order('created_at', { ascending: false });
        if (error || !Array.isArray(data)) return;
        const stale = (data as { id: number }[]).slice(keep).map((row) => row.id);
        if (stale.length === 0) return;
        await supabase.from(ISLAND_CLOUD_LOG_TABLE).delete().in('id', stale);
      } catch {
        /* 정리 실패는 백업 자체에 영향 없음 */
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* 백업 컨트롤러 — init · backupNow · restoreRemote · confirmConflict      */
/* ------------------------------------------------------------------ */

export interface CloudBackupOptions {
  transport?: CloudBackupTransport;
  now?: () => number;
  deviceId?: string | null;
  onState?: (state: CloudBackupUiState) => void;
  /** 서버가 이겼을 때 · 수동 복원 때 로컬 게임 상태를 바꾼다 */
  onAdoptRemote?: (save: IslandSave) => void;
  isGuest?: () => boolean;
  online?: () => boolean;
  slot?: number;
}

export type BackupReason = 'timer' | 'manual' | 'leave' | 'settle' | 'init';

export interface RestoreResult {
  ok: boolean;
  save?: IslandSave;
  reason?: 'guest' | 'signed_out' | 'offline' | 'empty' | 'invalid' | 'error';
}

export class IslandCloudBackup {
  private transport: CloudBackupTransport;
  private now: () => number;
  private deviceId: string | null;
  private onState?: (state: CloudBackupUiState) => void;
  private onAdoptRemote?: (save: IslandSave) => void;
  private isGuest: () => boolean;
  private online: () => boolean;
  private slot: number;
  private state: CloudBackupUiState = initialBackupUiState();
  private userId: string | null = null;
  private lastAttemptAt = 0;
  private initializing = false;
  private disposed = false;

  constructor(options: CloudBackupOptions = {}) {
    this.transport = options.transport ?? createSupabaseBackupTransport();
    this.now = options.now ?? (() => Date.now());
    this.deviceId =
      options.deviceId !== undefined ? options.deviceId : typeof window !== 'undefined' ? getDeviceId() : null;
    this.onState = options.onState;
    this.onAdoptRemote = options.onAdoptRemote;
    this.isGuest = options.isGuest ?? (() => (typeof window !== 'undefined' ? isGuestMode() : false));
    this.online =
      options.online ?? (() => (typeof navigator !== 'undefined' && 'onLine' in navigator ? navigator.onLine : true));
    this.slot = options.slot ?? ISLAND_BACKUP_SLOT;
    if (typeof window !== 'undefined') {
      const saved = readLastBackupAt();
      if (saved) this.state.lastBackupAt = saved;
    }
  }

  getState(): CloudBackupUiState {
    return { ...this.state, pendingRemote: this.state.pendingRemote };
  }

  private setState(patch: Partial<CloudBackupUiState>): void {
    this.state = { ...this.state, ...patch };
    try {
      this.onState?.(this.getState());
    } catch {
      /* 화면 콜백 오류는 백업을 막지 않는다 */
    }
  }

  private nowIso(): string {
    return new Date(this.now()).toISOString();
  }

  private async ensureUserId(): Promise<string | null> {
    if (this.userId) return this.userId;
    try {
      const id = await this.transport.getUserId();
      this.userId = id ?? null;
      return this.userId;
    } catch {
      return null;
    }
  }

  /**
   * 처음 화면에 들어왔을 때 — 서버와 한 번 맞춘다.
   *  - 게스트/미로그인: 아무 요청 없이 상태만 표시
   *  - 서버에 저장 없음: 로컬을 올린다
   *  - 로컬이 최신: 로컬을 올린다
   *  - 서버가 최신: 서버를 채택하고 진 쪽(로컬)은 로그 스냅샷으로 보관
   *  - 큰 차이(다른 기기): 자동 채택하지 않고 선택 대기
   */
  async init(getLocal: () => IslandSave): Promise<ConflictResolution | null> {
    if (this.disposed) return null;
    if (this.isGuest()) {
      this.setState({ status: 'guest', lastError: null });
      return null;
    }
    if (!this.online()) {
      this.setState({ status: 'offline', lastError: null });
      return null;
    }
    if (this.initializing) return null;
    this.initializing = true;
    try {
      const userId = await this.ensureUserId();
      if (this.disposed) return null;
      if (!userId) {
        this.setState({ status: 'signed_out', lastError: null });
        return null;
      }
      this.setState({ status: 'syncing', lastError: null });
      const local = getLocal();
      const remoteRow = await this.transport.fetchRemote(userId, this.slot);
      if (this.disposed) return null;
      if (!remoteRow) {
        await this.upload(local, 'init');
        return null;
      }
      const remote = normalizeRemoteRow(remoteRow, new Date(this.now()));
      if (!remote) {
        this.setState({ status: 'error', lastError: 'invalid_remote', lastSyncAt: this.nowIso() });
        return null;
      }
      const resolution = resolveConflict(local, remote, this.deviceId, remoteRow.device_id ?? null);
      if (resolution.winner === 'equal') {
        this.setState({
          status: 'synced',
          lastSyncAt: this.nowIso(),
          remoteVersion: remote.save_version,
          requiresConfirm: false,
          pendingRemote: null,
        });
        return resolution;
      }
      if (resolution.requiresConfirm) {
        this.setState({
          status: 'idle',
          requiresConfirm: true,
          pendingRemote: remote,
          remoteVersion: remote.save_version,
          lastSyncAt: this.nowIso(),
        });
        return resolution;
      }
      if (resolution.winner === 'remote') {
        await this.adoptRemote(remoteRow, remote, local);
        return resolution;
      }
      await this.upload(local, 'init');
      return resolution;
    } catch {
      this.setState({ status: this.online() ? 'error' : 'offline', lastError: 'init_failed' });
      return null;
    } finally {
      this.initializing = false;
    }
  }

  private async adoptRemote(remoteRow: RemoteSaveRow, remote: IslandSave, localLoser: IslandSave): Promise<void> {
    // 진 쪽(로컬)을 로그 스냅샷으로 보관해 언제든 되돌릴 수 있게 한다 (GDD §10-G ⑦)
    try {
      await this.transport.insertLog(remoteRow.id, localLoser.save_version, localLoser.state);
      await this.transport.pruneLogs(remoteRow.id, BACKUP_LOG_KEEP);
    } catch {
      /* 로그 저장 실패해도 채택은 계속 */
    }
    try {
      this.onAdoptRemote?.(remote);
    } catch {
      /* 화면 반영 실패는 무시 */
    }
    const stamp = remoteRow.updated_at || this.nowIso();
    writeLastBackupAt(stamp);
    this.setState({
      status: 'synced',
      lastBackupAt: stamp,
      lastSyncAt: this.nowIso(),
      remoteVersion: remote.save_version,
      lastError: null,
      requiresConfirm: false,
      pendingRemote: null,
    });
  }

  private async upload(save: IslandSave, reason: BackupReason): Promise<boolean> {
    if (this.disposed) return false;
    if (this.isGuest()) {
      this.setState({ status: 'guest' });
      return false;
    }
    const nowMs = this.now();
    if (reason === 'timer' && !isBackupDue(this.lastAttemptAt, nowMs)) return false;
    this.lastAttemptAt = nowMs;
    if (!this.online()) {
      this.setState({ status: 'offline', lastError: null });
      return false;
    }
    const userId = await this.ensureUserId();
    if (!userId) {
      this.setState({ status: 'signed_out' });
      return false;
    }
    this.setState({ status: 'syncing', lastError: null });
    try {
      const row = await this.transport.upsertRemote({
        user_id: userId,
        slot: this.slot,
        schema_version: save.schema_version,
        save_version: save.save_version,
        state: save.state,
        play_time_sec: null,
        game_day: null,
        device_id: this.deviceId,
        updated_at: save.updated_at || this.nowIso(),
      });
      if (!row) {
        this.setState({ status: this.online() ? 'error' : 'offline', lastError: 'upsert_failed' });
        return false;
      }
      try {
        await this.transport.insertLog(row.id, save.save_version, save.state);
        await this.transport.pruneLogs(row.id, BACKUP_LOG_KEEP);
      } catch {
        /* 스냅샷 로그는 실패해도 백업 성공으로 본다 */
      }
      const stamp = row.updated_at || save.updated_at || this.nowIso();
      writeLastBackupAt(stamp);
      this.setState({
        status: 'synced',
        lastBackupAt: stamp,
        lastSyncAt: this.nowIso(),
        remoteVersion: row.save_version ?? save.save_version,
        lastError: null,
      });
      return true;
    } catch {
      this.setState({ status: this.online() ? 'error' : 'offline', lastError: 'upload_failed' });
      return false;
    }
  }

  /** 60초 주기(timer) · 메뉴 닫기(leave) · 02:00 정산(settle) · 수동 버튼(manual) */
  async backupNow(save: IslandSave, reason: BackupReason = 'manual'): Promise<boolean> {
    return this.upload(save, reason);
  }

  /** "서버에서 불러오기" — 사용자가 직접 서버 스냅샷을 채택한다 (로컬은 로그에 보관) */
  async restoreRemote(local: IslandSave): Promise<RestoreResult> {
    if (this.disposed) return { ok: false, reason: 'error' };
    if (this.isGuest()) {
      this.setState({ status: 'guest' });
      return { ok: false, reason: 'guest' };
    }
    if (!this.online()) {
      this.setState({ status: 'offline' });
      return { ok: false, reason: 'offline' };
    }
    const userId = await this.ensureUserId();
    if (!userId) {
      this.setState({ status: 'signed_out' });
      return { ok: false, reason: 'signed_out' };
    }
    this.setState({ status: 'syncing', lastError: null });
    try {
      const row = await this.transport.fetchRemote(userId, this.slot);
      if (!row) {
        this.setState({ status: 'idle', lastSyncAt: this.nowIso() });
        return { ok: false, reason: 'empty' };
      }
      const remote = normalizeRemoteRow(row, new Date(this.now()));
      if (!remote) {
        this.setState({ status: 'error', lastError: 'invalid_remote' });
        return { ok: false, reason: 'invalid' };
      }
      await this.adoptRemote(row, remote, local);
      return { ok: true, save: remote };
    } catch {
      this.setState({ status: 'error', lastError: 'restore_failed' });
      return { ok: false, reason: 'error' };
    }
  }

  /** 큰 차이 충돌 알림에서 고르기 — 'remote' 서버 채택 · 'local' 이 기기 저장 유지(덮어쓰기) */
  async confirmConflict(choice: 'local' | 'remote', local: IslandSave): Promise<boolean> {
    if (choice === 'remote') {
      const pending = this.state.pendingRemote;
      const userId = await this.ensureUserId();
      const row = userId && this.online() ? await this.transport.fetchRemote(userId, this.slot) : null;
      const remote = pending ?? normalizeRemoteRow(row, new Date(this.now()));
      if (!remote) {
        this.setState({ requiresConfirm: false, pendingRemote: null });
        return false;
      }
      if (row) {
        await this.adoptRemote(row, remote, local);
      } else {
        try {
          this.onAdoptRemote?.(remote);
        } catch {
          /* 무시 */
        }
        this.setState({ requiresConfirm: false, pendingRemote: null, status: 'synced' });
      }
      return true;
    }
    const ok = await this.upload(local, 'manual');
    if (ok) this.setState({ requiresConfirm: false, pendingRemote: null });
    return ok;
  }

  dispose(): void {
    this.disposed = true;
  }
}

export function createCloudBackup(options: CloudBackupOptions = {}): IslandCloudBackup {
  return new IslandCloudBackup(options);
}
