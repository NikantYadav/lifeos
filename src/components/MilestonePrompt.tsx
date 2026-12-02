'use client';

import { useState } from 'react';
import { currentWeekIndex } from '@/lib/dates';
import { AppState, newId, Plan } from '@/lib/types';

interface DueMilestone {
  plan: Plan;
  week: number;
  description: string;
}

export function dueMilestones(state: AppState, today: Date): DueMilestone[] {
  const curWeek = currentWeekIndex(today, state.startDate);
  const out: DueMilestone[] = [];
  for (const plan of state.plans) {
    for (const [week, description] of plan.milestones ?? []) {
      if (week > curWeek) continue;
      const already = state.milestoneChecks.some((m) => m.planId === plan.id && m.week === week);
      if (!already) out.push({ plan, week, description });
    }
  }
  return out;
}

export default function MilestonePrompt({
  state,
  update,
  todayKey,
  today,
  limit,
}: {
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  todayKey: string;
  today: Date;
  /** Show only this many (oldest first) until expanded. */
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  const due = dueMilestones(state, today).sort((a, b) => a.week - b.week);
  const shown = limit && !all ? due.slice(0, limit) : due;
  if (due.length === 0) return null;

  const record = (m: DueMilestone, status: 'hit' | 'partial' | 'missed') => {
    update((draft) => {
      draft.milestoneChecks.push({
        id: newId(),
        planId: m.plan.id,
        week: m.week,
        description: m.description,
        status,
        checkedAt: todayKey,
      });
    });
  };

  return (
    <div className="prompt-list">
      <h2>Milestone check-in{due.length > 1 ? ` (${due.length})` : ''}</h2>
      {shown.map((m) => (
        <div className="prompt-row" key={`${m.plan.id}-${m.week}`}>
          <div className="prompt-body">
            <div className="prompt-title">{m.plan.name} — week {m.week + 1}</div>
            <div className="prompt-sub">{m.description}</div>
          </div>
          <div className="prompt-actions">
            <button className="primary" onClick={() => record(m, 'hit')}>Hit</button>
            <button onClick={() => record(m, 'partial')}>Partial</button>
            <button className="danger" onClick={() => record(m, 'missed')}>Missed</button>
          </div>
        </div>
      ))}
      {shown.length < due.length && (
        <button className="more-link" onClick={() => setAll(true)}>Show all {due.length}</button>
      )}
    </div>
  );
}
