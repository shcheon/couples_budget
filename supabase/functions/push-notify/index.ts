// 부부 가계부 · 웹 푸시 발송 Edge Function
//
// ① Supabase Database Webhook 이 budget_entries 에 새 줄이 들어올 때(INSERT) 이 함수를 부릅니다.
//    같은 가계부의 다른 멤버(push_subscriptions)에게 제목 `가계부명`, 본문 `작성자, 지출 : 12,000원 기입완료` 로 보냅니다.
//    (아이폰 배너에서 잘리지 않도록 제목은 가계부 이름만, 본문은 한 줄로 짧게 — 카테고리·메모는 넣지 않습니다)
//    구독 행의 notify_budget 이 false 면 그 구독에는 보내지 않습니다(가계부 알림 끄기, v1.18.53).
// ② My Page 의 '테스트 알림 보내기' 는 `{ "test": true, "email": "..." }` 로 부릅니다.
//    그 사용자의 구독으로 "🔔 테스트 알림" 한 건을 보내고 `{ ok: true, sent: N }` 을 돌려줍니다.
//    (테스트는 알림 종류 설정과 상관없이 보냅니다)
// ③ 일정관리 cron 은 `{ "calendarToday": true }` 로 부릅니다.
//    오늘(KST) 일정이 있는 가계부 멤버 중 구독 행의 notify_calendar 가 false 가 아닌 사람에게만 보냅니다(일정 알림 끄기, v1.18.53).
//
// 배포: Supabase 대시보드 -> Edge Functions -> `push-on-budget-entry` -> Code 에 이 파일을 그대로 붙여넣고 Deploy.
//   - Secrets: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT / APP_URL
//   - Database Webhooks: budget_entries / INSERT / push-on-budget-entry
//   - 배포한 코드는 이 파일과 같게 유지합니다(다르면 알림이 안 가거나 옛 문구로 나갑니다).
//   - 알림 종류 칸(notify_budget·notify_calendar)은 supabase/push_prefs.sql 로 만듭니다.
//     칸이 아직 없어도 이 함수는 예전처럼 모든 구독에 알림을 보냅니다(기존 구독자 호환).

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
  test?: boolean;
  email?: string;
  calendarToday?: boolean;
}

interface SubRow {
  endpoint?: string;
  subscription?: unknown;
  p256dh?: string;
  auth?: string;
  notify_budget?: boolean | null;
  notify_calendar?: boolean | null;
}

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
const VAPID_PRIVATE = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
const VAPID_SUBJECT = (Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@example.com').trim();
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://shcheon.github.io/couples_budget/').replace(/\/$/, '');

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

/**
 * 두 이름이 같은 사람인지 — '천승현' 과 '승현' 처럼 한쪽이 다른 쪽의 끝자리면 같은 사람으로 본다.
 * (budget_entries.person 에는 성을 빼고 적는 경우가 있고, ledger_members.display_name 에는 성이 붙기도 한다)
 * 한 글자 이름은 아무 이름에나 걸리므로 보지 않는다.
 */
function sameName(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 2 && longer.endsWith(shorter);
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
    };
    const isAuthToken = String(claims.iss ?? '').includes('/auth/v1') && claims.aud === 'authenticated';
    if (!isAuthToken) return '';
    return String(claims.email ?? '').trim().toLowerCase();
  } catch {
    return '';
  }
}

async function lookupSubscriptions(emails: string[]): Promise<SubRow[]> {
  if (!emails.length) return [];
  const inList = emails.map((email) => `"${email}"`).join(',');
  const filter = `email=in.(${encodeURIComponent(inList)})`;
  let response = await rest(
    `push_subscriptions?select=endpoint,subscription,p256dh,auth,notify_budget,notify_calendar&${filter}`,
  );
  // 알림 종류 칸(push_prefs.sql)이 아직 없으면 그 칸 없이 읽는다 — 칸이 없으면 모두 받는 것으로 본다.
  if (!response.ok) {
    response = await rest(`push_subscriptions?select=endpoint,subscription,p256dh,auth&${filter}`);
  }
  if (!response.ok) {
    response = await rest(`push_subscriptions?select=endpoint,p256dh,auth&${filter}`);
  }
  if (!response.ok) {
    response = await rest(`push_subscriptions?select=endpoint,subscription&${filter}`);
  }
  if (!response.ok) return [];
  return (await response.json()) as SubRow[];
}

/** 구독 행이 이 종류의 알림을 받기로 했는지 — 칸이 없거나 null 이면 켜진 것으로 본다(기존 구독자 호환). */
function acceptsKind(row: SubRow, kind: 'budget' | 'calendar'): boolean {
  const value = kind === 'budget' ? row.notify_budget : row.notify_calendar;
  return value !== false;
}

async function pushTo(subs: SubRow[], payload: string): Promise<{ sent: number; stale: string[]; errors: string[] }> {
  let sent = 0;
  const stale: string[] = [];
  const errors: string[] = [];
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  } catch (e) {
    return { sent: 0, stale: [], errors: [`setVapidDetails: ${String(e)}`] };
  }
  await Promise.all(
    subs.map(async (row) => {
      const subscription = (row.subscription as PushSubscriptionLike | undefined) ??
        (row.p256dh
          ? { endpoint: String(row.endpoint ?? ''), keys: { p256dh: row.p256dh, auth: row.auth } }
          : undefined);
      if (!subscription || !subscription.endpoint) {
        errors.push('invalid_subscription_row');
        return;
      }
      try {
        await webpush.sendNotification(subscription, payload);
        sent += 1;
      } catch (error) {
        const err = error as { statusCode?: number; body?: string; message?: string };
        errors.push(`${err.statusCode ?? 'err'}: ${err.body ?? err.message ?? String(error)}`);
        if (err.statusCode === 404 || err.statusCode === 410) stale.push(subscription.endpoint);
      }
    }),
  );

  if (stale.length) {
    const endpointList = stale.map((endpoint) => `"${endpoint}"`).join(',');
    await rest(`push_subscriptions?endpoint=in.(${encodeURIComponent(endpointList)})`, { method: 'DELETE' });
  }
  return { sent, stale, errors };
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
    const { sent, errors } = await pushTo(subs, payload);
    return json({ ok: true, sent, count: subs.length, errors });
  }

  /* 일정관리 — 오늘(KST) 일정이 있는 가계부 멤버 전원에게 푸시 (cron 이 매일 아침 호출) */
  if (body.calendarToday === true) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
    const eventsResponse = await rest(
      `calendar_events?select=id,ledger_id,title,start_date,end_date,start_time&start_date=lte.${today}&end_date=gte.${today}`,
    );
    const events = eventsResponse.ok
      ? ((await eventsResponse.json()) as { id: string; ledger_id: string; title: string; start_time?: string | null }[])
      : [];
    let sentTotal = 0;
    for (const event of events) {
      const logResponse = await rest('calendar_push_log', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify({ event_id: event.id, push_date: today }),
      });
      const logged = logResponse.ok ? ((await logResponse.json()) as unknown[]) : [1];
      if (Array.isArray(logged) && logged.length === 0) continue;
      const membersResponse = await rest(
        `ledger_members?select=email&ledger_id=eq.${encodeURIComponent(event.ledger_id)}`,
      );
      const members = membersResponse.ok ? ((await membersResponse.json()) as { email?: string }[]) : [];
      const emails = [...new Set(members.map((m) => String(m.email ?? '').trim().toLowerCase()).filter(Boolean))];
      const subs = await lookupSubscriptions(emails);
      // 일정 알림을 꺼 둔 구독에는 보내지 않는다.
      const calendarSubs = subs.filter((row) => acceptsKind(row, 'calendar'));
      const when = event.start_time ? `${String(event.start_time).slice(0, 5)} · ` : '';
      const payload = JSON.stringify({
        title: '오늘 일정',
        body: `${when}${event.title}`,
        url: APP_URL,
        tag: `calendar-${event.id}-${today}`,
      });
      const { sent } = await pushTo(calendarSubs, payload);
      sentTotal += sent;
    }
    return json({ ok: true, sent: sentTotal, events: events.length, date: today });
  }

  const record = body.record ?? {};
  if (body.type && body.type !== 'INSERT') {
    return json({ ok: true, skipped: body.type });
  }
  const ledgerId = String(record.ledger_id ?? '');
  if (!ledgerId) {
    return json({ ok: true, skipped: 'no ledger_id' });
  }

  const [ledgerResponse, membersResponse] = await Promise.all([
    rest(`ledgers?select=name&id=eq.${encodeURIComponent(ledgerId)}`),
    rest(`ledger_members?select=email,display_name&ledger_id=eq.${encodeURIComponent(ledgerId)}`),
  ]);

  const ledgerRows = ledgerResponse.ok
    ? ((await ledgerResponse.json()) as { name?: string }[])
    : [];
  const ledgerName = String(ledgerRows[0]?.name ?? '').trim();

  const memberRows = membersResponse.ok
    ? ((await membersResponse.json()) as { email?: string; display_name?: string }[])
    : [];
  // 작성자 본인에게는 보내지 않는다.
  // created_by_email 이 있으면 그 이메일로, 없으면 person(작성자 이름)과 멤버 display_name 을 대조한다.
  const authorEmail = String(record.created_by_email ?? '').trim().toLowerCase();
  const authorName = String(record.person ?? '').trim().toLowerCase();

  const isAuthor = (row: { email?: string; display_name?: string }): boolean => {
    const email = String(row.email ?? '').trim().toLowerCase();
    const name = String(row.display_name ?? '').trim().toLowerCase();
    if (authorEmail) return !!email && email === authorEmail;
    return sameName(name, authorName);
  };

  const emails = memberRows
    .filter((row) => !isAuthor(row))
    .map((row) => String(row.email ?? '').trim().toLowerCase())
    .filter((email) => !!email);
  const uniqueEmails = [...new Set(emails)];

  if (uniqueEmails.length === 0) {
    return json({ ok: true, sent: 0, reason: memberRows.length ? 'only author' : 'no members' });
  }

  const subs = await lookupSubscriptions(uniqueEmails);
  // 가계부 알림을 꺼 둔 구독에는 보내지 않는다.
  const budgetSubs = subs.filter((row) => acceptsKind(row, 'budget'));

  const who = String(record.person ?? '').trim() || '함께 쓰는 사람';
  const kind = record.tx_type === 'income' ? '수입' : '지출';
  const amount = won(Number(record.amount ?? 0));
  const title = ledgerName || '리치봉봉';
  const text = `${who}, ${kind} : ${amount} 기입완료`;
  const payload = JSON.stringify({
    title,
    body: text,
    url: `${APP_URL}/?ledger=${encodeURIComponent(ledgerId)}`,
    tag: `entry-${record.id ?? Date.now()}`,
  });

  const { sent, errors } = await pushTo(budgetSubs, payload);
  return json({ ok: true, sent, skipped: subs.length - sent, errors });
});
