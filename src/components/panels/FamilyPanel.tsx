'use client';

import { useState } from 'react';
import { daysBetween, fromIso } from '@/lib/dates';
import { contactOverdue, daysSinceContact, daysToBirthday, dueLabel } from '@/lib/life';
import { AppState, FamilyItem, FamilyMember, newId } from '@/lib/types';
import ReminderRow from '../ReminderRow';

type Update = (fn: (draft: AppState) => void) => void;

const fmt = (key: string) => fromIso(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function birthdayText(m: FamilyMember, today: Date): string | null {
  const d = daysToBirthday(m, today);
  if (d === null || !m.birthday) return null;
  const [mm, dd] = m.birthday.split('-').map(Number);
  const label = new Date(2000, mm - 1, dd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return d === 0 ? `Birthday today (${label})` : d <= 30 ? `Birthday in ${d} d (${label})` : `Birthday ${label}`;
}

function MemberRow({ m, reminders, update, today, todayKey }: { m: FamilyMember; reminders: FamilyItem[]; update: Update; today: Date; todayKey: string }) {
  const [open, setOpen] = useState(false);
  const [reminder, setReminder] = useState('');
  const [reminderDue, setReminderDue] = useState(todayKey);
  const next = reminders.find((i) => i.due);
  const since = daysSinceContact(m, today);
  const overdue = contactOverdue(m, today);
  const bday = birthdayText(m, today);
  const bdaySoon = (daysToBirthday(m, today) ?? 99) <= 7;

  const mutate = (fn: (x: FamilyMember) => void) =>
    update((draft) => {
      const x = draft.familyMembers.find((y) => y.id === m.id);
      if (x) fn(x);
    });

  const addReminder = () => {
    const title = reminder.trim();
    if (!title || !reminderDue) return;
    update((draft) => {
      draft.familyItems.push({ id: newId(), title, memberId: m.id, due: reminderDue, done: false, createdAt: Date.now() });
    });
    setReminder('');
    setReminderDue(todayKey);
  };

  return (
    <div className="member">
      <div className="member-head">
        <button className="member-main" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <b>{m.name}</b>
          <small>
            {[m.relation, since === null ? 'no contact logged' : since === 0 ? 'spoke today' : `${since} d since contact`]
              .filter(Boolean).join(' · ')}
          </small>
          {bday && <small className={bdaySoon ? 'hot' : ''}>{bday}</small>}
          {next && (
            <small className={next.due! < todayKey ? 'late' : next.due === todayKey ? 'hot' : ''}>
              {next.title} · {dueLabel(next.due!, today)}
              {reminders.length > 1 ? ` · +${reminders.length - 1} more` : ''}
            </small>
          )}
        </button>
        <div className="member-actions">
          <button className="btn ghost" onClick={() => setOpen(true)}>Remind</button>
          <button className={'btn ghost' + (overdue ? ' alert' : '')} onClick={() => mutate((x) => (x.lastContact = todayKey))}>
            Spoke today
          </button>
        </div>
      </div>
      {open && (
        <div className="member-body">
          <span className="lbl">Reminders</span>
          {reminders.length > 0 && (
            <div className="card list">
              {reminders.map((i) => <ReminderRow key={i.id} item={i} today={today} update={update} removable />)}
            </div>
          )}
          <div className="inline-add spaced">
            <input value={reminder} placeholder={`Remind ${m.name} to…`} aria-label={`Reminder for ${m.name}`} onChange={(e) => setReminder(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addReminder()} />
            <input type="date" value={reminderDue} onChange={(e) => setReminderDue(e.target.value)} aria-label="Reminder date" />
            <button className="btn" onClick={addReminder}>Add reminder</button>
          </div>
          <div className="field-grid">
            <div>
              <label className="lbl" htmlFor={`rel-${m.id}`}>Relation</label>
              <input id={`rel-${m.id}`} defaultValue={m.relation} onBlur={(e) => { const v = e.target.value.trim(); if (v !== m.relation) mutate((x) => (x.relation = v)); }} />
            </div>
            <div>
              <label className="lbl" htmlFor={`bd-${m.id}`}>Birthday (MM-DD)</label>
              <input
                id={`bd-${m.id}`}
                defaultValue={m.birthday ?? ''}
                placeholder="03-27"
                maxLength={5}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  const next = /^\d{2}-\d{2}$/.test(v) ? v : undefined;
                  if (next === m.birthday) return;
                  mutate((x) => {
                    if (next) x.birthday = next;
                    else delete x.birthday;
                  });
                }}
              />
            </div>
            <div>
              <label className="lbl" htmlFor={`ev-${m.id}`}>Nudge me after (days)</label>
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
            <button
              className="btn ghost danger"
              onClick={() =>
                update((draft) => {
                  draft.familyMembers = draft.familyMembers.filter((x) => x.id !== m.id);
                  for (const i of draft.familyItems) if (i.memberId === m.id) delete i.memberId;
                })
              }
            >
              Remove {m.name}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FamilyPanel({ state, update, todayKey, today }: { state: AppState; update: Update; todayKey: string; today: Date }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [item, setItem] = useState('');
  const [itemWho, setItemWho] = useState('');
  const [itemDue, setItemDue] = useState('');

  const addMember = () => {
    const n = name.trim();
    if (!n) return;
    update((draft) => {
      draft.familyMembers.push({ id: newId(), name: n, relation: relation.trim(), notes: '' });
    });
    setName('');
    setRelation('');
  };

  const addItem = () => {
    const t = item.trim();
    if (!t) return;
    update((draft) => {
      draft.familyItems.push({
        id: newId(),
        title: t,
        ...(itemWho ? { memberId: itemWho } : {}),
        ...(itemDue ? { due: itemDue } : {}),
        done: false,
        createdAt: Date.now(),
      });
    });
    setItem('');
    setItemDue('');
  };

  const members = [...state.familyMembers].sort((a, b) => {
    const ba = daysToBirthday(a, today) ?? 999;
    const bb = daysToBirthday(b, today) ?? 999;
    return Number(contactOverdue(b, today)) - Number(contactOverdue(a, today)) || ba - bb || a.name.localeCompare(b.name);
  });
  const open = state.familyItems.filter((i) => !i.done).sort((a, b) => (a.due ?? '9999') < (b.due ?? '9999') ? -1 : 1);
  const done = state.familyItems.filter((i) => i.done);
  const nameOf = (id?: string) => state.familyMembers.find((m) => m.id === id)?.name;

  return (
    <section className="panel">
      <div className="section-head"><h2>People</h2></div>
      {members.length === 0 ? (
        <div className="empty-state"><b>Nobody added yet</b><span>Add the family and friends you want to stay close to. Birthdays and gentle contact nudges show on Today.</span></div>
      ) : (
        <div className="card list">
          {members.map((m) => <MemberRow key={m.id} m={m} reminders={open.filter((i) => i.memberId === m.id)} update={update} today={today} todayKey={todayKey} />)}
        </div>
      )}
      <div className="inline-add spaced">
        <input value={name} placeholder="Name" aria-label="Name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMember()} />
        <input value={relation} placeholder="Relation (mother, friend…)" aria-label="Relation" onChange={(e) => setRelation(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMember()} />
        <button className="btn" onClick={addMember}>Add</button>
      </div>

      <h2>To do</h2>
      <div className="card list">
        {open.length === 0 && <div className="empty">Nothing pending.</div>}
        {open.map((i) => {
          const late = !!i.due && daysBetween(today, fromIso(i.due)) < 0;
          return (
            <div className="item-row" key={i.id}>
              <button
                className="check"
                aria-pressed={false}
                onClick={() => update((d) => { const x = d.familyItems.find((y) => y.id === i.id); if (x) x.done = true; })}
              >
                <i />
                <span>
                  {i.title}
                  <small className={late ? 'late' : ''}>{[nameOf(i.memberId), i.due && fmt(i.due)].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
              <button className="x" aria-label={`Remove ${i.title}`} onClick={() => update((d) => (d.familyItems = d.familyItems.filter((y) => y.id !== i.id)))}>×</button>
            </div>
          );
        })}
      </div>
      <div className="inline-add spaced">
        <input value={item} placeholder="Something to do or remember" aria-label="To-do" onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addItem()} />
        <select value={itemWho} onChange={(e) => setItemWho(e.target.value)} aria-label="For whom">
          <option value="">Anyone</option>
          {state.familyMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <input type="date" value={itemDue} onChange={(e) => setItemDue(e.target.value)} aria-label="Due date" />
        <button className="btn" onClick={addItem}>Add</button>
      </div>

      {done.length > 0 && (
        <details className="history-disclosure">
          <summary>{done.length} done</summary>
          <div className="card list">
            {done.map((i) => (
              <div className="item-row" key={i.id}>
                <button className="check on" aria-pressed onClick={() => update((d) => { const x = d.familyItems.find((y) => y.id === i.id); if (x) x.done = false; })}>
                  <i /><span>{i.title}</span>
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
