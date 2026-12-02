import { normalizeRow, parseCadence, parseMilestones } from './diffs';
import { AppState, Check, MilestoneStatus, newId, Plan, ProposedDiff } from './types';

/**
 * Applies one AI-chat proposed diff to a draft state. Mirrors the Android
 * launcher's ChatOps/ChatDiffOps/ReviewOps so both clients accept a proposal
 * the same way. Returns null on success, or a short reason it was refused.
 */
const STALE = 'This change no longer applies. Ask again.';
const SLUG = /^[a-z0-9-]{2,32}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PLAN_FIELDS = new Set(['aim', 'when', 'where', 'how', 'quota', 'warn', 'milestones']);
const ARRAY_FIELDS = new Set(['when', 'where', 'how', 'quota']);
const OUTCOMES = new Set(['bailed', 'short', 'good', 'ig', 'closed']);

function cleanDays(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const d = [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
  return d.length ? d : undefined;
}

function dateWithin(date: string | undefined, todayKey: string): string | { error: string } {
  if (!date || !DATE.test(date)) return { error: 'This change has no valid date.' };
  if (date > todayKey) return { error: 'That date is in the future.' };
  const min = new Date(todayKey + 'T00:00:00');
  min.setDate(min.getDate() - 14);
  if (new Date(date + 'T00:00:00') < min) return { error: 'That date is more than 14 days ago.' };
  return date;
}

function setCheck(draft: AppState, date: string, key: string, done: boolean) {
  const d = draft.days[date] ?? { c: {}, n: {} };
  d.c = { ...d.c, [key]: done };
  draft.days[date] = d;
}

export function applyChatDiff(draft: AppState, d: ProposedDiff, todayKey: string): string | null {
  switch (d.kind) {
    case 'scheduleRow': {
      const dow = d.dayOfWeek;
      if (dow === undefined || dow < 0 || dow > 6) return 'This change names no valid day.';
      if (d.index === undefined) return 'This change names no position.';
      const day = draft.schedule[dow];
      if (!day) return STALE;
      const rows = [...day[1]];
      if (d.op === 'update' || d.op === 'remove') {
        const cur = rows[d.index];
        const before = d.before;
        if (!cur || !Array.isArray(before)) return STALE;
        for (let i = 0; i < 3; i++) if (String(cur[i] ?? '') !== String(before[i] ?? '')) return STALE;
      }
      if (d.op === 'remove') rows.splice(d.index, 1);
      else if (d.op === 'update' || d.op === 'add') {
        const src = d.row ?? d.after;
        if (!Array.isArray(src)) return 'The suggested row is not valid.';
        const [t, title, note, k, planId, week] = normalizeRow(src);
        if (!t || !title) return 'The suggested row is not valid.';
        const row: AppState['schedule'][number][1][number] = [t, title, note, k, planId ?? undefined, week ?? undefined];
        if (d.op === 'update') rows[d.index] = row;
        else rows.splice(Math.max(0, Math.min(d.index, rows.length)), 0, row);
      } else return 'Unknown schedule change.';
      draft.schedule[dow] = [day[0], rows];
      return null;
    }

    case 'plan': {
      const plan = draft.plans.find((p) => p.id === d.planId);
      if (!plan) return 'That plan no longer exists.';
      if (!d.field || !PLAN_FIELDS.has(d.field)) return STALE;
      let v: unknown = d.after;
      if (d.field === 'milestones') {
        const ms = parseMilestones(v);
        if (!ms) return 'The suggested milestones are not valid.';
        v = ms;
      } else if (ARRAY_FIELDS.has(d.field) && typeof v === 'string') {
        v = v.split(/\s*·\s*|\r?\n/).map((s) => s.trim()).filter(Boolean);
      }
      (plan as unknown as Record<string, unknown>)[d.field] = v;
      return null;
    }

    case 'schedule': {
      const entry = d.dayOfWeek !== undefined ? draft.schedule[d.dayOfWeek] : undefined;
      if (!entry || typeof d.after !== 'string') return STALE;
      entry[0] = d.after;
      return null;
    }

    case 'weekGoals': {
      const n = Number(d.after);
      if (!d.key || !Number.isFinite(n)) return STALE;
      draft.weekGoals[d.key] = n;
      return null;
    }

    case 'task': {
      if (d.op === 'add' && d.title) {
        draft.tasks.push({
          id: newId(), title: d.title, detail: d.detail ?? '', planId: d.planId,
          triggerWeek: d.triggerWeek ?? 0, status: 'pending', createdAt: Date.now(),
        });
        return null;
      }
      const t = draft.tasks.find((x) => x.id === d.existingId);
      if (!t) return 'That task no longer exists.';
      if (d.op === 'drop') {
        t.status = 'dropped';
        t.droppedAt = todayKey;
        t.droppedReason = 'Dropped via chat: ' + d.reason;
        return null;
      }
      if (d.op === 'retime' && d.triggerWeek !== undefined) {
        t.triggerWeek = d.triggerWeek;
        return null;
      }
      return STALE;
    }

    case 'habit': {
      if (d.op === 'add' && d.title) {
        draft.habits.push({
          id: newId(), title: d.title, planId: d.planId,
          cadence: parseCadence(d.cadence) ?? { kind: 'everyNWeeks', n: 1 },
          createdAt: Date.now(),
        });
        return null;
      }
      if (d.op === 'drop' && d.existingId) {
        draft.habits = draft.habits.filter((h) => h.id !== d.existingId);
        return null;
      }
      if (d.op === 'retime') {
        const h = draft.habits.find((x) => x.id === d.existingId);
        if (!h) return 'That habit no longer exists.';
        const c = parseCadence(d.cadence ?? d.after);
        if (!c) return 'The suggested schedule for this habit is not valid.';
        h.cadence = c;
        return null;
      }
      return STALE;
    }

    case 'newPlan': {
      const p = (d.plan ?? d.after) as Partial<Plan> | undefined;
      if (!p || typeof p !== 'object') return 'This plan is malformed.';
      const id = String(p.id ?? '').trim();
      if (!SLUG.test(id)) return `The plan id "${id}" is not valid.`;
      if (draft.plans.some((x) => x.id === id)) return `A plan with the id "${id}" already exists.`;
      const name = String(p.name ?? '').trim();
      const aim = String(p.aim ?? '').trim();
      if (!name || !aim) return 'The plan needs a name and an aim.';
      const plan: Plan = { id, name, aim };
      for (const k of ['when', 'where', 'how', 'quota'] as const) {
        const l = p[k];
        if (l != null) {
          if (!Array.isArray(l)) return `The plan's "${k}" is not a list.`;
          plan[k] = l.map((s) => String(s).trim()).filter(Boolean);
        }
      }
      if (typeof p.warn === 'string' && p.warn.trim()) plan.warn = p.warn.trim();
      if (p.milestones != null) {
        const ms = parseMilestones(p.milestones);
        if (!ms) return "The plan's milestones are not valid.";
        plan.milestones = ms;
      }
      draft.plans.push(plan);
      return null;
    }

    case 'check': {
      const key = (d.key ?? '').trim();
      const idx = draft.checks.findIndex((c) => c[0] === key);
      const afterDays = Array.isArray(d.after) ? cleanDays(d.after[3]) : undefined;
      const days = d.days !== undefined ? cleanDays(d.days) : afterDays;
      const tuple = (label: string, sub: string, ds?: number[]): Check => (ds ? [key, label, sub, ds] : [key, label, sub]);
      if (d.op === 'add') {
        if (!SLUG.test(key)) return `The checklist key "${key}" is not valid.`;
        if (idx >= 0) return `A checklist item "${key}" already exists.`;
        const label = (d.label ?? '').trim();
        if (!label) return 'The checklist item needs a label.';
        draft.checks.push(tuple(label, (d.sub ?? '').trim(), days));
        return null;
      }
      if (idx < 0) return `There is no checklist item "${key}".`;
      if (d.op === 'update') {
        const cur = draft.checks[idx];
        const keepDays = d.days !== undefined || Array.isArray(d.after) ? days : cur[3];
        draft.checks[idx] = tuple((d.label ?? '').trim() || cur[1], d.sub?.trim() ?? cur[2], keepDays);
        return null;
      }
      if (d.op === 'remove') {
        draft.checks.splice(idx, 1);
        return null;
      }
      return 'Unknown checklist change.';
    }

    case 'log': {
      const date = dateWithin(d.date, todayKey);
      if (typeof date !== 'string') return date.error;
      if (d.target === 'check') {
        const key = (d.key ?? '').trim();
        if (typeof d.done !== 'boolean') return 'This change has no done/not done value.';
        const inChecks = draft.checks.some((c) => c[0] === key);
        const inBlocks = Object.values(draft.schedule).some((day) => day[1].some((r) => r[4] === key && !!r[3]));
        if (!key || !(inChecks || inBlocks)) return `There is no checklist item "${key}".`;
        setCheck(draft, date, key, d.done);
        return null;
      }
      if (d.target === 'weight') {
        const kg = Number(d.kg);
        if (!Number.isFinite(kg) || kg < 30 || kg > 250) return 'That weight is out of range (30 to 250 kg).';
        const existing = draft.weights.find((w) => w.date === date);
        if (existing) existing.kg = kg;
        else draft.weights.push({ id: newId(), date, kg });
        if (draft.baselineKg == null) draft.baselineKg = kg;
        return null;
      }
      if (d.target === 'approach') {
        const a = d.approach;
        if (!a || !OUTCOMES.has(a.out)) return 'The approach outcome is not valid.';
        if (!a.where?.trim() && !a.opener?.trim()) return 'The approach needs a place or an opener.';
        draft.approaches.push({ id: newId(), date, where: a.where ?? '', opener: a.opener ?? '', out: a.out, lesson: a.lesson ?? '' });
        return null;
      }
      return "This kind of log entry isn't supported.";
    }

    case 'milestoneCheck': {
      const after = (d.after ?? {}) as { planId?: string; week?: number; status?: string; note?: string };
      const planId = d.planId ?? after.planId ?? '';
      const plan = draft.plans.find((p) => p.id === planId);
      if (!plan) return 'That plan no longer exists.';
      const week = d.week ?? after.week;
      if (week === undefined || !Number.isInteger(week)) return 'This change has no valid week.';
      const status = d.status ?? after.status;
      if (status !== 'hit' && status !== 'partial' && status !== 'missed') return 'The status must be hit, partial or missed.';
      const ms = (plan.milestones ?? []).find((m) => m[0] === week);
      if (!ms) return `That plan has no milestone at week ${week + 1}.`;
      const note = (d.note ?? after.note)?.trim() || undefined;
      const existing = draft.milestoneChecks.find((m) => m.planId === planId && m.week === week);
      const entry = { id: existing?.id ?? newId(), planId, week, description: ms[1], status: status as MilestoneStatus, checkedAt: todayKey, ...(note ? { note } : {}) };
      if (existing) Object.assign(existing, entry);
      else draft.milestoneChecks.push(entry);
      return null;
    }
  }
  return "This kind of change isn't supported.";
}

/** One plain-English line for a proposal card. */
export function describeDiff(d: ProposedDiff, state: AppState): string {
  const plan = (id?: string) => state.plans.find((p) => p.id === id)?.name ?? id ?? '';
  switch (d.kind) {
    case 'task':
      return d.op === 'add' ? `Add task "${d.title}"` : d.op === 'drop' ? `Drop task "${String(d.before ?? '')}"` : `Move task to week ${(d.triggerWeek ?? 0) + 1}`;
    case 'habit':
      return d.op === 'add' ? `Add habit "${d.title}"` : d.op === 'drop' ? `Drop habit "${String(d.before ?? '')}"` : 'Change how often a habit is due';
    case 'plan':
      return `Change ${plan(d.planId)} plan: ${d.field}`;
    case 'newPlan':
      return `Create plan "${d.plan?.name ?? ''}"`;
    case 'schedule':
      return `Rename the day label to "${String(d.after)}"`;
    case 'scheduleRow': {
      const r = d.row ?? (Array.isArray(d.after) ? d.after : undefined);
      const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.dayOfWeek ?? 0];
      if (d.op === 'remove') return `Remove "${Array.isArray(d.before) ? d.before[1] : ''}" from ${day}`;
      return `${d.op === 'add' ? 'Add' : 'Change'} ${day} ${r?.[0] ?? ''} "${r?.[1] ?? ''}"`;
    }
    case 'weekGoals':
      return `Weekly target for ${d.key}: ${String(d.after)}`;
    case 'check':
      return d.op === 'add' ? `Add checklist item "${d.label}"` : d.op === 'remove' ? `Remove checklist item "${d.key}"` : `Change checklist item "${d.key}"`;
    case 'log':
      if (d.target === 'check') return `Mark "${d.key}" ${d.done ? 'done' : 'not done'} on ${d.date}`;
      if (d.target === 'weight') return `Log weight ${d.kg} kg on ${d.date}`;
      return `Log approach on ${d.date}`;
    case 'milestoneCheck':
      return `${plan(d.planId)} week ${(d.week ?? 0) + 1} milestone: ${d.status}`;
  }
  return d.kind;
}
