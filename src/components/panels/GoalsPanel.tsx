'use client';

import { useState } from 'react';
import { daysBetween, fromIso } from '@/lib/dates';
import { areaLabel, GOAL_AREAS, goalProgress } from '@/lib/life';
import { AppState, Goal, GoalArea, newId } from '@/lib/types';

type Update = (fn: (draft: AppState) => void) => void;

function dueText(g: Goal, today: Date): string | null {
  if (!g.targetDate) return null;
  const d = daysBetween(today, fromIso(g.targetDate));
  const date = fromIso(g.targetDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  if (g.status === 'done') return date;
  if (d < 0) return `${date} · ${-d} d overdue`;
  if (d === 0) return `${date} · today`;
  return `${date} · ${d} d left`;
}

function GoalCard({ goal, update, today }: { goal: Goal; update: Update; today: Date }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { done, total, pct } = goalProgress(goal);
  const due = dueText(goal, today);
  const overdue = !!goal.targetDate && goal.status === 'active' && daysBetween(today, fromIso(goal.targetDate)) < 0;

  const mutate = (fn: (g: Goal) => void) =>
    update((draft) => {
      const g = draft.goals.find((x) => x.id === goal.id);
      if (g) fn(g);
    });

  const addStep = () => {
    const t = step.trim();
    if (!t) return;
    mutate((g) => g.steps.push({ id: newId(), title: t, done: false }));
    setStep('');
  };

  return (
    <article className={'goal' + (goal.status !== 'active' ? ' dim' : '')}>
      <button className="goal-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="goal-title">{goal.title}</span>
        <span className="goal-meta">
          <span className="pill">{areaLabel(goal.area)}</span>
          {goal.status !== 'active' && <span className="pill quiet">{goal.status}</span>}
          {due && <span className={'goal-due' + (overdue ? ' late' : '')}>{due}</span>}
        </span>
        <span className="meter" aria-label={`${pct}% complete`}>
          <span style={{ width: pct + '%' }} />
        </span>
        <span className="goal-count">{total ? `${done} of ${total} steps` : 'No steps yet'}</span>
      </button>

      {open && (
        <div className="goal-body">
          {goal.why && <p className="goal-why">{goal.why}</p>}
          <ul className="steps">
            {goal.steps.map((s) => (
              <li key={s.id}>
                <button
                  className={'check' + (s.done ? ' on' : '')}
                  aria-pressed={s.done}
                  onClick={() =>
                    mutate((g) => {
                      const st = g.steps.find((x) => x.id === s.id);
                      if (st) st.done = !st.done;
                    })
                  }
                >
                  <i />
                  <span>{s.title}</span>
                </button>
                <button
                  className="x"
                  aria-label={`Remove step ${s.title}`}
                  onClick={() => mutate((g) => (g.steps = g.steps.filter((x) => x.id !== s.id)))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="inline-add">
            <input
              value={step}
              placeholder="Add a next step"
              aria-label="Add a step"
              onChange={(e) => setStep(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addStep()}
            />
            <button className="btn ghost" onClick={addStep}>Add</button>
          </div>
          <div className="goal-actions">
            {goal.status === 'active' && (
              <>
                <button className="btn ghost" onClick={() => mutate((g) => (g.status = 'done'))}>Mark done</button>
                <button className="btn ghost" onClick={() => mutate((g) => (g.status = 'paused'))}>Pause</button>
              </>
            )}
            {goal.status !== 'active' && (
              <button className="btn ghost" onClick={() => mutate((g) => (g.status = 'active'))}>Reopen</button>
            )}
            {!confirmDelete ? (
              <button className="btn ghost danger" onClick={() => setConfirmDelete(true)}>Delete</button>
            ) : (
              <button
                className="btn danger"
                onClick={() => update((draft) => (draft.goals = draft.goals.filter((x) => x.id !== goal.id)))}
              >
                Really delete
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export default function GoalsPanel({ state, update, today }: { state: AppState; update: Update; today: Date }) {
  const [filter, setFilter] = useState<GoalArea | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState<GoalArea>('personal');
  const [date, setDate] = useState('');
  const [why, setWhy] = useState('');
  const [showDone, setShowDone] = useState(false);

  const add = () => {
    const t = title.trim();
    if (!t) return;
    update((draft) => {
      draft.goals.push({
        id: newId(),
        title: t,
        area,
        ...(why.trim() ? { why: why.trim() } : {}),
        ...(date ? { targetDate: date } : {}),
        status: 'active',
        steps: [],
        createdAt: Date.now(),
      });
    });
    setTitle('');
    setWhy('');
    setDate('');
    setAdding(false);
  };

  const inFilter = (g: Goal) => filter === 'all' || g.area === filter;
  const active = state.goals.filter((g) => g.status === 'active' && inFilter(g));
  const parked = state.goals.filter((g) => g.status !== 'active' && inFilter(g));
  const paused = parked.filter((g) => g.status === 'paused');
  const finished = parked.filter((g) => g.status === 'done');

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="chips" role="group" aria-label="Filter by area">
          {([['all', 'All'], ...GOAL_AREAS] as [GoalArea | 'all', string][]).map(([k, l]) => (
            <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)} aria-pressed={filter === k}>
              {l}
            </button>
          ))}
        </div>
        <button className="btn" onClick={() => setAdding((v) => !v)}>{adding ? 'Cancel' : 'New goal'}</button>
      </div>

      {adding && (
        <div className="card form-card">
          <div className="field-grid">
            <div className="span-2">
              <label className="lbl" htmlFor="gTitle">Goal</label>
              <input id="gTitle" value={title} autoFocus placeholder="What do you want to achieve?" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
            </div>
            <div>
              <label className="lbl" htmlFor="gArea">Area</label>
              <select id="gArea" value={area} onChange={(e) => setArea(e.target.value as GoalArea)}>
                {GOAL_AREAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="lbl" htmlFor="gDate">Target date (optional)</label>
              <input id="gDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="span-2">
              <label className="lbl" htmlFor="gWhy">Why it matters (optional)</label>
              <input id="gWhy" value={why} onChange={(e) => setWhy(e.target.value)} />
            </div>
          </div>
          <div className="form-actions"><button className="btn" onClick={add}>Add goal</button></div>
        </div>
      )}

      {active.length === 0 && !adding ? (
        <div className="empty-state">
          <b>{state.goals.length === 0 ? 'No goals yet' : 'Nothing active here'}</b>
          <span>Keep this list short. A few goals you can see moving beat a long wish list.</span>
        </div>
      ) : (
        <div className="stack">
          {active.map((g) => <GoalCard key={g.id} goal={g} update={update} today={today} />)}
        </div>
      )}

      {paused.length > 0 && (
        <>
          <h2>Paused</h2>
          <div className="stack">{paused.map((g) => <GoalCard key={g.id} goal={g} update={update} today={today} />)}</div>
        </>
      )}

      {finished.length > 0 && (
        <>
          <button className="link-toggle" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            {showDone ? 'Hide' : 'Show'} {finished.length} finished
          </button>
          {showDone && <div className="stack">{finished.map((g) => <GoalCard key={g.id} goal={g} update={update} today={today} />)}</div>}
        </>
      )}
    </section>
  );
}
