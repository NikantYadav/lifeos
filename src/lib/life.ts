import { daysBetween, fromIso, iso } from './dates';
import { AppState, FamilyItem, FamilyMember, Goal, GoalArea, HealthLog, Transaction } from './types';

/* ---------- Money ---------- */

export const EXPENSE_CATEGORIES = [
  'Food', 'Home', 'Transport', 'Bills', 'Health', 'Family', 'Shopping', 'Fun', 'Other',
] as const;
export const INCOME_CATEGORIES = ['Salary', 'Other'] as const;

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const formatINR = (n: number): string => inr.format(Math.round(n));

/** 'YYYY-MM' of a 'YYYY-MM-DD' key. */
export const monthOf = (dateKey: string): string => dateKey.slice(0, 7);

export function shiftMonth(ym: string, by: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export interface MonthSummary {
  income: number;
  expense: number;
  net: number;
  /** expense per category */
  byCategory: Record<string, number>;
  transactions: Transaction[];
}

export function monthSummary(state: AppState, ym: string): MonthSummary {
  const transactions = state.transactions
    .filter((t) => monthOf(t.date) === ym)
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  let income = 0;
  let expense = 0;
  const byCategory: Record<string, number> = {};
  for (const t of transactions) {
    if (t.kind === 'income') income += t.amount;
    else {
      expense += t.amount;
      byCategory[t.category] = (byCategory[t.category] ?? 0) + t.amount;
    }
  }
  return { income, expense, net: income - expense, byCategory, transactions };
}

/* ---------- Goals ---------- */

export const GOAL_AREAS: [GoalArea, string][] = [
  ['health', 'Health'],
  ['family', 'Family'],
  ['money', 'Money'],
  ['work', 'Work'],
  ['personal', 'Personal'],
];
export const areaLabel = (a: GoalArea): string => GOAL_AREAS.find(([k]) => k === a)?.[1] ?? a;

export function goalProgress(g: Goal): { done: number; total: number; pct: number } {
  const total = g.steps.length;
  const done = g.steps.filter((s) => s.done).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : g.status === 'done' ? 100 : 0 };
}

/** The first undone step of an active goal. */
export function nextStep(g: Goal): string | null {
  if (g.status !== 'active') return null;
  return g.steps.find((s) => !s.done)?.title ?? null;
}

/* ---------- Family ---------- */

/** Days until the member's next birthday (0 = today), or null with no birthday. */
export function daysToBirthday(m: FamilyMember, today: Date): number | null {
  if (!m.birthday) return null;
  const [mm, dd] = m.birthday.split('-').map(Number);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let next = new Date(start.getFullYear(), mm - 1, dd);
  if (next < start) next = new Date(start.getFullYear() + 1, mm - 1, dd);
  return daysBetween(start, next);
}

/** Days since last contact (null if never logged). */
export function daysSinceContact(m: FamilyMember, today: Date): number | null {
  return m.lastContact ? daysBetween(fromIso(m.lastContact), today) : null;
}

export function contactOverdue(m: FamilyMember, today: Date): boolean {
  if (!m.contactEveryDays) return false;
  const since = daysSinceContact(m, today);
  return since === null || since >= m.contactEveryDays;
}

/** How far ahead a dated reminder shows on Today. */
export const REMINDER_WINDOW_DAYS = 7;

/** Open, dated family items that are overdue or due within the window, soonest first. */
export function upcomingReminders(state: AppState, today: Date): FamilyItem[] {
  return state.familyItems
    .filter((i) => !i.done && i.due && daysBetween(today, fromIso(i.due)) <= REMINDER_WINDOW_DAYS)
    .sort((a, b) => a.due!.localeCompare(b.due!));
}

/** "Today", "Tomorrow", "2 d late", or the date with how far off it is. */
export function dueLabel(due: string, today: Date): string {
  const d = daysBetween(today, fromIso(due));
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 0) return `${-d} d late`;
  return `${fromIso(due).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, in ${d} d`;
}

/* ---------- Health ---------- */

export function healthLogFor(state: AppState, date: string): HealthLog | undefined {
  return state.healthLogs.find((h) => h.date === date);
}

/** Average of an optional numeric field over the last `days` days up to and including `today`. */
export function recentAverage(
  state: AppState,
  today: Date,
  field: 'sleep' | 'energy' | 'workout',
  days = 7
): number | null {
  const from = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1)));
  const to = iso(today);
  const vals = state.healthLogs
    .filter((h) => h.date >= from && h.date <= to && h[field] !== undefined)
    .map((h) => h[field] as number);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
