'use client';

import { useState } from 'react';
import { needsSummary } from '@/lib/needs';
import { weeksOverdue } from '@/lib/tasks';
import { AppState, newId } from '@/lib/types';
import SundayReview from '../SundayReview';

type Update = (fn: (draft: AppState) => void) => void;

function Col({ id, title, count, note, children }: { id: string; title: string; count: number; note?: string; children: React.ReactNode }) {
  return (
    <div className="bcard needs-col" id={id}>
      <div className="bcard-head">
        <h2>{title}</h2>
        {note && <span className="needs-col-note">{note}</span>}
        <span className={'bcard-badge' + (count ? ' alert' : '')}>{count || '✓'}</span>
      </div>
      <div className="bcard-body">{children}</div>
    </div>
  );
}

/**
 * Everything waiting on you on one screen: a column per kind, one line per
 * item, actions inline. Columns scroll on their own only if a list is huge.
 */
export default function NeedsPanel({
  state,
  update,
  todayKey,
  today,
  curWeek,
}: {
  state: AppState;
  update: Update;
  todayKey: string;
  today: Date;
  curWeek: number;
}) {
  const n = needsSummary(state, today, curWeek);
  const [dropping, setDropping] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  const say = (t: string) => {
    setFlash(t);
    window.setTimeout(() => setFlash((f) => (f === t ? null : f)), 2200);
  };

  const habitDone = (id: string, title: string) => {
    update((draft) => {
      const h = draft.habits.find((x) => x.id === id);
      if (h) h.lastDone = todayKey;
      const d = draft.days[todayKey] ?? { c: {}, n: {} };
      const key = `habit:${id}`;
      d.n = { ...d.n, [key]: (d.n[key] || 0) + 1 };
      draft.days[todayKey] = d;
    });
    say(`Done: ${title}`);
  };

  const taskDone = (id: string, title: string) => {
    update((draft) => {
      const t = draft.tasks.find((x) => x.id === id);
      if (t) {
        t.status = 'done';
        t.doneAt = todayKey;
      }
    });
    say(`Done: ${title}`);
  };

  const taskDrop = (id: string, title: string) => {
    update((draft) => {
      const t = draft.tasks.find((x) => x.id === id);
      if (t) {
        t.status = 'dropped';
        t.droppedAt = todayKey;
        t.droppedReason = reason.trim() || undefined;
      }
    });
    setDropping(null);
    setReason('');
    say(`Dropped: ${title}`);
  };

  const milestone = (planId: string, week: number, description: string, status: 'hit' | 'partial' | 'missed') => {
    update((draft) => {
      draft.milestoneChecks.push({ id: newId(), planId, week, description, status, checkedAt: todayKey });
    });
  };

  // Milestones grouped by plan, oldest first.
  const byPlan = new Map<string, { name: string; items: typeof n.milestones }>();
  for (const m of [...n.milestones].sort((a, b) => a.week - b.week)) {
    const g = byPlan.get(m.plan.id) ?? { name: m.plan.name, items: [] };
    g.items.push(m);
    byPlan.set(m.plan.id, g);
  }

  const tasks = [...n.tasks].sort((a, b) => weeksOverdue(b, curWeek) - weeksOverdue(a, curWeek));

  return (
    <section className="panel needs-board">
      <div className="needs-sub">
        {n.total === 0
          ? 'All clear. Nothing is waiting on you.'
          : `${n.total} waiting${n.overdueTasks ? ` · ${n.overdueTasks} overdue` : ''}`}
        {flash && <span className="needs-flash" role="status">{flash}</span>}
      </div>

      <div className={'needs-grid' + (n.sunday ? ' with-review' : '')}>
        {n.sunday && (
          <Col id="nc-review" title="Sunday review" count={1}>
            <div className="needs-review"><SundayReview state={state} update={update} curWeek={curWeek} /></div>
          </Col>
        )}

        <Col id="nc-habits" title="Habits due" count={n.habits.length}>
          {n.habits.length === 0 && <p className="board-empty">No habits due.</p>}
          {n.habits.map((h) => (
            <div className="nrow" key={h.id}>
              <div className="nrow-main" title={h.title}>
                <span className="nrow-t">{h.title}</span>
                {h.lastDone && <span className="nrow-m">last done {h.lastDone}</span>}
              </div>
              <button className="nbtn go" onClick={() => habitDone(h.id, h.title)}>Done</button>
            </div>
          ))}
        </Col>

        <Col id="nc-tasks" title="Tasks" count={tasks.length} note={n.overdueTasks ? `${n.overdueTasks} overdue` : undefined}>
          {tasks.length === 0 && <p className="board-empty">No tasks waiting.</p>}
          {tasks.map((t) => {
            const late = weeksOverdue(t, curWeek);
            return (
              <div className={'nrow' + (late ? ' late' : '')} key={t.id}>
                <div className="nrow-main" title={t.detail ? `${t.title}\n\n${t.detail}` : t.title}>
                  <span className="nrow-t">{t.title}</span>
                  {dropping === t.id ? (
                    <input
                      autoFocus
                      className="nrow-input"
                      placeholder="Why drop it? (optional) · Enter"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') taskDrop(t.id, t.title);
                        if (e.key === 'Escape') setDropping(null);
                      }}
                    />
                  ) : (
                    <span className="nrow-m">
                      {late ? <b className="pill-late">{late} wk late</b> : <span>due this week</span>}
                      {t.detail && <span className="nrow-d"> · {t.detail}</span>}
                    </span>
                  )}
                </div>
                {dropping === t.id ? (
                  <>
                    <button className="nbtn no" onClick={() => taskDrop(t.id, t.title)}>Drop</button>
                    <button className="nbtn" onClick={() => setDropping(null)}>Cancel</button>
                  </>
                ) : (
                  <>
                    <button className="nbtn go" onClick={() => taskDone(t.id, t.title)}>Done</button>
                    <button className="nbtn" onClick={() => { setDropping(t.id); setReason(''); }}>Drop</button>
                  </>
                )}
              </div>
            );
          })}
        </Col>

        <Col id="nc-miles" title="Milestone check-ins" count={n.milestones.length}>
          {n.milestones.length === 0 && <p className="board-empty">No check-ins due.</p>}
          {[...byPlan.entries()].flatMap(([pid, g]) =>
            g.items.map((m) => (
              <div className="nrow" key={`${pid}-${m.week}`}>
                <div className="nrow-main" title={`${g.name}, week ${m.week + 1}: ${m.description}`}>
                  <span className="nrow-t">{m.description}</span>
                  <span className="nrow-m">{g.name} · week {m.week + 1}</span>
                </div>
                <div className="nseg" role="group" aria-label={`How did ${g.name} week ${m.week + 1} go?`}>
                  <button className="go" onClick={() => milestone(pid, m.week, m.description, 'hit')}>Hit</button>
                  <button onClick={() => milestone(pid, m.week, m.description, 'partial')}>Partly</button>
                  <button className="no" onClick={() => milestone(pid, m.week, m.description, 'missed')}>Missed</button>
                </div>
              </div>
            ))
          )}
        </Col>
      </div>
    </section>
  );
}
