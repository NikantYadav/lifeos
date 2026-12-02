'use client';

import { needsSummary } from '@/lib/needs';
import { AppState } from '@/lib/types';
import HabitList from '../HabitList';
import MilestonePrompt from '../MilestonePrompt';
import SundayReview from '../SundayReview';
import TaskList from '../TaskList';

/** Everything waiting on you, in full: Sunday review, due habits, tasks, milestone check-ins. */
export default function NeedsPanel({
  state,
  update,
  todayKey,
  today,
  curWeek,
}: {
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  todayKey: string;
  today: Date;
  curWeek: number;
}) {
  const n = needsSummary(state, today, curWeek);
  return (
    <section className="panel needs-page">
      {n.total === 0 && (
        <div className="empty-state"><b>Nothing waiting on you</b><span>Due habits, tasks and milestone check-ins show up here.</span></div>
      )}
      {n.sunday && <div id="n-review"><SundayReview state={state} update={update} curWeek={curWeek} /></div>}
      <div id="n-habits"><HabitList state={state} update={update} todayKey={todayKey} today={today} /></div>
      <div id="n-tasks"><TaskList state={state} update={update} todayKey={todayKey} curWeek={curWeek} /></div>
      <div id="n-miles"><MilestonePrompt state={state} update={update} todayKey={todayKey} today={today} /></div>
    </section>
  );
}
