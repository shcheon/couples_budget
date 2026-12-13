/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase 프로젝트 URL. 비어 있으면 commonDB 기본값을 쓴다. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable(anon) 키. 비어 있으면 commonDB 기본값을 쓴다. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
