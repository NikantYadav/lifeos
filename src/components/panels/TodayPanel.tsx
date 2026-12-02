'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { currentSchedIndex, rowsForWeek, weekLetter } from '@/lib/dates';
import { AppState, DayEntry, Plan, SchedRow } from '@/lib/types';
import Glance from '../Glance';
import HabitList from '../HabitList';
import type { Tab } from '../Nav';
import MilestonePrompt, { dueMilestones } from '../MilestonePrompt';
import SchedList from '../SchedList';
import SkipReasonPrompt from '../SkipReasonPrompt';
import SundayReview from '../SundayReview';
import TaskList from '../TaskList';
import { dueHabits } from '@/lib/habits';
import { visibleTasks } from '@/lib/tasks';

function getDay(state: AppState, key: string): DayEntry {
  return state.days[key] ?? { c: {}, n: {} };
}

/**
 * One compact, single-line activity row: checkbox + title, with the
 * skip-reason picker tucked behind a small "why?" trigger instead of always
 * showing its own line, so a long list of daily activities stays scannable
 * on a phone without excess scrolling.
 */
function ActivityRow({
  checkKey,
  label,
  done,
  onToggle,
  state,
  update,
  todayKey,
  planId,
  onOpenPlan,
}: {
  checkKey: string;
  label: string;
  done: boolean;
  onToggle: () => void;
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  todayKey: string;
  planId?: string;
  onOpenPlan?: (planId: string) => void;
}) {
  const [showSkip, setShowSkip] = useState(false);
  const skipped = state.skips.find((s) => s.date === todayKey && s.checkKey === checkKey);

  return (
    <div className="chk-compact">
      <button
        className={'chk-compact-btn' + (done ? ' on' : '')}
        onClick={onToggle}
        aria-pressed={done}
      >
        <i />
        <span>{label}</span>
      </button>
      {planId && onOpenPlan && (
        <button
          className="chk-compact-plan"
          onClick={() => onOpenPlan(planId)}
          aria-label={`Open plan details for ${label}`}
          title="Open plan details"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 4h6v6M10 14L20 4M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
          </svg>
        </button>
      )}
      {!done && !skipped && !showSkip && (
        <button className="chk-compact-why" onClick={() => setShowSkip(true)} aria-label={`Why skip ${label}?`}>
          why?
        </button>
      )}
      {!done && (showSkip || skipped) && (
        <div className="chk-compact-skip">
          <SkipReasonPrompt state={state} update={update} date={todayKey} checkKey={checkKey} />
        </div>
      )}
    </div>
  );
}

/** One activity-list row: a check key plus the label/sub text to show. */
interface Activity {
  key: string;
  label: string;
  sub?: string;
  /** The plan this activity's details live in, when one shares its id. */
  planId?: string;
}

/**
 * Today's activity list: every key-block schedule row for this day of week,
 * in schedule order, plus any `state.checks` entries whose key isn't already
 * covered by one of those rows (protein, skin, etc. have no schedule row on
 * every day, so they'd otherwise never surface as a toggle).
 */
function buildActivities(rows: SchedRow[], checks: AppState['checks'], plans: Plan[]): Activity[] {
  const planIds = new Set(plans.map((p) => p.id));
  const fromSchedule: Activity[] = [];
  const seen = new Set<string>();

  for (const [, title, note, isKeyBlock, planId] of rows) {
    if (!isKeyBlock || !planId || seen.has(planId)) continue;
    seen.add(planId);
    fromSchedule.push({ key: planId, label: title, sub: note || undefined, planId: planIds.has(planId) ? planId : undefined });
  }

  const fromChecks: Activity[] = checks
    .filter(([k]) => !seen.has(k))
    .map(([k, lbl, sub]) => ({ key: k, label: lbl, sub: sub || undefined, planId: planIds.has(k) ? k : undefined }));

  return [...fromSchedule, ...fromChecks];
}

function mins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** One board panel: a fixed header with a count, and a body that scrolls on its own. */
function Card({
  id,
  title,
  badge,
  alert,
  children,
  bodyRef,
}: {
  id: string;
  title: string;
  badge?: string;
  alert?: boolean;
  children: ReactNode;
  bodyRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className="bcard" id={id}>
      <div className="bcard-head">
        <h2>{title}</h2>
        {badge && <span className={'bcard-badge' + (alert ? ' alert' : '')}>{badge}</span>}
      </div>
      <div className="bcard-body" ref={bodyRef}>{children}</div>
    </div>
  );
}

export default function TodayPanel({
  state,
  update,
  todayKey,
  dayOfWeek,
  now,
  curWeek,
  onOpenPlan,
  onNavigate,
}: {
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  todayKey: string;
  dayOfWeek: number;
  now: Date | null;
  curWeek: number;
  onOpenPlan?: (planId: string) => void;
  onNavigate: (t: Tab) => void;
}) {
  const today = now ?? new Date(0);
  const day = getDay(state, todayKey);
  const entry = state.schedule[dayOfWeek];
  const week = weekLetter(curWeek);
  const rows = rowsForWeek(entry?.[1] ?? [], week);
  const label = entry?.[0] ?? '';
  const nowIndex = now ? currentSchedIndex(rows, now) : undefined;

  const toggleCheck = (k: string) => {
    update((draft) => {
      const d = draft.days[todayKey] ?? { c: {}, n: {} };
      d.c = { ...d.c, [k]: !d.c[k] };
      draft.days[todayKey] = d;
    });
  };

  const activities = buildActivities(rows, state.checks, state.plans);
  const doneCount = activities.filter((a) => day.c[a.key]).length;
  const left = activities.length - doneCount;
  // Not-done first, done sunk to the bottom.
  const ordered = [...activities].sort((a, b) => Number(!!day.c[a.key]) - Number(!!day.c[b.key]));

  // Everything that wants an answer today, counted so nothing hides in a scroll.
  const nTasks = visibleTasks(state.tasks, curWeek).length;
  const nHabits = dueHabits(state.habits, today).length;
  const nMilestones = dueMilestones(state, today).length;
  const isSunday = dayOfWeek === 0;
  const needs = nTasks + nHabits + nMilestones;

  // Now / next block.
  const nowMin = today.getHours() * 60 + today.getMinutes();
  const cur = nowIndex !== undefined && nowIndex >= 0 ? rows[nowIndex] : undefined;
  const nextIdx = nowIndex !== undefined && nowIndex >= 0
    ? (nowIndex + 1 < rows.length ? nowIndex + 1 : -1)
    : rows.findIndex((r) => mins(r[0]) > nowMin);
  const next = nextIdx >= 0 ? rows[nextIdx] : undefined;
  const minsToNext = next ? (mins(next[0]) - nowMin + 1440) % 1440 : null;

  // Keep the current block in view inside the schedule panel.
  const schedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = schedRef.current;
    const li = box?.querySelector<HTMLElement>('li.now');
    if (box && li) box.scrollTop = Math.max(0, li.offsetTop - box.clientHeight / 3);
  }, [nowIndex, todayKey]);

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const chips: { id: string; text: string; alert?: boolean }[] = [
    ...(isSunday ? [{ id: 'n-review', text: 'Sunday review', alert: true }] : []),
    { id: 'b-acts', text: activities.length === 0 ? 'No activities today' : left === 0 ? 'All activities done' : `${left} activit${left === 1 ? 'y' : 'ies'} left`, alert: left > 0 },
    ...(nHabits ? [{ id: 'n-habits', text: `${nHabits} habit${nHabits === 1 ? '' : 's'} due`, alert: true }] : []),
    ...(nTasks ? [{ id: 'n-tasks', text: `${nTasks} task${nTasks === 1 ? '' : 's'}`, alert: true }] : []),
    ...(nMilestones ? [{ id: 'n-miles', text: `${nMilestones} milestone check-in${nMilestones === 1 ? '' : 's'}`, alert: true }] : []),
  ];

  return (
    <section className="board">
      <p className="now-line">
        {cur ? <><b>Now</b> {cur[1]}</> : <b>Free now</b>}
        {next && <> · next {next[1]} at {next[0]}</>}
      </p>
      <nav className="att-strip" aria-label="What's on today">
        {chips.map((c, i) => (
          <button key={i} className={'att-chip' + (c.alert ? ' alert' : ' ok')} onClick={() => jump(c.id)}>{c.text}</button>
        ))}
      </nav>

      <div className="board-grid">
        <Card id="b-now" title={label ? label.split('.')[0] : 'Schedule'} badge={`Week ${week}`} bodyRef={schedRef}>
          <div className="nowbox">
            {cur ? (
              <>
                <span className="nowbox-k">Now · {cur[0]}</span>
                <span className="nowbox-v">{cur[1]}</span>
                {cur[2] && <span className="nowbox-s">{cur[2]}</span>}
              </>
            ) : (
              <span className="nowbox-v quiet">Nothing scheduled right now</span>
            )}
            {next && (
              <span className="nowbox-next">
                Next: <b>{next[1]}</b> at {next[0]}
                {minsToNext !== null && minsToNext < 180 ? ` · in ${minsToNext} min` : ''}
              </span>
            )}
          </div>
          <SchedList rows={rows} nowIndex={nowIndex} />
        </Card>

        <Card
          id="b-acts"
          title="Activities"
          badge={`${doneCount} / ${activities.length}`}
          alert={left > 0}
        >
          <div className="chk-compact-list">
            {ordered.map(({ key, label: lbl, planId }) => (
              <ActivityRow
                key={key}
                checkKey={key}
                label={lbl}
                done={!!day.c[key]}
                onToggle={() => toggleCheck(key)}
                state={state}
                update={update}
                todayKey={todayKey}
                planId={planId}
                onOpenPlan={onOpenPlan}
              />
            ))}
          </div>
        </Card>

        <Card
          id="b-needs"
          title="Needs you"
          badge={needs + (isSunday ? 1 : 0) === 0 ? 'Clear' : String(needs + (isSunday ? 1 : 0))}
          alert={needs + (isSunday ? 1 : 0) > 0}
        >
          {needs === 0 && !isSunday && <p className="board-empty">Nothing waiting on you.</p>}
          {isSunday && <div id="n-review"><SundayReview state={state} update={update} curWeek={curWeek} /></div>}
          <div id="n-habits"><HabitList state={state} update={update} todayKey={todayKey} today={today} /></div>
          <div id="n-tasks"><TaskList state={state} update={update} todayKey={todayKey} curWeek={curWeek} /></div>
          <div id="n-miles"><MilestonePrompt state={state} update={update} todayKey={todayKey} today={today} /></div>
        </Card>

        <Card id="b-life" title="Life">
          <Glance state={state} today={today} onNavigate={onNavigate} />
        </Card>
      </div>
    </section>
  );
}
