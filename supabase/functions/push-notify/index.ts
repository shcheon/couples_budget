// 부부 가계부 · 웹 푸시 발송 Edge Function
//
// Supabase Database Webhook 이 budget_entries 에 새 줄이 들어올 때(INSERT) 이 함수를 부릅니다.
// 같은 가계부의 다른 멤버(push_subscriptions)에게 "OO 님이 내역을 넣었어요" 알림을 보냅니다.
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
}

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@example.com';
/** 알림을 누르면 열리는 앱 주소 */
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://shcheon.github.io/couples_budget/').replace(/\/$/, '');

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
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

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, content-type',
      },
    });
  }

  if (!VAPID_PUBLIC || !VAPID_PRIVATE || !SUPABASE_URL || !SERVICE_KEY) {
    return new Response(
      JSON.stringify({ ok: false, error: 'missing_env', detail: 'VAPID 키와 SUPABASE 설정을 확인하세요.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  let body: WebhookBody = {};
  try {
    body = (await request.json()) as WebhookBody;
  } catch {
    return new Response(JSON.stringify({ ok: true, skipped: 'no body' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const record = body.record ?? {};
  if (body.type && body.type !== 'INSERT') {
    return new Response(JSON.stringify({ ok: true, skipped: body.type }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const ledgerId = String(record.ledger_id ?? '');
  if (!ledgerId) {
    return new Response(JSON.stringify({ ok: true, skipped: 'no ledger_id' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 이 가계부의 멤버 이메일 (글쓴이는 빼고)
  const membersResponse = await rest(
    `ledger_members?select=email,display_name&ledger_id=eq.${encodeURIComponent(ledgerId)}`,
  );
  const memberRows = membersResponse.ok
    ? ((await membersResponse.json()) as { email?: string; display_name?: string }[])
    : [];
  const author = String(record.created_by_email ?? '').toLowerCase();
  const emails = memberRows
    .map((row) => String(row.email ?? '').trim().toLowerCase())
    .filter((email) => email && email !== author);
  const uniqueEmails = [...new Set(emails)];

  if (uniqueEmails.length === 0) {
    return new Response(JSON.stringify({ ok: true, sent: 0, reason: 'no members' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const filter = `email=in.(${uniqueEmails.map((email) => `"${email}"`).join(',')})`;
  let subsResponse = await rest(
    `push_subscriptions?select=endpoint,subscription&${encodeURIComponent(filter)}`,
  );
  // 다른 앱이 쓰던 표는 p256dh/auth 칸으로 저장해 두었을 수 있다.
  if (!subsResponse.ok) {
    subsResponse = await rest(
      `push_subscriptions?select=endpoint,p256dh,auth&${encodeURIComponent(filter)}`,
    );
  }
  const subs = subsResponse.ok
    ? ((await subsResponse.json()) as {
        endpoint?: string;
        subscription?: unknown;
        p256dh?: string;
        auth?: string;
      }[])
    : [];

  const who = String(record.person ?? '함께 쓰는 사람');
  const kind = record.tx_type === 'income' ? '수입' : '지출';
  const amount = won(Number(record.amount ?? 0));
  const memo = String(record.memo ?? '').trim();
  const title = `${who} 님이 ${kind}을 넣었어요`;
  const text = `${record.category ?? '기타'} ${kind === '수입' ? '+' : '-'}${amount}${memo ? ` · ${memo}` : ''}`;
  const payload = JSON.stringify({
    title,
    body: text,
    url: `${APP_URL}/?ledger=${encodeURIComponent(ledgerId)}`,
    tag: `entry-${record.id ?? Date.now()}`,
  });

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

  // 사라진 구독은 치운다.
  if (stale.length) {
    const endpointFilter = `endpoint=in.(${stale.map((endpoint) => `"${endpoint}"`).join(',')})`;
    await rest(`push_subscriptions?${encodeURIComponent(endpointFilter)}`, { method: 'DELETE' });
  }

  return new Response(JSON.stringify({ ok: true, sent, skipped: subs.length - sent }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
