/**
 * 2세 계획 준비 — 「우리 아이 로드맵」의 체크리스트·지원금·검진 일정을
 * 「영어스피킹」 튜토리얼처럼 3단계(임신준비 → 임신중 → 출산) 스텝퍼로 옮긴 화면.
 *
 * - 단계는 탭으로도, 아래 이전/다음 단추로도 오간다. 막아 두는 단계는 없다(순서가 정해진 학습이 아니다).
 * - 체크는 항목마다 localStorage 에 따로 남는다(lib/babyPlan.ts). 진행률은 단계별·전체로 센다.
 * - 역할(남편·아내·함께)과 필수/옵션으로 걸러 볼 수 있고, 항목마다 이유와 자세한 설명을 펼친다.
 * - 3단계는 다시 출산·신생아 / 영유아로 나눠 보여 주고, 검진·접종 일정은 타임라인으로 붙인다.
 */

import { useMemo, useState } from 'react';
import {
  BABY_BENEFITS,
  BABY_GROUPS,
  BABY_ITEMS,
  BABY_SCHEDULE,
  BABY_STEPS,
  BABY_TOTAL,
  babyItemsOfStep,
  type BabyBenefit,
  type BabyItem,
  type BabyNeed,
  type BabyRole,
  type BabyStepKey,
  type BabyStage,
} from '../data/babyPlan';
import { readBabyDue, readBabyStep, readBabyTicks, saveBabyDue, saveBabyStep, saveBabyTick } from '../lib/babyPlan';
import { todayISO } from '../lib/format';
import { IconCheck, IconChevron } from './Icons';
import EdgeSwipeBack from './EdgeSwipeBack';
import { useI18n } from '../lib/i18n';

const ROLE_LABEL: Record<BabyRole, string> = { husband: '남편', wife: '아내', both: '함께' };
const NEED_LABEL: Record<BabyNeed, string> = { must: '필수', opt: '옵션' };

type RoleFilter = BabyRole | 'all';

/** 비용 탭 — 지원금을 재무결산처럼 일회성/월/조건부·무료로 나눈 대표 금액(원). 조건부는 합계에서 뺀다. */
const BABY_COST: Record<string, { kind: 'once' | 'monthly' | 'cond'; won?: number }> = {
  bn_amh: { kind: 'once', won: 180000 },
  bn_infert: { kind: 'cond' },
  bn_card: { kind: 'once', won: 1000000 },
  bn_highrisk: { kind: 'cond' },
  bn_folic: { kind: 'cond' },
  bn_farm: { kind: 'cond' },
  bn_first: { kind: 'once', won: 2000000 },
  bn_parent: { kind: 'monthly', won: 1000000 },
  bn_child: { kind: 'monthly', won: 100000 },
  bn_care: { kind: 'once', won: 764000 },
  bn_screen: { kind: 'cond' },
  bn_preterm: { kind: 'cond' },
  bn_work: { kind: 'cond' },
  bn_pension: { kind: 'cond' },
  bn_check: { kind: 'cond' },
  bn_vac: { kind: 'cond' },
  bn_yangyuk: { kind: 'monthly', won: 100000 },
  bn_idolbom: { kind: 'cond' },
  bn_nuri: { kind: 'cond' },
};

function wonText(won: number): string {
  return won >= 10000 ? `${(won / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만원` : `${won.toLocaleString('ko-KR')}원`;
}
type NeedFilter = BabyNeed | 'all';

const ROLE_TABS: { key: RoleFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'husband', label: '남편' },
  { key: 'wife', label: '아내' },
  { key: 'both', label: '함께' },
];

const NEED_TABS: { key: NeedFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'must', label: '필수' },
  { key: 'opt', label: '옵션' },
];

function ymdToUTC(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
}

function dateText(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 예정일까지 남은 날 · 임신 주수 — 기기 시간대의 오늘을 기준으로 센다. */
function dueSummary(due: string): { dday: string; note: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return null;
  const left = Math.round((ymdToUTC(due) - ymdToUTC(todayISO())) / 86400000);
  if (left > 0) {
    const passed = Math.max(0, 280 - left);
    const week = Math.floor(passed / 7);
    const day = passed % 7;
    return { dday: `D-${left}`, note: `임신 ${week}주 ${day}일 · ${dateText(due)}` };
  }
  if (left === 0) return { dday: 'D-day', note: `오늘이 출산예정일이에요 · ${dateText(due)}` };
  return { dday: `D+${-left}`, note: `출산 후 ${-left}일 · ${dateText(due)}` };
}

export default function BabyPlanView() {
  const { t } = useI18n();
  const [step, setStep] = useState<BabyStepKey>(readBabyStep);
  const [role, setRole] = useState<RoleFilter>('all');
  const [need, setNeed] = useState<NeedFilter>('all');
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => readBabyTicks(BABY_ITEMS.map((item) => item.id)));
  /** 펼쳐 둔 체크 항목 — 한 번에 하나만 펼친다 */
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [openBenefit, setOpenBenefit] = useState<string | null>(null);
  /** 3단계 안에서 보는 갈래 — 출산·신생아 / 영유아 */
  const [part, setPart] = useState<BabyStage>('birth');
  const [due, setDue] = useState<string>(readBabyDue);
  /** 여행계획처럼 목록(단계 항목) → 상세(탭)로 나눈다 */
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'check' | 'benefit' | 'cost' | 'schedule'>('check');

  const stepIndex = BABY_STEPS.findIndex((item) => item.key === step);
  const stepDef = BABY_STEPS[stepIndex];
  const stepItems = useMemo(() => babyItemsOfStep(step), [step]);
  const doneCount = (list: readonly BabyItem[]) => list.filter((item) => ticks[item.id]).length;
  const overallDone = doneCount(BABY_ITEMS);
  const overallPct = Math.round((overallDone / BABY_TOTAL) * 100);

  const goStep = (key: BabyStepKey) => {
    setStep(key);
    saveBabyStep(key);
    setOpenItem(null);
    setOpenBenefit(null);
    setTab('check');
    setOpen(true);
    if (key === 'birth') setPart('birth');
    window.scrollTo(0, 0);
  };

  const goList = () => {
    setOpen(false);
    window.scrollTo(0, 0);
  };

  const toggle = (id: string) => {
    const on = !ticks[id];
    saveBabyTick(id, on);
    setTicks((prev) => {
      const next = { ...prev };
      if (on) next[id] = true;
      else delete next[id];
      return next;
    });
  };

  const changeDue = (value: string) => {
    setDue(value);
    saveBabyDue(value);
  };

  /** 이 단계에서 보여 줄 체크 항목 — 3단계는 고른 갈래만 */
  const visible = stepItems.filter(
    (item) =>
      (step !== 'birth' || item.stage === part) &&
      (role === 'all' || item.role === role) &&
      (need === 'all' || item.need === need),
  );
  const stepParts = stepDef.parts;
  const stepBenefits = BABY_BENEFITS.filter((benefit) => stepDef.stages.includes(benefit.stage));
  const dueInfo = dueSummary(due);

  return (
    <EdgeSwipeBack className="bp" onBack={() => { if (open) goList(); }}>
      {/* ---------- 머리: 전체 진행률 (목록) ---------- */}
      {!open ? (
      <section className="bp-hero" aria-label={t('2세 계획 준비 진행률')}>
        <span className="bp-hero-badge">
          <span aria-hidden="true">🍼</span> {t('우리 아이 로드맵')}
        </span>
        <div className="bp-hero-row">
          <p className="bp-hero-pct">
            <b>{overallPct}</b>
            <i>%</i>
          </p>
          <p className="bp-hero-meta">
            <b>{t('{n}개 완료', { n: overallDone })}</b>
            <span>{t('체크리스트 {n}개', { n: BABY_TOTAL })}</span>
          </p>
        </div>
        <div className="bp-bar" role="presentation">
          <span style={{ width: `${overallPct}%` }} />
        </div>
      </section>
      ) : null}

      {/* ---------- 목록: 단계별 항목 (여행계획 목록처럼) ---------- */}
      {!open ? (
        <>
          <ol className="bp-cards" aria-label={t('2세 계획 단계')}>
            {BABY_STEPS.map((item) => {
              const list = babyItemsOfStep(item.key);
              const done = doneCount(list);
              const full = done === list.length;
              const pct = list.length ? Math.round((done / list.length) * 100) : 0;
              const benefits = BABY_BENEFITS.filter((b) => item.stages.includes(b.stage)).length;
              return (
                <li key={item.key}>
                  <button type="button" className="card bp-card" onClick={() => goStep(item.key)}>
                    <span className={`bp-card-no${full ? ' is-full' : ''}`} aria-hidden="true">
                      {full ? <IconCheck /> : item.no}
                    </span>
                    <span className="bp-card-main">
                      <b>{t(item.name)}</b>
                      <i>{t(item.line)}</i>
                      <span className="bp-card-bar" role="presentation">
                        <span style={{ width: `${pct}%` }} />
                      </span>
                      <em>
                        {t('체크리스트')} {done}/{list.length}
                        {benefits ? ` · ${t('받을 수 있는 지원금')} ${benefits}` : ''}
                        {item.key === 'birth' ? ` · ${t('검진·접종 일정')} ${BABY_SCHEDULE.length}` : ''}
                      </em>
                    </span>
                    <IconChevron className="bp-card-chev" />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="bp-note">
            금액과 일정은 2026년 12월 13일 기준 보건복지부·국민건강보험공단·질병관리청·고용노동부 안내를
            정리한 것이에요. 지자체 지원금과 산후조리비는 지역·소득·출산 순위에 따라 달라지니 신청 전에
            담당 기관에 확인하세요. 이 화면은 의료적 판단을 대신하지 않아요.
          </p>
        </>
      ) : null}

      {/* ---------- 상세: 단계 안 탭 (여행 상세처럼) ---------- */}
      {open ? (
        <>
          <button type="button" className="bp-back" onClick={goList}>
            <span aria-hidden="true">←</span> {t('목록으로')}
          </button>
          <section className="card bp-detail-head" aria-label={t(stepDef.name)}>
            <div>
              <h2>{t(stepDef.name)}</h2>
              <p>{t(stepDef.line)}</p>
            </div>
            <b>
              {doneCount(stepItems)}/{stepItems.length}
            </b>
          </section>
          <ol
            className="bp-tabs"
            role="tablist"
            aria-label={t(stepDef.name)}
            style={{ gridTemplateColumns: `repeat(${step === 'birth' ? 4 : 3}, minmax(0, 1fr))` }}
          >
            {(
              [
                { key: 'check' as const, label: '체크리스트' },
                { key: 'benefit' as const, label: '받을 수 있는 지원금' },
                { key: 'cost' as const, label: '비용' },
                ...(step === 'birth' ? [{ key: 'schedule' as const, label: '검진·접종 일정' }] : []),
              ]
            ).map((item) => (
              <li key={item.key} className={tab === item.key ? 'is-now' : undefined}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                >
                  {t(item.label)}
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      {/* ---------- 2단계: 출산예정일 D-day ---------- */}
      {open && tab === 'check' && step === 'preg' ? (
        <section className="card bp-due" aria-label={t('출산예정일')}>
          <div className="bp-due-head">
            <h2>{t('출산예정일')}</h2>
            {due ? <button className="bp-due-clear" type="button" onClick={() => changeDue('')}>{t('지우기')}</button> : null}
          </div>
          {dueInfo ? (
            <div className="bp-due-nums">
              <b className={dueInfo.dday.startsWith('D+') ? 'is-after' : undefined}>{dueInfo.dday}</b>
              <span>{dueInfo.note}</span>
            </div>
          ) : (
            <p className="bp-due-empty">{t('예정일을 넣으면 D-day와 임신 주수가 보여요.')}</p>
          )}
          <input
            className="bp-due-input"
            type="date"
            value={due}
            aria-label={t('출산예정일')}
            onChange={(event) => changeDue(event.target.value)}
          />
        </section>
      ) : null}

      {/* ---------- 체크리스트 ---------- */}
      {open && tab === 'check' ? (
      <section className="card bp-list" aria-label={t('체크리스트')}>
        <div className="bp-list-head">
          <h2>
            {t('{step} 체크리스트', { step: t(stepDef.name) })}
            <em>
              {doneCount(step === 'birth' ? stepItems.filter((item) => item.stage === part) : stepItems)}/
              {step === 'birth' ? stepItems.filter((item) => item.stage === part).length : stepItems.length}
            </em>
          </h2>
        </div>

        {step === 'birth' ? (
          <div className="bp-parts" role="tablist" aria-label={t('출산 단계 안의 갈래')}>
            {stepParts.map((partDef) => {
              const list = stepItems.filter((item) => item.stage === partDef.stage);
              const now = partDef.stage === part;
              return (
                <button
                  key={partDef.stage}
                  type="button"
                  role="tab"
                  aria-selected={now}
                  className={`bp-part${now ? ' is-on' : ''}`}
                  onClick={() => {
                    setPart(partDef.stage);
                    setOpenItem(null);
                  }}
                >
                  <b>{t(partDef.name)}</b>
                  <i>{t(partDef.line)}</i>
                  <span>
                    {doneCount(list)}/{list.length}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="bp-filters">
          <div className="bp-filter" role="group" aria-label={t('역할로 거르기')}>
            <span className="bp-filter-lb">{t('역할')}</span>
            {ROLE_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`bp-chip${role === tab.key ? ' is-on' : ''}`}
                aria-pressed={role === tab.key}
                onClick={() => setRole(tab.key)}
              >
                {t(tab.label)}
              </button>
            ))}
          </div>
          <div className="bp-filter" role="group" aria-label={t('필수·옵션으로 거르기')}>
            <span className="bp-filter-lb">{t('구분')}</span>
            {NEED_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`bp-chip${need === tab.key ? ' is-on' : ''}`}
                aria-pressed={need === tab.key}
                onClick={() => setNeed(tab.key)}
              >
                {t(tab.label)}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="bp-empty">
            <p>{t('고른 조건에 맞는 항목이 없어요.')}</p>
            <button
              type="button"
              onClick={() => {
                setRole('all');
                setNeed('all');
              }}
            >
              {t('조건 풀기')}
            </button>
          </div>
        ) : (
          BABY_GROUPS.filter((group) => visible.some((item) => item.group === group.key)).map((group) => {
            const all = stepItems.filter((item) => item.group === group.key);
            const list = visible.filter((item) => item.group === group.key);
            return (
              <section className="bp-group" key={group.key} aria-label={group.name}>
                <header className="bp-group-h">
                  <h3>{group.name}</h3>
                  {group.when ? <span className="bp-group-when">{group.when}</span> : null}
                  <em>
                    {doneCount(all)}/{all.length}
                  </em>
                </header>
                <ul className="bp-items">
                  {list.map((item) => {
                    const on = Boolean(ticks[item.id]);
                    const opened = openItem === item.id;
                    return (
                      <li className={`bp-item${on ? ' is-done' : ''}`} key={item.id}>
                        <button
                          type="button"
                          className="bp-check"
                          role="checkbox"
                          aria-checked={on}
                          aria-label={`${item.title} ${on ? t('완료 취소') : t('완료로 표시')}`}
                          onClick={() => toggle(item.id)}
                        >
                          {on ? <IconCheck /> : null}
                        </button>
                        <div className="bp-body">
                          <button
                            type="button"
                            className="bp-title"
                            aria-expanded={item.detail ? opened : undefined}
                            onClick={() => setOpenItem(opened ? null : item.id)}
                          >
                            <b>{item.title}</b>
                            <span className="bp-badges">
                              <i className={`bp-role r-${item.role}`}>{t(ROLE_LABEL[item.role])}</i>
                              <i className={`bp-need n-${item.need}`}>{t(NEED_LABEL[item.need])}</i>
                              {item.when ? <i className="bp-when">{item.when}</i> : null}
                              {item.amount ? <i className="bp-amt">{item.amount}</i> : null}
                            </span>
                          </button>
                          <p className="bp-why">{item.why}</p>
                          {item.detail ? (
                            <>
                              {opened ? <p className="bp-detail">{item.detail}</p> : null}
                              <button
                                type="button"
                                className="bp-more"
                                aria-expanded={opened}
                                onClick={() => setOpenItem(opened ? null : item.id)}
                              >
                                {opened ? t('접기') : t('자세히')}
                                <IconChevron className={opened ? 'is-up' : undefined} />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
      </section>
      ) : null}

      {/* ---------- 비용 (재무결산식 요약 + 항목) ---------- */}
      {open && tab === 'cost' ? (
        <section className="card bp-sec" aria-label={t('비용')}>
          <div className="bp-sec-head">
            <h2>
              {t('비용')} <em>{stepBenefits.length}</em>
            </h2>
            <p>{t('받을 수 있는 지원금을 일회성·월·조건부로 나눈 대표 금액이에요')}</p>
          </div>
          {(() => {
            const rows = (['once', 'monthly', 'cond'] as const).map((kind) => {
              const list = stepBenefits.filter((b) => (BABY_COST[b.id]?.kind ?? 'cond') === kind);
              const sum = list.reduce((acc, b) => acc + (BABY_COST[b.id]?.won ?? 0), 0);
              return { kind, list, sum };
            });
            const label = { once: '일회성 지원', monthly: '월 지원', cond: '조건부·무료' } as const;
            return (
              <>
                <table className="bp-cost-table">
                  <thead>
                    <tr>
                      <th>{t('구분')}</th>
                      <th>{t('항목')}</th>
                      <th>{t('합계')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.kind}>
                        <td>{t(label[row.kind])}</td>
                        <td>{row.list.length}</td>
                        <td>{row.kind === 'cond' ? '—' : `${row.kind === 'monthly' ? `${t('월')} ` : ''}${wonText(row.sum)}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.map((row) =>
                  row.list.length ? (
                    <section className="bp-group" key={row.kind} aria-label={t(label[row.kind])}>
                      <header className="bp-group-h">
                        <h3>{t(label[row.kind])}</h3>
                        <em>{row.kind === 'cond' ? row.list.length : wonText(row.sum)}</em>
                      </header>
                      <ul className="bp-cost-items">
                        {row.list.map((b) => (
                          <li key={b.id}>
                            <span>
                              <b>{b.title}</b>
                              {b.when ? <i>{b.when}</i> : null}
                            </span>
                            <em>{b.amount}</em>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null,
                )}
                <p className="bp-cost-note">
                  {t('합계는 첫째·대표 금액 기준이고, 조건부·무료 항목은 합계에서 뺐어요. 실제 금액은 소득·지역·출산 순위에 따라 달라져요.')}
                </p>
              </>
            );
          })()}
        </section>
      ) : null}

      {/* ---------- 지원금 ---------- */}
      {open && tab === 'benefit' && stepBenefits.length > 0 ? (
        <section className="card bp-sec" aria-label={t('받을 수 있는 지원금')}>
          <div className="bp-sec-head">
            <h2>
              {t('받을 수 있는 지원금')} <em>{stepBenefits.length}</em>
            </h2>
            <p>{t('2026년 기준 · 신청 전 담당 기관에 한 번 더 확인하세요')}</p>
          </div>
          <ul className="bp-benefits">
            {stepBenefits.map((benefit: BabyBenefit) => {
              const opened = openBenefit === benefit.id;
              return (
                <li className={`bp-benefit${opened ? ' is-open' : ''}`} key={benefit.id}>
                  <button
                    type="button"
                    className="bp-benefit-h"
                    aria-expanded={opened}
                    onClick={() => setOpenBenefit(opened ? null : benefit.id)}
                  >
                    <span className="bp-benefit-t">
                      <b>{benefit.title}</b>
                      {benefit.amount ? <i>{benefit.amount}</i> : null}
                    </span>
                    <IconChevron className={opened ? 'is-up' : undefined} />
                  </button>
                  {opened ? (
                    <div className="bp-benefit-body">
                      <dl>
                        {benefit.who ? (
                          <>
                            <dt>{t('누가')}</dt>
                            <dd>{benefit.who}</dd>
                          </>
                        ) : null}
                        {benefit.when ? (
                          <>
                            <dt>{t('언제')}</dt>
                            <dd>{benefit.when}</dd>
                          </>
                        ) : null}
                        {benefit.how ? (
                          <>
                            <dt>{t('어떻게')}</dt>
                            <dd>{benefit.how}</dd>
                          </>
                        ) : null}
                      </dl>
                      {benefit.note ? <p className="bp-benefit-note">{benefit.note}</p> : null}
                      {benefit.links.map((link) => (
                        <a className="bp-link" key={link.url} href={link.url} target="_blank" rel="noreferrer noopener">
                          {link.label} ↗
                        </a>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ---------- 3단계: 검진·접종 일정 ---------- */}
      {open && tab === 'schedule' && step === 'birth' ? (
        <section className="card bp-sec" aria-label={t('검진·접종 일정')}>
          <div className="bp-sec-head">
            <h2>
              {t('검진·접종 일정')} <em>{BABY_SCHEDULE.length}</em>
            </h2>
            <p>{t('출생 직후 ~ 만 6세 · 누르면 체크리스트와 함께 체크돼요')}</p>
          </div>
          <ol className="bp-tl">
            {BABY_SCHEDULE.map((row, index) => {
              const on = row.item ? Boolean(ticks[row.item]) : false;
              return (
                <li className={`bp-tl-row${on ? ' is-done' : ''}`} key={`${row.title}-${index}`}>
                  <div className="bp-tl-main">
                    <span className="bp-tl-when">{row.when}</span>
                    <i className={`bp-kind k-${row.kind}`}>{row.kind}</i>
                    <b className="bp-tl-t">{row.title}</b>
                  </div>
                  {row.item ? (
                    <button
                      type="button"
                      className="bp-tl-check"
                      role="checkbox"
                      aria-checked={on}
                      aria-label={`${row.title} ${on ? t('완료 취소') : t('완료로 표시')}`}
                      onClick={() => toggle(row.item)}
                    >
                      {on ? <IconCheck /> : null}
                    </button>
                  ) : (
                    <span className="bp-tl-check is-quiet" aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {/* ---------- 단계 이동 ---------- */}
      {open ? (
      <div className="bp-nav">
        <button
          type="button"
          className="bp-nav-btn"
          disabled={stepIndex === 0}
          onClick={() => goStep(BABY_STEPS[stepIndex - 1].key)}
        >
          {t('← 이전')}
        </button>
        <button
          type="button"
          className="bp-nav-btn is-next"
          disabled={stepIndex === BABY_STEPS.length - 1}
          onClick={() => goStep(BABY_STEPS[stepIndex + 1].key)}
        >
          {stepIndex === BABY_STEPS.length - 1 ? t('마지막 단계') : t('다음 · {name} →', { name: t(BABY_STEPS[stepIndex + 1].name) })}
        </button>
      </div>
      ) : null}

      {open ? (
      <p className="bp-note">
        금액과 일정은 2026년 12월 13일 기준 보건복지부·국민건강보험공단·질병관리청·고용노동부 안내를
        정리한 것이에요. 지자체 지원금과 산후조리비는 지역·소득·출산 순위에 따라 달라지니 신청 전에
        담당 기관에 확인하세요. 이 화면은 의료적 판단을 대신하지 않아요.
      </p>
      ) : null}
    </EdgeSwipeBack>
  );
}
