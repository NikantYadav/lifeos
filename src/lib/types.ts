export type DayCounts = Record<string, number>;
export type DayChecks = Record<string, boolean>;

export interface DayEntry {
  c: DayChecks;
  n: DayCounts;
}

export interface Person {
  id: string;
  name: string;
  where: string;
  stage: 1 | 2 | 3 | 4;
  last: string;
}

export type ApproachOutcome = 'bailed' | 'short' | 'good' | 'ig' | 'closed';

export interface Approach {
  id: string;
  date: string;
  where: string;
  opener: string;
  out: ApproachOutcome;
  lesson: string;
}

export interface WeightEntry {
  id: string;
  date: string;
  kg: number;
}

/** Which of two alternating plan weeks a row runs in — see weekLetter(). */
export type AltWeek = 'A' | 'B';

/** [time "HH:MM", title, note, isKeyBlock?, planId?, week?] — no `week` means every week. */
export type SchedRow = [time: string, title: string, note: string, isKeyBlock?: number, planId?: string, week?: AltWeek];

/** Keyed by JS Date.getDay(), 0 = Sunday. */
export type WeekSchedule = Record<number, [label: string, rows: SchedRow[]]>;

/**
 * [key, label, sub, days?] — `days` is JS getDay() (0 = Sunday), ints 0-6,
 * deduped and sorted. Absent means due every day.
 */
export type Check = [key: string, label: string, sub: string, days?: number[]];

export type WeekGoals = Record<string, number>;

export interface Plan {
  id: string;
  name: string;
  aim: string;
  when?: string[];
  where?: string[];
  how?: string[];
  quota?: string[];
  good?: string;
  /** Fixed text — never a target of an AI-proposed diff. */
  bad?: string;
  warn?: string;
  /** Fixed text — never a target of an AI-proposed diff. */
  ask?: string[];
  milestones?: [week: number, description: string][];
}

export type TaskStatus = 'pending' | 'done' | 'dropped';

export interface Task {
  id: string;
  title: string;
  detail: string;
  planId?: string;
  /** 0-based week index, same convention as currentWeekIndex(). */
  triggerWeek: number;
  status: TaskStatus;
  createdAt: number;
  doneAt?: string;
  droppedAt?: string;
  droppedReason?: string;
  /** Set aside on purpose: kept in the list but not due, shown only under "Later" until the user starts it. */
  parked?: boolean;
}

/**
 * Something the user took out of their week to keep it simple, held until they are ready to bring
 * it back. `rows` are timetable rows for one weekday; `check` is a daily check (with its weekly goal).
 */
export interface LaterItem {
  id: string;
  kind: 'rows' | 'check';
  title: string;
  detail?: string;
  /** rows only: JS getDay(), 0 = Sunday. */
  dow?: number;
  rows?: SchedRow[];
  check?: Check;
  /** check only: its weekly goal, if it had one. */
  goal?: number;
  /** ms epoch */
  parkedAt: number;
}

export type HabitCadence =
  | { kind: 'everyNDays'; n: number }
  | { kind: 'weeklyOnDays'; days: number[] }
  | { kind: 'everyNWeeks'; n: number };

export interface Habit {
  id: string;
  title: string;
  planId?: string;
  cadence: HabitCadence;
  lastDone?: string;
  createdAt: number;
}

export type SkipReason = 'tired' | 'work' | 'no_want' | 'no_plan' | 'sick' | 'better' | 'custom';

export interface SkipRecord {
  id: string;
  date: string;
  checkKey: string;
  reason: SkipReason;
  note?: string;
  createdAt: number;
}

export type MilestoneStatus = 'hit' | 'partial' | 'missed';

export interface MilestoneCheckIn {
  id: string;
  planId: string;
  week: number;
  /** Snapshot of the milestone text at check-in time, so later plan edits don't rewrite history. */
  description: string;
  status: MilestoneStatus;
  note?: string;
  checkedAt: string;
}

/**
 * A single proposed change from a Sunday review. `field` deliberately excludes
 * 'bad' | 'ask' at the type level — those plan fields are fixed text and can
 * never be an AI-review mutation target.
 *
 * 'task' and 'habit' diffs let the review add, drop, or retime queue items —
 * still gated behind the same accept/edit/reject flow as everything else;
 * nothing here writes to AppState until the user applies it.
 */
export interface ProposedDiff {
  kind: 'plan' | 'schedule' | 'weekGoals' | 'task' | 'habit' | 'scheduleRow' | 'newPlan' | 'check' | 'log' | 'milestoneCheck';
  planId?: string;
  field?: 'aim' | 'when' | 'where' | 'how' | 'quota' | 'warn' | 'milestones';
  dayOfWeek?: number;
  key?: string;

  /**
   * task/habit diffs: 'add' has no existingId; 'drop'/'retime' require one.
   * scheduleRow diffs: 'add' | 'update' | 'remove'.
   */
  op?: 'add' | 'drop' | 'retime' | 'update' | 'remove';
  existingId?: string;
  title?: string;
  detail?: string;
  triggerWeek?: number;

  /** scheduleRow only: 0-based position in schedule[dayOfWeek][1] (insertion position for 'add'). */
  index?: number;
  /** scheduleRow add/update: the new row, [time, title, note, isKeyBlock 0|1, planId|null, week A|B|null]. */
  row?: [time: string, title: string, note: string, isKeyBlock: number, planId: string | null, week: AltWeek | null];
  /** habit add (optional; client defaults to weekly) and habit retime (required), chat only. */
  cadence?: HabitCadence;

  /** newPlan: the full new plan (never carries bad/ask). `after` is the same object. */
  plan?: NewPlanFields;

  /** check/count: 'add' | 'update' | 'remove' (count has no update). `key` holds the check/count key. */
  label?: string;
  sub?: string;
  /** check add/update: weekdays 0 = Sunday..6, or null = daily. */
  days?: number[] | null;
  /** count add: optional weekly goal; count remove: the goal being deleted (if any). */
  weekGoal?: number;

  /** log: what is being logged, and for which day (YYYY-MM-DD). */
  target?: 'check' | 'person' | 'weight' | 'approach';
  date?: string;
  done?: boolean;
  /** log count: ABSOLUTE new value for the day. */
  value?: number;
  kg?: number;
  person?: LogPerson;
  approach?: LogApproach;

  /** milestoneCheck. `description` is the server-filled milestone text snapshot. */
  week?: number;
  status?: MilestoneStatus;
  note?: string;
  description?: string;

  before: unknown;
  after: unknown;
  reason: string;
}

export interface NewPlanFields {
  id: string;
  name: string;
  aim: string;
  when?: string[];
  where?: string[];
  how?: string[];
  quota?: string[];
  warn?: string;
  milestones?: [week: number, description: string][];
}

export interface LogPerson {
  id?: string;
  name: string;
  where?: string;
  stage?: 1 | 2 | 3 | 4;
  last?: string;
}

export interface LogApproach {
  where: string;
  opener: string;
  out: ApproachOutcome;
  lesson: string;
}

export type DiffDecision = 'accepted' | 'edited' | 'rejected';

export interface SundayReview {
  id: string;
  weekIndex: number;
  generatedAt: number;
  narrative: string;
  pattern: string;
  proposedDiffs: ProposedDiff[];
  diffDecisions: Record<string, DiffDecision>;
  editedValues?: Record<string, unknown>;
}

export type GoalArea = 'health' | 'family' | 'money' | 'work' | 'personal';
export type GoalStatus = 'active' | 'paused' | 'done';

export interface GoalStep {
  id: string;
  title: string;
  done: boolean;
}

/** A goal or project: an outcome, optionally with a target date and a short list of next steps. */
export interface Goal {
  id: string;
  title: string;
  area: GoalArea;
  /** Why it matters, in the user's words. */
  why?: string;
  /** YYYY-MM-DD */
  targetDate?: string;
  status: GoalStatus;
  steps: GoalStep[];
  createdAt: number;
}

export type TransactionKind = 'expense' | 'income';

export interface Transaction {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Always positive; `kind` says which way it goes. Rupees. */
  amount: number;
  kind: TransactionKind;
  category: string;
  note: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  /** MM-DD, year not needed. */
  birthday?: string;
  notes: string;
  /** YYYY-MM-DD of the last time you spoke or met. */
  lastContact?: string;
  /** Nudge when this many days pass without contact. */
  contactEveryDays?: number;
}

/** Something to do for or with family. */
export interface FamilyItem {
  id: string;
  title: string;
  memberId?: string;
  /** YYYY-MM-DD */
  due?: string;
  done: boolean;
  createdAt: number;
}

/** One entry per day (the UI upserts by date). Every measure is optional. */
export interface HealthLog {
  id: string;
  date: string;
  /** hours */
  sleep?: number;
  /** 1 (drained) to 5 (great) */
  energy?: number;
  /** minutes of deliberate exercise */
  workout?: number;
  note: string;
}

export interface Appointment {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date?: string;
  note: string;
  done: boolean;
  createdAt: number;
}

export interface AppState {
  days: Record<string, DayEntry>;
  people: Person[];
  approaches: Approach[];
  weights: WeightEntry[];
  /** Baseline weigh-in, so deleting a row never rewrites the Change column. */
  baselineKg?: number;

  /**
   * `YYYY-MM-DD` key. The anchor every week index (`currentWeekIndex`,
   * `weekDates`) counts from — Monday of the week containing this date is
   * week 0's first day. Seeded from data.ts's `START` once, then owned by
   * the saved state so "Restart plan" can move it without a redeploy.
   */
  startDate: string;

  /** Editable plan content — seeded from data.ts once, then user/AI-editable. */
  plans: Plan[];
  schedule: WeekSchedule;
  weekGoals: WeekGoals;
  checks: Check[];
  /** Drives the one-time data.ts -> state seed migration. */
  seedVersion: number;

  tasks: Task[];
  habits: Habit[];
  /** Parked timetable rows and checks, restored from the Later list. */
  later: LaterItem[];

  goals: Goal[];
  transactions: Transaction[];
  /** Monthly budget per expense category, in rupees. */
  budgets: Record<string, number>;
  familyMembers: FamilyMember[];
  familyItems: FamilyItem[];
  healthLogs: HealthLog[];
  appointments: Appointment[];
  skips: SkipRecord[];
  milestoneChecks: MilestoneCheckIn[];
  /** Capped at the most recent 12 (rotate-on-write, like BACKUP_DEPTH). */
  reviews: SundayReview[];

  /** Bumped on every successful save; used to detect concurrent writers. */
  rev: number;
  /** ms epoch of the last successful save. */
  updatedAt: number;
}

export const EMPTY_STATE: AppState = {
  days: {},
  people: [],
  approaches: [],
  weights: [],
  startDate: '2026-09-15',
  plans: [],
  schedule: {},
  weekGoals: {},
  checks: [],
  seedVersion: 0,
  tasks: [],
  habits: [],
  later: [],
  goals: [],
  transactions: [],
  budgets: {},
  familyMembers: [],
  familyItems: [],
  healthLogs: [],
  appointments: [],
  skips: [],
  milestoneChecks: [],
  reviews: [],
  rev: 0,
  updatedAt: 0,
};

/** Stable unique id, with a fallback for non-secure contexts. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
