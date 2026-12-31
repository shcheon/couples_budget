/**
 * 봉봉 아일랜드 Phase 11 — Supabase 자동 백업 훅 (GDD §11 · §10-G ⑦).
 *
 * `cloudBackup.ts` 의 컨트롤러에 화면 수명주기를 붙인다:
 *  - 마운트: 한 번 맞춘다(`init`) — 서버가 최신이면 자동 채택, 로컬이 최신이면 올린다
 *  - 60초마다 자동 백업 (`BACKUP_INTERVAL_MS`)
 *  - `pagehide` · `visibilitychange`(hidden) · 언마운트 때 바로 백업
 *  - 온라인으로 돌아오면 다시 맞춘다
 * 게스트 모드·미로그인은 컨트롤러가 아무 요청 없이 상태만 표시한다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BACKUP_INTERVAL_MS,
  createCloudBackup,
  initialBackupUiState,
  type BackupReason,
  type CloudBackupUiState,
  type IslandCloudBackup,
  type RestoreResult,
} from './cloudBackup';
import type { IslandSave } from './types';

export type BackupNotice =
  | 'adopted'
  | 'conflict'
  | 'restored'
  | 'restore_empty'
  | 'restore_failed'
  | 'backup_ok'
  | 'backup_failed'
  | 'guest';

export interface UseIslandCloudBackupOptions {
  save: IslandSave;
  /** 서버 저장을 게임 상태로 채택 (`useIslandGame().replace`) */
  applyRemote: (save: IslandSave) => void;
  onNotice?: (notice: BackupNotice) => void;
}

export interface IslandCloudBackupHandle {
  ui: CloudBackupUiState;
  backupNow: (reason?: BackupReason) => Promise<boolean>;
  restoreRemote: () => Promise<RestoreResult>;
  confirmConflict: (choice: 'local' | 'remote') => Promise<boolean>;
  syncNow: () => Promise<void>;
}

export function useIslandCloudBackup({ save, applyRemote, onNotice }: UseIslandCloudBackupOptions): IslandCloudBackupHandle {
  const saveRef = useRef(save);
  saveRef.current = save;
  const applyRemoteRef = useRef(applyRemote);
  applyRemoteRef.current = applyRemote;
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;
  const restoreRef = useRef(false);
  const controllerRef = useRef<IslandCloudBackup | null>(null);
  const [ui, setUi] = useState<CloudBackupUiState>(() => initialBackupUiState());

  useEffect(() => {
    const controller = createCloudBackup({
      onState: setUi,
      onAdoptRemote: (remote) => {
        applyRemoteRef.current(remote);
        onNoticeRef.current?.(restoreRef.current ? 'restored' : 'adopted');
      },
    });
    controllerRef.current = controller;

    const runInit = () => {
      void controller.init(() => saveRef.current).then((resolution) => {
        if (resolution?.requiresConfirm) onNoticeRef.current?.('conflict');
      });
    };
    runInit();

    const interval = window.setInterval(() => {
      void controller.backupNow(saveRef.current, 'timer');
    }, BACKUP_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void controller.backupNow(saveRef.current, 'leave');
      }
    };
    const onPageHide = () => {
      void controller.backupNow(saveRef.current, 'leave');
    };
    const onOnline = () => {
      runInit();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('online', onOnline);
      // 메뉴를 닫고 섬 화면을 벗어날 때 한 번 더 올려 둔다
      void controller.backupNow(saveRef.current, 'leave');
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const backupNow = useCallback(async (reason: BackupReason = 'manual') => {
    const controller = controllerRef.current;
    if (!controller) return false;
    const ok = await controller.backupNow(saveRef.current, reason);
    if (reason === 'manual') {
      const state = controller.getState();
      if (state.status === 'guest' || state.status === 'signed_out') onNoticeRef.current?.('guest');
      else onNoticeRef.current?.(ok ? 'backup_ok' : 'backup_failed');
    }
    return ok;
  }, []);

  const restoreRemote = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return { ok: false, reason: 'error' } as RestoreResult;
    restoreRef.current = true;
    try {
      const res = await controller.restoreRemote(saveRef.current);
      if (!res.ok) {
        if (res.reason === 'empty') onNoticeRef.current?.('restore_empty');
        else if (res.reason === 'guest' || res.reason === 'signed_out') onNoticeRef.current?.('guest');
        else onNoticeRef.current?.('restore_failed');
      }
      return res;
    } finally {
      restoreRef.current = false;
    }
  }, []);

  const confirmConflict = useCallback(async (choice: 'local' | 'remote') => {
    const controller = controllerRef.current;
    if (!controller) return false;
    restoreRef.current = choice === 'remote';
    try {
      const ok = await controller.confirmConflict(choice, saveRef.current);
      if (choice === 'local' && ok) onNoticeRef.current?.('backup_ok');
      return ok;
    } finally {
      restoreRef.current = false;
    }
  }, []);

  const syncNow = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const resolution = await controller.init(() => saveRef.current);
    if (resolution?.requiresConfirm) onNoticeRef.current?.('conflict');
  }, []);

  return { ui, backupNow, restoreRemote, confirmConflict, syncNow };
}
