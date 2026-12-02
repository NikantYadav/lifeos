'use client';

import { useState } from 'react';
import { fromIso } from '@/lib/dates';
import { healthLogFor, recentAverage } from '@/lib/life';
import { AppState, HealthLog, newId } from '@/lib/types';
import BodyPanel from './BodyPanel';
import { buildActivities, isHealthActivity } from '@/lib/activities';
import { currentWeekIndex, rowsForWeek, weekDates, weekLetter } from '@/lib/dates';

type Update = (fn: (draft: AppState) => void) => void;

const ENERGY = ['Drained', 'Low', 'Okay', 'Good', 'Great'];
const fmt = (key: string) => fromIso(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const num = (n: number | null, digits = 1) => (n === null ? '—' : n.toFixed(digits).replace(/\.0$/, ''));

export default function HealthPanel({
  state,
  update,
  todayKey,
  today,
}: {
  state: AppState;
  update: Update;
  todayKey: string;
  today: Date;
}) {
  const [view, setView] = useState<'daily' | 'body'>('daily');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');

  const log = healthLogFor(state, todayKey);

  // Today's body/training activities from the timetable and checklist: same ticks as on Today.
  const wi = currentWeekIndex(today, state.startDate);
  const rows = rowsForWeek(state.schedule[today.getDay()]?.[1] ?? [], weekLetter(wi));
  const bodyActs = buildActivities(rows, state.checks, state.plans).filter(isHealthActivity);
  const dayC = state.days[todayKey]?.c ?? {};
  const weekKeys = wi >= 0 ? weekDates(wi, state.startDate).filter((k) => k <= todayKey) : [];
  const weekDone = (key: string) => weekKeys.filter((k) => state.days[k]?.c[key]).length;
  const toggle = (key: string) =>
    update((draft) => {
      const d = draft.days[todayKey] ?? { c: {}, n: {} };
      d.c = { ...d.c, [key]: !d.c[key] };
      draft.days[todayKey] = d;
    });

  /** Upsert today's log, then apply `fn`; an empty log (no measure, no note) is removed. */
  const setLog = (fn: (l: HealthLog) => void) =>
    update((draft) => {
      let l = draft.healthLogs.find((x) => x.date === todayKey);
      if (!l) {
        l = { id: newId(), date: todayKey, note: '' };
        draft.healthLogs.push(l);
      }
      fn(l);
      if (l.sleep === undefined && l.energy === undefined && l.workout === undefined && !l.note) {
        draft.healthLogs = draft.healthLogs.filter((x) => x.id !== l!.id);
      }
    });

  const numField = (key: 'sleep' | 'workout', raw: string, max: number) => {
    const v = parseFloat(raw);
    const next = Number.isFinite(v) && v >= 0 && v <= max ? v : undefined;
    if (next === log?.[key]) return;
    setLog((l) => {
      if (next !== undefined) l[key] = next;
      else delete l[key];
    });
  };

  const addAppt = () => {
    const t = title.trim();
    if (!t) return;
    update((draft) => {
      draft.appointments.push({ id: newId(), title: t, ...(date ? { date } : {}), note: '', done: false, createdAt: Date.now() });
    });
    setTitle('');
    setDate('');
  };

  const open = state.appointments.filter((a) => !a.done).sort((a, b) => ((a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1));
  const done = state.appointments.filter((a) => a.done);
  const recent = [...state.healthLogs].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 7);

  return (
    <section className="panel">
      <div className="seg wide" role="tablist" aria-label="Health views">
        <button role="tab" aria-selected={view === 'daily'} className={view === 'daily' ? 'on' : ''} onClick={() => setView('daily')}>Daily</button>
        <button role="tab" aria-selected={view === 'body'} className={view === 'body' ? 'on' : ''} onClick={() => setView('body')}>Weight & training</button>
      </div>

      {view === 'body' ? (
        <BodyPanel state={state} update={update} todayKey={todayKey} today={today} />
      ) : (
        <>
          <div className="stats">
            <div className="stat"><span>Sleep, 7-day avg</span><b>{num(recentAverage(state, today, 'sleep'))}<small> h</small></b></div>
            <div className="stat"><span>Energy, 7-day avg</span><b>{num(recentAverage(state, today, 'energy'))}<small> / 5</small></b></div>
            <div className="stat"><span>Exercise, 7-day avg</span><b>{num(recentAverage(state, today, 'workout'), 0)}<small> min</small></b></div>
          </div>

          {bodyActs.length > 0 && (
            <>
              <div className="section-head">
                <h2>Training and body today</h2>
                <span className="today-count">{bodyActs.filter((a) => dayC[a.key]).length} / {bodyActs.length} done</span>
              </div>
              <div className="chk-compact-list">
                {bodyActs.map((a) => (
                  <div className="chk-compact" key={a.key}>
                    <button className={'chk-compact-btn' + (dayC[a.key] ? ' on' : '')} aria-pressed={!!dayC[a.key]} onClick={() => toggle(a.key)}>
                      <i />
                      <span>{a.label}</span>
                    </button>
                    <span className="chk-compact-why" title="Days done this week">{weekDone(a.key)}× this week</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <h2>Today</h2>
          <div className="card form-card">
            <div className="field-grid">
              <div>
                <label className="lbl" htmlFor="hSleep">Sleep (hours)</label>
                <input id="hSleep" type="number" step="0.25" min="0" max="24" inputMode="decimal" key={'s' + (log?.sleep ?? '')} defaultValue={log?.sleep ?? ''} onBlur={(e) => numField('sleep', e.target.value, 24)} />
              </div>
              <div>
                <label className="lbl" htmlFor="hWork">Exercise (minutes)</label>
                <input id="hWork" type="number" step="5" min="0" max="1440" inputMode="numeric" key={'w' + (log?.workout ?? '')} defaultValue={log?.workout ?? ''} onBlur={(e) => numField('workout', e.target.value, 1440)} />
              </div>
            </div>
            <span className="lbl" style={{ marginTop: 12 }}>Energy</span>
            <div className="seg wide" role="group" aria-label="Energy today">
              {ENERGY.map((label, i) => (
                <button
                  key={label}
                  className={log?.energy === i + 1 ? 'on' : ''}
                  aria-pressed={log?.energy === i + 1}
                  onClick={() => setLog((l) => { if (l.energy === i + 1) delete l.energy; else l.energy = i + 1; })}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="lbl" htmlFor="hNote" style={{ marginTop: 12 }}>Note</label>
            <textarea id="hNote" key={'n' + (log?.note ?? '')} defaultValue={log?.note ?? ''} placeholder="Anything about how you feel" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (log?.note ?? '')) setLog((l) => (l.note = v)); }} />
          </div>

          {recent.length > 0 && (
            <>
              <h2>Recent days</h2>
              <div className="card list">
                {recent.map((h) => (
                  <div className="tx-row" key={h.id}>
                    <span className="tx-date wide">{fmt(h.date)}</span>
                    <span className="tx-main">
                      <b>
                        {[
                          h.sleep !== undefined && `${num(h.sleep)} h sleep`,
                          h.energy !== undefined && ENERGY[h.energy - 1].toLowerCase(),
                          h.workout !== undefined && `${h.workout} min exercise`,
                        ].filter(Boolean).join(' · ') || 'Note only'}
                      </b>
                      {h.note && <small>{h.note}</small>}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          <h2>Appointments and check-ups</h2>
          <div className="card list">
            {open.length === 0 && <div className="empty">Nothing booked or pending.</div>}
            {open.map((a) => (
              <div className="item-row" key={a.id}>
                <button className="check" aria-pressed={false} onClick={() => update((d) => { const x = d.appointments.find((y) => y.id === a.id); if (x) x.done = true; })}>
                  <i />
                  <span>{a.title}{a.date && <small>{fmt(a.date)}</small>}</span>
                </button>
                <button className="x" aria-label={`Remove ${a.title}`} onClick={() => update((d) => (d.appointments = d.appointments.filter((y) => y.id !== a.id)))}>×</button>
              </div>
            ))}
          </div>
          <div className="inline-add spaced">
            <input value={title} placeholder="Dentist, blood test, vaccination…" aria-label="Appointment" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addAppt()} />
            <input type="date" value={date} aria-label="Date" onChange={(e) => setDate(e.target.value)} />
            <button className="btn" onClick={addAppt}>Add</button>
          </div>
          {done.length > 0 && (
            <details className="history-disclosure">
              <summary>{done.length} done</summary>
              <div className="card list">
                {done.map((a) => (
                  <div className="item-row" key={a.id}>
                    <button className="check on" aria-pressed onClick={() => update((d) => { const x = d.appointments.find((y) => y.id === a.id); if (x) x.done = false; })}>
                      <i /><span>{a.title}{a.date && <small>{fmt(a.date)}</small>}</span>
                    </button>
                    <button className="x" aria-label={`Remove ${a.title}`} onClick={() => update((d) => (d.appointments = d.appointments.filter((y) => y.id !== a.id)))}>×</button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}
