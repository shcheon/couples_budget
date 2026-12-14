// 부부 가계부 · 웹 푸시 발송 Edge Function
//
// ① Supabase Database Webhook 이 budget_entries 에 새 줄이 들어올 때(INSERT) 이 함수를 부릅니다.
//    같은 가계부의 다른 멤버(push_subscriptions)에게 "[가계부명] OO님이 지출을 기입했어요." 알림을 보냅니다.
// ② My Page 의 '테스트 알림 보내기' 는 `{ "test": true, "email": "..." }` 로 부릅니다.
//    그 사용자의 구독으로 "🔔 테스트 알림" 한 건을 보내고 `{ ok: true, sent: N }` 을 돌려줍니다.
//
// 준비물은 README 의 "웹 푸시" 항목을 보세요. 요약:
//   supabase functions deploy push-notify --no-verify-jwt
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:...
//   (SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 자동으로 넣어 줍니다)
//   Database Webhooks: budget_entries / INSERT / push-notify

import webpush from 'npm:web-push@3.6.7';

interface EntryRecord {
  id?: string;
  ledger_id?: string;
  tx_type?: 'income' | 'expense';
  amount?: number;
  tx_date?: string;
  person?: string;
  category?: string;
  memo?: string;
  created_by_email?: string;
}

interface PushSubscriptionLike {
  endpoint: string;
  expirationTime?: number | null;
  keys?: { p256dh?: string; auth?: string };
}

interface WebhookBody {
  type?: string;
  table?: string;
  record?: EntryRecord;
  /** 테스트 알림 요청 */
  test?: boolean;
  /** 테스트 알림을 받을 사람 (JWT 에서 이메일을 못 찾았을 때만 쓴다) */
  email?: string;
}

interface SubRow {
  endpoint?: string;
  subscription?: unknown;
  p256dh?: string;
  auth?: string;
}

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
const VAPID_PRIVATE = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
const VAPID_SUBJECT = (Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@example.com').trim();
/** 알림을 누르면 열리는 앱 주소 */
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://shcheon.github.io/couples_budget/').replace(/\/$/, '');

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function won(value: number): string {
  try {
    return `${Math.round(value).toLocaleString('ko-KR')}원`;
  } catch {
    return `${Math.round(value)}원`;
  }
}

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

/** Authorization 헤더의 Supabase access token 에서 이메일을 꺼낸다 (없으면 ''). */
function emailFromJwt(request: Request): string {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) return '';
  try {
    const base = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base + '='.repeat((4 - (base.length % 4)) % 4);
    const raw = atob(padded);
    const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as {
      email?: string;
      aud?: string;
      iss?: string;
      role?: string;
    };
    // anon 키처럼 이메일이 없는 토큰은 여기서 걸러진다.
    const isAuthToken = String(claims.iss ?? '').includes('/auth/v1') && claims.aud === 'authenticated';
    if (!isAuthToken) return '';
    return String(claims.email ?? '').trim().toLowerCase();
  } catch {
    return '';
  }
}

/** 이메일들로 이 기기들의 구독을 찾는다. (다른 앱과 같은 표라 컬럼이 다를 수 있어 차례로 시도) */
async function lookupSubscriptions(emails: string[]): Promise<SubRow[]> {
  if (!emails.length) return [];
  // PostgREST 문법(`=in.(…)`)은 그대로 두고 값 목록만 인코딩한다.
  // 필터 전체를 encodeURIComponent 로 감싸면 `=` 가 %3D 가 되어 조건이 통째로 무시된다.
  const inList = emails.map((email) => `"${String(email).trim().toLowerCase()}"`).join(',');
  const filter = `email=in.(${encodeURIComponent(inList)})`;
  const selects = ['endpoint,subscription,p256dh,auth', 'endpoint,subscription', 'endpoint,p256dh,auth'];
  for (const select of selects) {
    const response = await rest(`push_subscriptions?select=${select}&${filter}`);
    if (response.ok) return (await response.json()) as SubRow[];
  }
  return [];
}

/** 구독들로 알림을 보내고, 사라진 구독(404/410)은 표에서 치운다. */
async function pushTo(subs: SubRow[], payload: string): Promise<{ sent: number; stale: string[] }> {
  let sent = 0;
  const stale: string[] = [];
  await Promise.all(
    subs.map(async (row) => {
      const subscription = (row.subscription as PushSubscriptionLike | undefined) ??
        (row.p256dh
          ? { endpoint: String(row.endpoint ?? ''), keys: { p256dh: row.p256dh, auth: row.auth } }
          : undefined);
      if (!subscription || !subscription.endpoint) return;
      try {
        await webpush.sendNotification(subscription, payload);
        sent += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) stale.push(subscription.endpoint);
      }
    }),
  );

  if (stale.length) {
    const endpointList = stale.map((endpoint) => `"${endpoint}"`).join(',');
    await rest(`push_subscriptions?endpoint=in.(${encodeURIComponent(endpointList)})`, { method: 'DELETE' });
  }
  return { sent, stale };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS });
  }

  if (!VAPID_PUBLIC || !VAPID_PRIVATE || !SUPABASE_URL || !SERVICE_KEY) {
    return json({ ok: false, error: 'missing_env', detail: 'VAPID 키와 SUPABASE 설정을 확인하세요.' }, 500);
  }

  let body: WebhookBody = {};
  try {
    body = (await request.json()) as WebhookBody;
  } catch {
    return json({ ok: true, skipped: 'no body' });
  }

  /* ------------------------------------------------ ② 테스트 알림 (My Page) */
  if (body.test === true) {
    const target = emailFromJwt(request) || String(body.email ?? '').trim().toLowerCase();
    if (!target) return json({ ok: false, error: 'no_email' }, 400);
    const subs = await lookupSubscriptions([target]);
    if (!subs.length) {
      return json({ ok: true, sent: 0, reason: 'no subscription' });
    }
    const payload = JSON.stringify({
      title: '🔔 테스트 알림',
      body: '푸시 알림이 정상적으로 연결되었어요!',
      url: APP_URL,
      tag: `test-${Date.now()}`,
    });
    const { sent } = await pushTo(subs, payload);
    return json({ ok: true, sent });
  }

  /* --------------------------------------- ① 새 내역 알림 (Database Webhook) */
  const record = body.record ?? {};
  if (body.type && body.type !== 'INSERT') {
    return json({ ok: true, skipped: body.type });
  }
  const ledgerId = String(record.ledger_id ?? '');
  if (!ledgerId) {
    return json({ ok: true, skipped: 'no ledger_id' });
  }

  // 이 가계부의 멤버 이메일 (글쓴이는 빼고) 과 가계부 이름
  const [membersResponse, ledgerResponse] = await Promise.all([
    rest(`ledger_members?select=email,display_name&ledger_id=eq.${encodeURIComponent(ledgerId)}`),
    rest(`ledgers?select=name&id=eq.${encodeURIComponent(ledgerId)}`),
  ]);
  const memberRows = membersResponse.ok
    ? ((await membersResponse.json()) as { email?: string; display_name?: string }[])
    : [];
  // 가계부 이름을 못 가져오면 제목에서 대괄호 부분만 뺀다.
  let ledgerName = '';
  try {
    if (ledgerResponse.ok) {
      const ledgerRows = (await ledgerResponse.json()) as { name?: string }[];
      ledgerName = String(ledgerRows[0]?.name ?? '').trim();
    }
  } catch {
    ledgerName = '';
  }
  const author = String(record.created_by_email ?? '').toLowerCase();
  const emails = memberRows
    .map((row) => String(row.email ?? '').trim().toLowerCase())
    .filter((email) => email && email !== author);
  const uniqueEmails = [...new Set(emails)];

  if (uniqueEmails.length === 0) {
    return json({ ok: true, sent: 0, reason: 'no members' });
  }

  const subs = await lookupSubscriptions(uniqueEmails);

  const who = String(record.person ?? '함께 쓰는 사람');
  const kind = record.tx_type === 'income' ? '수입' : '지출';
  const amount = won(Number(record.amount ?? 0));
  const category = String(record.category ?? '').trim();
  const memo = String(record.memo ?? '').trim();
  const title = `${ledgerName ? `[${ledgerName}] ` : ''}${who}님이 ${kind}을 기입했어요.`;
  const detail = category && memo ? ` · ${category} (${memo})` : category ? ` · ${category}` : memo ? ` · (${memo})` : '';
  const text = `금액: ${amount}${detail}`;
  const payload = JSON.stringify({
    title,
    body: text,
    url: `${APP_URL}/?ledger=${encodeURIComponent(ledgerId)}`,
    tag: `entry-${record.id ?? Date.now()}`,
  });

  const { sent } = await pushTo(subs, payload);
  return json({ ok: true, sent, skipped: subs.length - sent });
});
