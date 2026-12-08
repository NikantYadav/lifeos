'use client';

import { useState } from 'react';
import { fromIso } from '@/lib/dates';
import { contactOverdue, daysSinceContact, daysToBirthday, dueLabel, upcomingReminders } from '@/lib/life';
import { AppState, FamilyItem, FamilyMember, newId } from '@/lib/types';
import ReminderComposer from '../ReminderComposer';
import ReminderRow from '../ReminderRow';

type Update = (fn: (draft: AppState) => void) => void;
type View = 'reminders' | 'details' | null;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BIRTHDAY_SOON_DAYS = 14;

const fmt = (key: string) => fromIso(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const byDue = (a: FamilyItem, b: FamilyItem) => (a.due ?? '9999').localeCompare(b.due ?? '9999');

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0]).join('').toUpperCase();

function birthdayLabel(birthday: string): string {
  const [mm, dd] = birthday.split('-').map(Number);
  return `${dd} ${MONTHS[mm - 1] ?? ''}`;
}

const inDays = (d: number) => (d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} d`);

function addFamilyItem(update: Update, title: string, due?: string, memberId?: string) {
  update((draft) => {
    draft.familyItems.push({
      id: newId(),
      title,
      ...(memberId ? { memberId } : {}),
      ...(due ? { due } : {}),
      done: false,
      createdAt: Date.now(),
    });
  });
}

/** Month and day pickers; stores MM-DD once both are chosen. */
function BirthdayPicker({ id, value, onChange }: { id: string; value?: string; onChange: (next?: string) => void }) {
  const [month, setMonth] = useState(value?.slice(0, 2) ?? '');
  const [day, setDay] = useState(value?.slice(3) ?? '');
  const daysIn = month ? new Date(2000, Number(month), 0).getDate() : 31;
  const pad = (n: number) => String(n).padStart(2, '0');

  const set = (m: string, d: string) => {
    // 31 Jan switched to Feb becomes 29 Feb, so what is shown is always what is saved.
    const clamped = d && m ? pad(Math.min(Number(d), new Date(2000, Number(m), 0).getDate())) : d;
    setMonth(m);
    setDay(clamped);
    if (m && clamped) onChange(`${m}-${clamped}`);
    else if (value) onChange(undefined);
  };

  return (
    <div className="birthday-pick">
      <select id={id} value={day} aria-label="Birthday day" onChange={(e) => set(month, e.target.value)}>
        <option value="">Day</option>
        {Array.from({ length: daysIn }, (_, i) => <option key={i} value={pad(i + 1)}>{i + 1}</option>)}
      </select>
      <select value={month} aria-label="Birthday month" onChange={(e) => set(e.target.value, day)}>
        <option value="">Month</option>
        {MONTHS.map((name, i) => <option key={name} value={pad(i + 1)}>{name}</option>)}
      </select>
      {value && <button type="button" className="link-toggle" onClick={() => set('', '')}>Clear</button>}
    </div>
  );
}

function MemberCard({ m, reminders, update, today, todayKey }: { m: FamilyMember; reminders: FamilyItem[]; update: Update; today: Date; todayKey: string }) {
  const [view, setView] = useState<View>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // Only "+ Remind" focuses the input; just looking at someone shouldn't raise the phone keyboard.
  const [typing, setTyping] = useState(false);
  const since = daysSinceContact(m, today);
  const overdue = contactOverdue(m, today);
  const bday = daysToBirthday(m, today);
  const next = reminders.find((i) => i.due);
  const spokeToday = m.lastContact === todayKey;

  const show = (v: View, focus = false) => {
    setView((cur) => (cur === v ? null : v));
    setTyping(focus);
    setConfirmRemove(false);
  };

  const mutate = (fn: (x: FamilyMember) => void) =>
    update((draft) => {
      const x = draft.familyMembers.find((y) => y.id === m.id);
      if (x) fn(x);
    });

  const contact = since === null ? 'No contact logged' : since === 0 ? 'Spoke today' : since === 1 ? 'Spoke yesterday' : `Spoke ${since} days ago`;

  return (
    <article className={'card person' + (view ? ' open' : '')}>
      <button className="person-head" onClick={() => show(view ?? 'reminders')} aria-expanded={view !== null}>
        <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
        <span className="person-id">
          <b>{m.name}</b>
          <small>{[m.relation, contact].filter(Boolean).join(' · ')}</small>
        </span>
      </button>

      {(overdue || bday !== null || next) && (
        <div className="person-tags">
          {next && (
            <span className={'tag' + (next.due! < todayKey ? ' bad' : next.due === todayKey ? ' warn' : '')}>
              {next.title} · {dueLabel(next.due!, today)}
            </span>
          )}
          {reminders.length > (next ? 1 : 0) && <span className="tag">{next ? `+${reminders.length - 1} more` : `${reminders.length} to do`}</span>}
          {overdue && <span className="tag warn">Time to catch up</span>}
          {bday !== null && m.birthday && (
            <span className={'tag' + (bday <= BIRTHDAY_SOON_DAYS ? ' warn' : '')}>
              Birthday {bday <= BIRTHDAY_SOON_DAYS ? inDays(bday) : birthdayLabel(m.birthday)}
            </span>
          )}
        </div>
      )}

      <div className="person-actions">
        <button className={view === 'reminders' ? 'on' : ''} onClick={() => show('reminders', true)} aria-label={`Reminders for ${m.name}`}>+ Remind</button>
        <button disabled={spokeToday} onClick={() => mutate((x) => (x.lastContact = todayKey))}>{spokeToday ? '✓ Spoke today' : 'Spoke today'}</button>
        <button className={view === 'details' ? 'on' : ''} onClick={() => show('details')} aria-label={`Edit ${m.name}`}>Edit</button>
      </div>

      {view === 'reminders' && (
        <div className="person-body">
          {reminders.length > 0 && (
            <div className="person-list">
              {reminders.map((i) => <ReminderRow key={i.id} item={i} today={today} update={update} removable />)}
            </div>
          )}
          <ReminderComposer
            today={today}
            autoFocus={typing}
            label={`Reminder for ${m.name}`}
            placeholder="What for? e.g. doctor visit"
            onAdd={(title, due) => addFamilyItem(update, title, due, m.id)}
          />
        </div>
      )}

      {view === 'details' && (
        <div className="person-body">
          <div className="field-grid">
            <div>
              <label className="lbl" htmlFor={`nm-${m.id}`}>Name</label>
              <input id={`nm-${m.id}`} defaultValue={m.name} onBlur={(e) => { const v = e.target.value.trim(); if (!v) e.target.value = m.name; else if (v !== m.name) mutate((x) => (x.name = v)); }} />
            </div>
            <div>
              <label className="lbl" htmlFor={`rel-${m.id}`}>Relation</label>
              <input id={`rel-${m.id}`} defaultValue={m.relation} onBlur={(e) => { const v = e.target.value.trim(); if (v !== m.relation) mutate((x) => (x.relation = v)); }} />
            </div>
            <div>
              <label className="lbl" htmlFor={`bd-${m.id}`}>Birthday</label>
              <BirthdayPicker
                id={`bd-${m.id}`}
                value={m.birthday}
                onChange={(next) => mutate((x) => { if (next) x.birthday = next; else delete x.birthday; })}
              />
            </div>
            <div>
              <label className="lbl" htmlFor={`ev-${m.id}`}>Nudge me to catch up after (days)</label>
              <input
                id={`ev-${m.id}`}
                type="number"
                min="1"
                defaultValue={m.contactEveryDays ?? ''}
                placeholder="e.g. 7"
                onBlur={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  const next = parsed > 0 ? parsed : undefined;
                  if (next === m.contactEveryDays) return;
                  mutate((x) => {
                    if (next) x.contactEveryDays = next;
                    else delete x.contactEveryDays;
                  });
                }}
              />
            </div>
            <div className="span-2">
              <label className="lbl" htmlFor={`nt-${m.id}`}>Notes</label>
              <textarea id={`nt-${m.id}`} defaultValue={m.notes} onBlur={(e) => { if (e.target.value !== m.notes) mutate((x) => (x.notes = e.target.value)); }} />
            </div>
          </div>
          <div className="goal-actions">
            {confirmRemove ? (
              <>
                <button
                  className="btn danger"
                  onClick={() =>
                    update((draft) => {
                      draft.familyMembers = draft.familyMembers.filter((x) => x.id !== m.id);
                      for (const i of draft.familyItems) if (i.memberId === m.id) delete i.memberId;
                    })
                  }
                >
                  Yes, remove {m.name}
                </button>
                <button className="btn ghost" onClick={() => setConfirmRemove(false)}>Cancel</button>
              </>
            ) : (
              <button className="btn ghost danger" onClick={() => setConfirmRemove(true)}>Remove {m.name}</button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export default function FamilyPanel({ state, update, todayKey, today }: { state: AppState; update: Update; todayKey: string; today: Date }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');

  const addMember = () => {
    const n = name.trim();
    if (!n) return;
    update((draft) => {
      draft.familyMembers.push({ id: newId(), name: n, relation: relation.trim(), notes: '' });
    });
    setName('');
    setRelation('');
    setAdding(false);
  };

  const members = [...state.familyMembers].sort((a, b) => {
    const ba = daysToBirthday(a, today) ?? 999;
    const bb = daysToBirthday(b, today) ?? 999;
    return Number(contactOverdue(b, today)) - Number(contactOverdue(a, today)) || ba - bb || a.name.localeCompare(b.name);
  });
  const open = state.familyItems.filter((i) => !i.done).sort(byDue);
  const done = state.familyItems.filter((i) => i.done);
  const nameOf = (id?: string) => state.familyMembers.find((m) => m.id === id)?.name;
  // Anything tied to a person lives on their card; this list is only the rest.
  const others = open.filter((i) => !nameOf(i.memberId));

  const dueNow = upcomingReminders(state, today).filter((i) => i.due! <= todayKey);
  const birthdays = members
    .map((m) => ({ m, d: daysToBirthday(m, today) }))
    .filter((x): x is { m: FamilyMember; d: number } => x.d !== null && x.d <= BIRTHDAY_SOON_DAYS)
    .sort((a, b) => a.d - b.d);

  const showForm = adding || members.length === 0;

  return (
    <section className="panel family">
      {(dueNow.length > 0 || birthdays.length > 0) && (
        <>
          <h2>Needs attention</h2>
          <div className="card list">
            {dueNow.map((i) => <ReminderRow key={i.id} item={i} who={nameOf(i.memberId)} today={today} update={update} />)}
            {birthdays.map(({ m, d }) => (
              <div className="birthday-row" key={m.id}>
                <span aria-hidden="true">🎂</span>
                <span>{m.name}&apos;s birthday {inDays(d)}<small>{birthdayLabel(m.birthday!)}</small></span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-head">
        <h2>People{members.length > 0 ? ` (${members.length})` : ''}</h2>
        {members.length > 0 && (
          <button className="link-toggle" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>{adding ? 'Cancel' : '+ Add person'}</button>
        )}
      </div>
      {members.length === 0 && (
        <div className="empty-state"><b>Nobody added yet</b><span>Add the family and friends you want to stay close to, then set reminders for each of them.</span></div>
      )}
      {showForm && (
        <div className="card person-new" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) addMember(); }}>
          <input value={name} autoFocus={adding} placeholder="Name" aria-label="Name" onChange={(e) => setName(e.target.value)} />
          <input value={relation} placeholder="Relation (grandpa, friend…)" aria-label="Relation" onChange={(e) => setRelation(e.target.value)} />
          <button className="btn" disabled={!name.trim()} onClick={addMember}>Add person</button>
        </div>
      )}
      <div className="people">
        {members.map((m) => <MemberCard key={m.id} m={m} reminders={open.filter((i) => i.memberId === m.id)} update={update} today={today} todayKey={todayKey} />)}
      </div>

      <h2>Other reminders</h2>
      {others.length > 0 && (
        <div className="card list">
          {others.map((i) => <ReminderRow key={i.id} item={i} today={today} update={update} removable />)}
        </div>
      )}
      <div className="card form-card others-add">
        <ReminderComposer today={today} allowNoDate label="Other reminder" placeholder="Something for the family in general" onAdd={(title, due) => addFamilyItem(update, title, due)} />
      </div>

      {done.length > 0 && (
        <details className="history-disclosure">
          <summary>{done.length} done</summary>
          <div className="card list">
            {done.map((i) => (
              <div className="item-row" key={i.id}>
                <button className="check on" aria-pressed onClick={() => update((d) => { const x = d.familyItems.find((y) => y.id === i.id); if (x) x.done = false; })}>
                  <i />
                  <span>{i.title}<small>{[nameOf(i.memberId), i.due && fmt(i.due)].filter(Boolean).join(' · ')}</small></span>
                </button>
                <button className="x" aria-label={`Remove ${i.title}`} onClick={() => update((d) => (d.familyItems = d.familyItems.filter((y) => y.id !== i.id)))}>×</button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
