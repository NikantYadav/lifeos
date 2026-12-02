'use client';

import { daysBetween, fromIso, iso } from '@/lib/dates';
import { contactOverdue, daysToBirthday, formatINR, healthLogFor, monthOf, monthSummary, nextStep, recentAverage } from '@/lib/life';
import { AppState } from '@/lib/types';
import type { Tab } from './Nav';

/** Four quiet tiles, one per life module, each a shortcut into that module. */
export default function Glance({
  state,
  today,
  onNavigate,
}: {
  state: AppState;
  today: Date;
  onNavigate: (t: Tab) => void;
}) {
  const todayKey = iso(today);

  // Goals
  const activeGoals = state.goals.filter((g) => g.status === 'active');
  const focus = activeGoals.map((g) => ({ g, step: nextStep(g) })).find((x) => x.step);

  // Money
  const sum = monthSummary(state, monthOf(todayKey));
  const budgetTotal = Object.values(state.budgets).reduce((a, b) => a + b, 0);

  // Health
  const log = healthLogFor(state, todayKey);
  const sleepAvg = recentAverage(state, today, 'sleep');
  const nextAppt = state.appointments
    .filter((a) => !a.done && a.date && a.date >= todayKey)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))[0];

  // Family
  const birthdays = state.familyMembers
    .map((m) => ({ m, d: daysToBirthday(m, today) }))
    .filter((x): x is { m: typeof x.m; d: number } => x.d !== null && x.d <= 14)
    .sort((a, b) => a.d - b.d);
  const toReach = state.familyMembers.filter((m) => contactOverdue(m, today));
  const familyOpen = state.familyItems.filter((i) => !i.done);
  const familyLate = familyOpen.filter((i) => i.due && daysBetween(today, fromIso(i.due)) < 0).length;

  return (
    <div className="glance">
      <button className="tile" onClick={() => onNavigate('goals')}>
        <span className="tile-k">Goals</span>
        {activeGoals.length === 0 ? (
          <span className="tile-v quiet">None yet</span>
        ) : (
          <>
            <span className="tile-v">{activeGoals.length} active</span>
            {focus && <span className="tile-s">Next: {focus.step} <em>({focus.g.title})</em></span>}
          </>
        )}
      </button>

      <button className="tile" onClick={() => onNavigate('money')}>
        <span className="tile-k">Money · this month</span>
        {state.transactions.length === 0 ? (
          <span className="tile-v quiet">Nothing logged</span>
        ) : (
          <>
            <span className="tile-v">{formatINR(sum.expense)} spent</span>
            {budgetTotal > 0 && (
              <span className={'tile-s' + (sum.expense > budgetTotal ? ' late' : '')}>
                {sum.expense > budgetTotal
                  ? `${formatINR(sum.expense - budgetTotal)} over budget`
                  : `${formatINR(budgetTotal - sum.expense)} left in budget`}
              </span>
            )}
          </>
        )}
      </button>

      <button className="tile" onClick={() => onNavigate('health')}>
        <span className="tile-k">Health</span>
        <span className={'tile-v' + (log ? '' : ' quiet')}>{log ? 'Logged today' : 'Not logged today'}</span>
        <span className="tile-s">
          {nextAppt
            ? `${nextAppt.title}, ${fromIso(nextAppt.date!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
            : sleepAvg !== null
              ? `Sleep ${sleepAvg.toFixed(1).replace(/\.0$/, '')} h over 7 days`
              : 'Sleep, energy, exercise'}
        </span>
      </button>

      <button className="tile" onClick={() => onNavigate('family')}>
        <span className="tile-k">Family</span>
        {state.familyMembers.length === 0 && familyOpen.length === 0 ? (
          <span className="tile-v quiet">Nobody added</span>
        ) : (
          <>
            <span className="tile-v">
              {birthdays[0]
                ? `${birthdays[0].m.name}'s birthday ${birthdays[0].d === 0 ? 'today' : `in ${birthdays[0].d} d`}`
                : toReach.length
                  ? `Reach out to ${toReach[0].name}`
                  : 'All close'}
            </span>
            <span className={'tile-s' + (familyLate ? ' late' : '')}>
              {familyOpen.length ? `${familyOpen.length} to do${familyLate ? `, ${familyLate} late` : ''}` : 'Nothing pending'}
              {toReach.length > 1 ? ` · ${toReach.length} to call` : ''}
            </span>
          </>
        )}
      </button>
    </div>
  );
}
