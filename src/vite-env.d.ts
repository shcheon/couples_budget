/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase 프로젝트 URL. 비어 있으면 commonDB 기본값을 쓴다. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable(anon) 키. 비어 있으면 commonDB 기본값을 쓴다. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 웹 푸시 공개키(VAPID). 없으면 설정 화면의 푸시 토글이 안내만 보여 준다. */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
