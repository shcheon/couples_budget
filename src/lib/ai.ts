/**
 * AI 연결 — Codex(OpenAI)·Claude(Anthropic)·Gemini 세 제공자의 키와 모델.
 *
 * 키는 이 기기 localStorage 에 먼저 저장하고, 로그인 상태면 서버
 * (Supabase `ai_settings`, 본인만 읽는 RLS)에도 올려 PC·모바일이 공유한다.
 * 서버 표가 아직 없으면(SQL 미실행) 기기 저장만으로 동작하고, 표가 생긴 뒤
 * 처음 동기화할 때 기기에 있던 키가 자동으로 올라간다.
 * 게스트 모드는 로그인 계정이 없어 기기에만 저장된다.
 */
import { supabase } from './supabase';

export type AiProvider = 'codex' | 'claude' | 'gemini';

export const AI_PROVIDERS: { id: AiProvider; label: string; keyLabel: string }[] = [
  { id: 'codex', label: 'Codex', keyLabel: 'Codex (OpenAI) API 키' },
  { id: 'claude', label: 'Claude', keyLabel: 'Claude (Anthropic) API 키' },
  { id: 'gemini', label: 'Gemini', keyLabel: 'Gemini API 키' },
];

export const providerLabel = (provider: AiProvider): string =>
  AI_PROVIDERS.find((item) => item.id === provider)?.label ?? provider;

/* ---------- Gemini 모델 목록 (기존 설정 유지) ---------- */

export interface GeminiModelOption {
  id: string;
  label: string;
  note: string;
  /** 모델마다 지원하는 가장 낮은 thinking 단계 (REST enum) */
  thinkingLevel: 'MINIMAL' | 'LOW';
}

/*
 * 고를 수 있는 모델 목록. 기본값은 gemini-2.5-flash 의 공식 교체 모델이다
 * (2.5 Flash 는 신규 사용자에게 404 "no longer available to new users").
 * thinking 단계는 모델마다 달라서(3.8 Flash 는 minimal 미지원) 함께 적어 둔다.
 */
export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (기본)',
    note: '가장 빠르고 저렴해요',
    thinkingLevel: 'MINIMAL',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    note: '답 품질이 더 좋아요',
    thinkingLevel: 'LOW',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    note: '속도와 품질의 중간이에요',
    thinkingLevel: 'MINIMAL',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    note: '가볍고 저렴해요',
    thinkingLevel: 'MINIMAL',
  },
];

export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0];

/** Codex·Claude 기본 모델 — 설정에서 바꿀 수 있다 */
export const DEFAULT_MODELS: Record<AiProvider, string> = {
  codex: 'gpt-5-codex',
  claude: 'claude-sonnet-4-5',
  gemini: DEFAULT_GEMINI_MODEL.id,
};

/* ---------- 기기 저장 ---------- */

const PROVIDER_KEY = 'rb_ai_provider';
const KEY_STORE: Record<AiProvider, string> = {
  codex: 'rb_codex_api_key',
  claude: 'rb_claude_api_key',
  /* Gemini 키·모델은 예전 저장 자리 그대로 쓴다 (이미 넣어 둔 키 유지) */
  gemini: 'rb_gemini_api_key',
};
const MODEL_STORE: Record<AiProvider, string> = {
  codex: 'rb_codex_model',
  claude: 'rb_claude_model',
  gemini: 'rb_gemini_model',
};

const readStore = (name: string): string => {
  try {
    return window.localStorage.getItem(name) ?? '';
  } catch {
    return '';
  }
};
const writeStore = (name: string, value: string): void => {
  try {
    if (value) window.localStorage.setItem(name, value);
    else window.localStorage.removeItem(name);
  } catch {
    /* 저장 실패 시 무시 */
  }
};

export interface AiSettings {
  provider: AiProvider;
  keys: Record<AiProvider, string>;
  models: Record<AiProvider, string>;
}

const isProvider = (value: string): value is AiProvider =>
  value === 'codex' || value === 'claude' || value === 'gemini';

export function readAiSettings(): AiSettings {
  const savedProvider = readStore(PROVIDER_KEY);
  const keys = {
    codex: readStore(KEY_STORE.codex).trim(),
    claude: readStore(KEY_STORE.claude).trim(),
    gemini: readStore(KEY_STORE.gemini).trim(),
  };
  /* 예전에 Gemini 키만 넣어 둔 기기는 Gemini 를 쓰는 것으로 본다 */
  const provider: AiProvider = isProvider(savedProvider)
    ? savedProvider
    : keys.gemini
      ? 'gemini'
      : 'gemini';
  return {
    provider,
    keys,
    models: {
      codex: readStore(MODEL_STORE.codex).trim() || DEFAULT_MODELS.codex,
      claude: readStore(MODEL_STORE.claude).trim() || DEFAULT_MODELS.claude,
      gemini: readStore(MODEL_STORE.gemini).trim() || DEFAULT_MODELS.gemini,
    },
  };
}

function writeAiSettingsLocal(settings: AiSettings): void {
  writeStore(PROVIDER_KEY, settings.provider);
  (Object.keys(KEY_STORE) as AiProvider[]).forEach((provider) => {
    writeStore(KEY_STORE[provider], settings.keys[provider].trim());
    writeStore(MODEL_STORE[provider], settings.models[provider].trim());
  });
}

export const readAiProvider = (): AiProvider => readAiSettings().provider;
export const readAiKey = (provider: AiProvider): string => readAiSettings().keys[provider];
export const readAiModel = (provider: AiProvider): string => readAiSettings().models[provider];

/** 지금 고른 제공자의 키가 있는지 */
export function hasAiKey(): boolean {
  const settings = readAiSettings();
  return settings.keys[settings.provider].length > 0;
}

export function readGeminiModel(): GeminiModelOption {
  const saved = readStore(MODEL_STORE.gemini);
  return GEMINI_MODELS.find((model) => model.id === saved) ?? DEFAULT_GEMINI_MODEL;
}

/* ---------- 서버 저장 (로그인 계정 기준, 본인만) ---------- */

const TABLE = 'ai_settings';

interface AiSettingsRow {
  email: string;
  provider: string;
  codex_key: string;
  codex_model: string;
  claude_key: string;
  claude_model: string;
  gemini_key: string;
  gemini_model: string;
}

const toRow = (email: string, settings: AiSettings): AiSettingsRow => ({
  email,
  provider: settings.provider,
  codex_key: settings.keys.codex,
  codex_model: settings.models.codex,
  claude_key: settings.keys.claude,
  claude_model: settings.models.claude,
  gemini_key: settings.keys.gemini,
  gemini_model: settings.models.gemini,
});

async function myEmail(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    return (data.session?.user?.email ?? '').trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * 설정을 기기에 저장하고, 로그인 상태면 서버에도 올린다.
 * 서버 표가 아직 없으면 false 를 돌려준다 (기기 저장은 유지).
 */
export async function saveAiSettings(settings: AiSettings): Promise<boolean> {
  writeAiSettingsLocal(settings);
  syncPromise = null;
  const email = await myEmail();
  if (!email) return false;
  try {
    const { error } = await supabase.from(TABLE).upsert(toRow(email, settings), {
      onConflict: 'email',
    });
    return !error;
  } catch {
    return false;
  }
}

let syncPromise: Promise<AiSettings> | null = null;

/**
 * 서버 설정을 내려받아 기기와 맞춘다.
 * - 서버에 값이 있으면 서버 값을 기기에 반영한다 (다른 기기에서 바꾼 것).
 * - 서버가 비어 있고 기기에 키가 있으면 기기 값을 서버에 올린다 (첫 연결).
 * - 표가 없거나 로그인 전이면 기기 값 그대로 쓴다.
 */
export function syncAiSettings(): Promise<AiSettings> {
  if (!syncPromise) {
    syncPromise = (async () => {
      const local = readAiSettings();
      const email = await myEmail();
      if (!email) return local;
      try {
        const { data, error } = await supabase
          .from(TABLE)
          .select('email,provider,codex_key,codex_model,claude_key,claude_model,gemini_key,gemini_model')
          .eq('email', email)
          .maybeSingle();
        if (error) return local;
        const row = data as AiSettingsRow | null;
        if (!row) {
          if (local.keys.codex || local.keys.claude || local.keys.gemini) {
            await supabase.from(TABLE).upsert(toRow(email, local), { onConflict: 'email' });
          }
          return local;
        }
        const merged: AiSettings = {
          provider: isProvider(row.provider) ? row.provider : local.provider,
          keys: {
            codex: (row.codex_key ?? '').trim() || local.keys.codex,
            claude: (row.claude_key ?? '').trim() || local.keys.claude,
            gemini: (row.gemini_key ?? '').trim() || local.keys.gemini,
          },
          models: {
            codex: (row.codex_model ?? '').trim() || local.models.codex,
            claude: (row.claude_model ?? '').trim() || local.models.claude,
            gemini: (row.gemini_model ?? '').trim() || local.models.gemini,
          },
        };
        writeAiSettingsLocal(merged);
        /* 기기에만 있던 키가 합쳐졌으면 서버에도 올려 둔다 */
        if (
          merged.keys.codex !== (row.codex_key ?? '').trim() ||
          merged.keys.claude !== (row.claude_key ?? '').trim() ||
          merged.keys.gemini !== (row.gemini_key ?? '').trim()
        ) {
          await supabase.from(TABLE).upsert(toRow(email, merged), { onConflict: 'email' });
        }
        return merged;
      } catch {
        return local;
      }
    })();
  }
  return syncPromise;
}

/* ---------- AI 호출 (제공자별) ---------- */

export interface AiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/*
 * AI 오류는 코드로 구분해 던지고 aiErrorText가 사유별 문구로 바꾼다.
 * 일시적인 오류(429·5xx·네트워크·빈 답)는 잠깐 쉬었다 자동 재시도한다.
 */
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ProviderErrorBody {
  error?: {
    message?: string;
    status?: string;
    type?: string;
    details?: { '@type'?: string; retryDelay?: string }[];
  };
}

/** 구글 오류 본문에서 재시도 대기 시간(초)을 읽는다. 없으면 null */
function retryDelayMs(body: ProviderErrorBody): number | null {
  for (const detail of body.error?.details ?? []) {
    const match = detail.retryDelay?.match(/^([\d.]+)s$/);
    if (match) return Math.min(Number(match[1]) * 1000, 15000);
  }
  return null;
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('ai-network');
  }
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, body };
}

function throwForStatus(status: number, body: ProviderErrorBody): never {
  const message = body.error?.message ?? '';
  if (
    status === 401 ||
    (status === 400 && /api key|api_key|authentication/i.test(message)) ||
    status === 403
  ) {
    throw new Error(`bad-key:${message.slice(0, 120)}`);
  }
  const wait = retryDelayMs(body);
  throw new Error(`ai-http-${status}${wait ? `:${wait}` : ''}`);
}

async function askGeminiOnce(key: string, modelId: string, parts: AiPart[]): Promise<string> {
  const model =
    GEMINI_MODELS.find((option) => option.id === modelId) ?? DEFAULT_GEMINI_MODEL;
  const { ok, status, body } = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
    { 'x-goog-api-key': key },
    {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 4096,
        /*
         * Gemini 3 계열은 temperature 가 폐지됐고 thinkingBudget 0 도 거부하므로
         * (3.5 Flash-Lite 는 400), 모델별 가장 낮은 thinkingLevel 을 쓴다.
         * 생각 토큰이 답을 밀어내 빈 답이 오는 일을 막고 응답을 빠르게 한다.
         */
        thinkingConfig: { thinkingLevel: model.thinkingLevel },
      },
    },
  );
  if (!ok) throwForStatus(status, body as ProviderErrorBody);
  const parsed = body as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const text = (parsed.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!text) {
    const reason = parsed.promptFeedback?.blockReason ?? parsed.candidates?.[0]?.finishReason ?? '';
    throw new Error(`ai-empty${reason ? `:${reason}` : ''}`);
  }
  return text;
}

async function askCodexOnce(key: string, model: string, parts: AiPart[]): Promise<string> {
  const content = parts.map((part) =>
    part.inlineData
      ? {
          type: 'input_image',
          image_url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`,
        }
      : { type: 'input_text', text: part.text ?? '' },
  );
  const { ok, status, body } = await postJson(
    'https://api.openai.com/v1/responses',
    { Authorization: `Bearer ${key}` },
    {
      model,
      input: [{ role: 'user', content }],
      text: { format: { type: 'json_object' } },
      max_output_tokens: 4096,
    },
  );
  if (!ok) throwForStatus(status, body as ProviderErrorBody);
  const parsed = body as {
    output_text?: string;
    output?: { content?: { type?: string; text?: string }[] }[];
    status?: string;
  };
  const text = (
    parsed.output_text ??
    (parsed.output ?? [])
      .flatMap((item) => item.content ?? [])
      .map((item) => item.text ?? '')
      .join('')
  ).trim();
  if (!text) throw new Error(`ai-empty${parsed.status ? `:${parsed.status}` : ''}`);
  return text;
}

async function askClaudeOnce(key: string, model: string, parts: AiPart[]): Promise<string> {
  const content = parts.map((part) =>
    part.inlineData
      ? {
          type: 'image',
          source: {
            type: 'base64',
            media_type: part.inlineData.mimeType,
            data: part.inlineData.data,
          },
        }
      : { type: 'text', text: part.text ?? '' },
  );
  const { ok, status, body } = await postJson(
    'https://api.anthropic.com/v1/messages',
    {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      /* 브라우저에서 직접 부를 때 필요한 표시 */
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    { model, max_tokens: 4096, messages: [{ role: 'user', content }] },
  );
  if (!ok) throwForStatus(status, body as ProviderErrorBody);
  const parsed = body as {
    content?: { type?: string; text?: string }[];
    stop_reason?: string;
  };
  const text = (parsed.content ?? [])
    .map((item) => item.text ?? '')
    .join('')
    .trim();
  if (!text) throw new Error(`ai-empty${parsed.stop_reason ? `:${parsed.stop_reason}` : ''}`);
  return text;
}

const isTransient = (code: string): boolean =>
  code === 'ai-network' ||
  code.startsWith('ai-empty') ||
  /^ai-http-(429|500|502|503|504)(:|$)/.test(code);

/** 고른 제공자로 묻는다. 서버에 저장된 키가 있으면 먼저 내려받아 쓴다 */
export async function askAi(parts: AiPart[]): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('ai-offline');
  const settings = await syncAiSettings();
  const provider = settings.provider;
  const key = settings.keys[provider].trim();
  if (!key) throw new Error('no-key');
  const model = settings.models[provider].trim() || DEFAULT_MODELS[provider];
  const once = (): Promise<string> =>
    provider === 'codex'
      ? askCodexOnce(key, model, parts)
      : provider === 'claude'
        ? askClaudeOnce(key, model, parts)
        : askGeminiOnce(key, model, parts);
  let lastFailure: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await once();
    } catch (failure) {
      lastFailure = failure;
      const code = failure instanceof Error ? failure.message : '';
      if (!isTransient(code) || attempt === 2) throw failure;
      /* 구글이 알려 준 대기 시간이 있으면 그만큼, 없으면 1.5초→3.5초 쉬고 다시 */
      const hinted = Number(code.split(':')[1]);
      await sleep(Number.isFinite(hinted) && hinted > 0 ? hinted : attempt === 0 ? 1500 : 3500);
    }
  }
  throw lastFailure;
}

export function aiErrorText(failure: unknown): string {
  const code = failure instanceof Error ? failure.message : '';
  const label = providerLabel(readAiProvider());
  if (code === 'no-key') return `설정에서 ${label} API 키를 먼저 넣어 주세요.`;
  if (code.startsWith('bad-key')) {
    return `${label} API 키를 확인해 주세요. 설정에서 다시 넣을 수 있어요.`;
  }
  if (code.startsWith('ai-http-404')) {
    return '고른 AI 모델을 쓸 수 없어요. 설정 → AI 연결에서 다른 모델로 바꿔 주세요.';
  }
  if (code.startsWith('ai-http-429')) {
    return 'AI 사용 한도에 걸렸어요. 1분쯤 뒤에 다시 해 주세요.';
  }
  if (/^ai-http-(500|502|503|504)/.test(code)) {
    return 'AI 서버가 잠시 붐벼요. 잠시 뒤 다시 해 주세요.';
  }
  if (code === 'ai-offline') return '오프라인이라 AI를 쓸 수 없어요. 인터넷에 연결되면 다시 해 주세요.';
  if (code === 'ai-network') return 'AI에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
  if (code.startsWith('ai-empty')) return 'AI 답이 비어 왔어요. 다시 한 번 해 주세요.';
  if (code === 'ai-parse') return 'AI 답 형식이 깨져 왔어요. 다시 한 번 해 주세요.';
  /* 모르는 사유는 코드를 함께 보여 줘 다음에 원인을 바로 알 수 있게 한다 */
  return `AI가 답하지 못했어요${code ? ` (${code})` : ''}. 잠시 뒤 다시 해 주세요.`;
}
