import { useEffect, useMemo, useState } from 'react';
import EntryList from './EntryList';
import { IconClock } from './Icons';
import PiggyBank from './PiggyBank';
import MonthBar from './MonthBar';
import SummaryCard from './SummaryCard';
import { filterByMonth, totalsOf } from '../lib/entries';
import { currentMonth, shiftMonth } from '../lib/format';
import { initialOf, personNames, personTone } from '../lib/people';
import { getSharedLedger, type SharedLookup } from '../lib/supabase';
import { ALL_FILTER, type Filter, type SharedLedger } from '../types';
import { useI18n } from '../lib/i18n';

interface SharedViewProps {
  /** 주소의 ?share= 값 */
  token: string;
}

function minutesLeft(expiresAt: string): number {
  const until = Date.parse(expiresAt);
  if (!Number.isFinite(until)) return 60;
  return Math.max(0, Math.ceil((until - Date.now()) / 60_000));
}

/**
 * 1시간 임시 보기 링크로 들어왔을 때의 화면.
 * 로그인 없이 읽기 전용 대시보드·내역만 보여 주고, 입력·수정·삭제·메뉴는 두지 않는다.
 */
export default function SharedView({ token }: SharedViewProps) {
  const { t } = useI18n();
  const [lookup, setLookup] = useState<SharedLookup | { status: 'loading' }>({ status: 'loading' });
  const [period, setPeriod] = useState<string>(currentMonth());
  const [filter, setFilter] = useState<Filter>(ALL_FILTER);
  const [query, setQuery] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLookup({ status: 'loading' });
    void getSharedLedger(token).then((result) => {
      if (alive) setLookup(result);
    });
    return () => {
      alive = false;
    };
  }, [token]);

  // 남은 시간을 30초마다 다시 센다 — 0이 되면 만료 화면.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const data: SharedLedger | null = lookup.status === 'ok' ? lookup.data : null;
  const left = data ? minutesLeft(data.expiresAt) : 0;
  const expired = lookup.status === 'expired' || (data !== null && left <= 0);

  const members = data?.members ?? [];
  const people = useMemo(() => personNames(members, data?.entries ?? []), [members, data]);
  const monthEntries = useMemo(
    () => filterByMonth(data?.entries ?? [], period),
    [data, period],
  );
  const peopleForMonth = useMemo(() => {
    const set = new Set<string>(people);
    monthEntries.forEach((entry) => set.add(entry.person));
    return [...set];
  }, [people, monthEntries]);
  const totals = useMemo(() => totalsOf(monthEntries, peopleForMonth), [monthEntries, peopleForMonth]);
  const visible = useMemo(
    () => (filter === ALL_FILTER ? monthEntries : monthEntries.filter((entry) => entry.person === filter)),
    [monthEntries, filter],
  );

  if (expired) {
    return (
      <div className="shared">
        <div className="shared-card">
          <span className="boot-bag">
            <PiggyBank />
          </span>
          <h1>{t('만료된 공유 링크예요')}</h1>
          <p>
            {t('이 링크는 1시간 동안만 열려요. 함께 쓰는 사람에게 새 보기 링크를 받아 주세요.')}
          </p>
          <a className="save-btn shared-btn" href="./">
            {t('리치봉봉으로 가기')}
          </a>
        </div>
      </div>
    );
  }

  if (lookup.status === 'loading') {
    return (
      <div className="boot" role="status">
        <span className="boot-bag">
          <PiggyBank />
        </span>
        <p className="boot-label">{t('로딩중')}</p>
        <span className="boot-bar" aria-hidden="true">
          <span />
        </span>
      </div>
    );
  }

  if (lookup.status !== 'ok') {
    return (
      <div className="shared">
        <div className="shared-card">
          <span className="boot-bag">
            <PiggyBank />
          </span>
          <h1>{lookup.status === 'missing' ? t('링크를 찾을 수 없어요') : t('아직 열 수 없어요')}</h1>
          <p>
            {lookup.status === 'missing'
              ? t('주소가 잘못됐거나 지워진 링크예요. 함께 쓰는 사람에게 새 링크를 받아 주세요.')
              : t('보기 링크 기능을 준비 중이에요. 잠시 뒤 다시 열어 주세요.')}
          </p>
          <a className="save-btn shared-btn" href="./">
            {t('리치봉봉으로 가기')}
          </a>
        </div>
      </div>
    );
  }

  const ledger = data!.ledger;
  const heads = members.slice(0, 2);
  const memberNames = members.map((member) => member.display_name).join(', ');

  return (
    <>
      <div className="app shared-app">
        <header className="top shared-top">
          <div className="brand">
            <span className="brand-icon">
              <PiggyBank />
            </span>
            <div className="brand-txt">
              <div className="title-row">
                <h1>{ledger.name}</h1>
                <span className="who" title={memberNames ? t('함께 쓰는 사람 · {names}', { names: memberNames }) : t('함께 쓰는 사람')}>
                  {heads.map((member) => (
                    <span key={member.id} className={`av av-${personTone(member.display_name)}`} aria-hidden="true">
                      {initialOf(member.display_name)}
                    </span>
                  ))}
                </span>
              </div>
              <div className="sub-row">
                <p>{memberNames ? t('{names} 함께 쓰는 경비 기록', { names: memberNames }) : t('함께 쓰는 경비 기록')}</p>
              </div>
            </div>
          </div>
        </header>

        <p className="shared-badge" role="status">
          <IconClock className="badge-ico" /> {t('1시간 임시 보기 전용 · {n}분 남음', { n: left })}
        </p>

        <MonthBar
          month={period}
          onPrev={() => setPeriod((current) => shiftMonth(current, -1))}
          onNext={() => setPeriod((current) => shiftMonth(current, 1))}
        />

        <SummaryCard totals={totals} people={peopleForMonth} month={period} entries={monthEntries} readOnly />

        <EntryList
          entries={visible}
          people={peopleForMonth}
          filter={filter}
          onFilterChange={setFilter}
          query={query}
          onQueryChange={setQuery}
          onSelect={() => undefined}
          onDelete={() => undefined}
          onExport={() => undefined}
          readOnly
          showExport={false}
        />
      </div>

      <p className="shared-foot">
        {t('읽기 전용으로 보고 있어요')} · <a href="./">{t('리치봉봉 열기')}</a>
      </p>
    </>
  );
}
