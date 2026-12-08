'use client';

import { useEffect, useState } from 'react';
import { fromIso } from '@/lib/dates';
import { contactOverdue, daysSinceContact, daysToBirthday, dueLabel, upcomingReminders } from '@/lib/life';
import { AppState, FamilyItem, FamilyMember, newId } from '@/lib/types';
import ReminderComposer from '../ReminderComposer';
import ReminderRow from '../ReminderRow';

type Update = (fn: (draft: AppState) => void) => void;
type View = 'reminders' | 'details';
/** What the side panel (bottom sheet on a phone) is showing: a member id, or one of these. */
const GENERAL = 'general';
const NEW = 'new';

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

interface Standing {
  /** Lower is more urgent; drives tile order. */
  rank: number;
  tone: 'bad' | 'warn' | 'calm' | 'ok';
  text: string;
}

/** The single most pressing thing about a person. */
function standingOf(m: FamilyMember, reminders: FamilyItem[], today: Date, todayKey: string): Standing {
  const next = reminders.find((i) => i.due);
  const bday = daysToBirthday(m, today);
  if (next && next.due! < todayKey) return { rank: 0, tone: 'bad', text: `${next.title} · ${dueLabel(next.due!, today)}` };
  if (next && next.due === todayKey) return { rank: 1, tone: 'warn', text: `${next.title} · Today` };
  if (bday !== null && bday <= BIRTHDAY_SOON_DAYS) return { rank: 2, tone: 'warn', text: `Birthday ${inDays(bday)}` };
  if (contactOverdue(m, today)) return { rank: 3, tone: 'warn', text: 'Time to catch up' };
  if (next) return { rank: 4, tone: 'calm', text: `${next.title} · ${fmt(next.due!)}` };
  if (reminders.length) return { rank: 4, tone: 'calm', text: reminders[0].title };
  return { rank: 5, tone: 'ok', text: 'All good' };
}

function PaneHead({ title, sub, avatar, onClose }: { title: string; sub?: string; avatar?: string; onClose: () => void }) {
  return (
    <div className="fam-pane-head">
      {avatar && <span className="avatar" aria-hidden="true">{avatar}</span>}
      <span className="fam-pane-title">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      <button className="x" aria-label="Close" onClick={onClose}>×</button>
    </div>
  );
}

/** Must be keyed by member id: the fields and composer hold their own state. */
function MemberDetail({ m, reminders, update, today, todayKey, onClose }: { m: FamilyMember; reminders: FamilyItem[]; update: Update; today: Date; todayKey: string; onClose: () => void }) {
  const [view, setView] = useState<View>('reminders');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const since = daysSinceContact(m, today);
  const spokeToday = m.lastContact === todayKey;

  const mutate = (fn: (x: FamilyMember) => void) =>
    update((draft) => {
      const x = draft.familyMembers.find((y) => y.id === m.id);
      if (x) fn(x);
    });

  const contact = since === null ? 'No contact logged' : since === 0 ? 'Spoke today' : since === 1 ? 'Spoke yesterday' : `Spoke ${since} days ago`;

  return (
    <>
      <PaneHead title={m.name} sub={[m.relation, contact, m.birthday && `Birthday ${birthdayLabel(m.birthday)}`].filter(Boolean).join(' · ')} avatar={initials(m.name)} onClose={onClose} />
      <div className="fam-pane-tools">
        <div className="seg" role="group" aria-label="Show">
          <button className={view === 'reminders' ? 'on' : ''} aria-pressed={view === 'reminders'} onClick={() => setView('reminders')}>Reminders</button>
          <button className={view === 'details' ? 'on' : ''} aria-pressed={view === 'details'} onClick={() => setView('details')}>Edit</button>
        </div>
        <button className="btn ghost" disabled={spokeToday} onClick={() => mutate((x) => (x.lastContact = todayKey))}>{spokeToday ? '✓ Spoke today' : 'Spoke today'}</button>
      </div>

      <div className="fam-pane-body">
        {view === 'reminders' ? (
          <>
            {reminders.length > 0 && (
              <div className="person-list">
                {reminders.map((i) => <ReminderRow key={i.id} item={i} today={today} update={update} removable />)}
              </div>
            )}
            <ReminderComposer
              today={today}
              label={`Reminder for ${m.name}`}
              placeholder="What for? e.g. doctor visit"
              onAdd={(title, due) => addFamilyItem(update, title, due, m.id)}
            />
          </>
        ) : (
          <>
          <div className="fam-fields">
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
            <div>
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
          </>
        )}
      </div>
    </>
  );
}

/** Reminders not tied to anyone, plus everything already ticked off. */
function GeneralDetail({ others, done, nameOf, update, today, onClose }: { others: FamilyItem[]; done: FamilyItem[]; nameOf: (id?: string) => string | undefined; update: Update; today: Date; onClose: () => void }) {
  return (
    <>
      <PaneHead title="General" sub="Reminders not tied to one person" onClose={onClose} />
      <div className="fam-pane-body">
        {others.length > 0 && (
          <div className="person-list">
            {others.map((i) => <ReminderRow key={i.id} item={i} today={today} update={update} removable />)}
          </div>
        )}
        <ReminderComposer today={today} allowNoDate label="Other reminder" placeholder="Something for the family in general" onAdd={(title, due) => addFamilyItem(update, title, due)} />
        {done.length > 0 && (
          <details className="history-disclosure">
            <summary>{done.length} done</summary>
            <div className="person-list">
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
      </div>
    </>
  );
}

function NewPerson({ update, onAdded, onClose }: { update: Update; onAdded: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');

  const add = () => {
    const n = name.trim();
    if (!n) return;
    const id = newId();
    update((draft) => {
      draft.familyMembers.push({ id, name: n, relation: relation.trim(), notes: '' });
    });
    onAdded(id);
  };

  return (
    <>
      <PaneHead title="Add person" onClose={onClose} />
      <div className="fam-pane-body fam-fields" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) add(); }}>
        <input value={name} autoFocus placeholder="Name" aria-label="Name" onChange={(e) => setName(e.target.value)} />
        <input value={relation} placeholder="Relation (grandpa, friend…)" aria-label="Relation" onChange={(e) => setRelation(e.target.value)} />
        <button className="btn" disabled={!name.trim()} onClick={add}>Add person</button>
      </div>
    </>
  );
}

/** One screen: everyone as a tile, most urgent first; details open beside the grid instead of pushing it down. */
export default function FamilyPanel({ state, update, todayKey, today }: { state: AppState; update: Update; todayKey: string; today: Date }) {
  const [selected, setSelected] = useState<string | null>(null);

  // Blur first, so a field being edited saves before its panel goes away.
  const select = (next: string | null) => {
    (document.activeElement as HTMLElement | null)?.blur();
    setSelected(next);
  };

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      (document.activeElement as HTMLElement | null)?.blur();
      setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const open = state.familyItems.filter((i) => !i.done).sort(byDue);
  const done = state.familyItems.filter((i) => i.done);
  const nameOf = (id?: string) => state.familyMembers.find((m) => m.id === id)?.name;
  const others = open.filter((i) => !nameOf(i.memberId));

  const people = state.familyMembers
    .map((m) => {
      const reminders = open.filter((i) => i.memberId === m.id);
      return { m, reminders, standing: standingOf(m, reminders, today, todayKey) };
    })
    .sort((a, b) => a.standing.rank - b.standing.rank || a.m.name.localeCompare(b.m.name));

  const attention = people.filter((p) => p.standing.rank <= 3).length;
  const coming = upcomingReminders(state, today);
  const birthdays = people
    .map(({ m }) => ({ m, d: daysToBirthday(m, today) }))
    .filter((x): x is { m: FamilyMember; d: number } => x.d !== null && x.d <= BIRTHDAY_SOON_DAYS)
    .sort((a, b) => a.d - b.d);
  const othersDue = others.filter((i) => i.due && i.due <= todayKey).length;

  const current = people.find((p) => p.m.id === selected);
  const paneOpen = !!current || selected === GENERAL || selected === NEW;
  const close = () => select(null);

  return (
    <section className="panel family">
      <div className="fam-bar">
        <span className={'fam-summary' + (attention || othersDue ? ' hot' : '')}>
          {people.length === 0
            ? 'Nobody added yet'
            : attention
              ? `${attention} of ${people.length} need${attention === 1 ? 's' : ''} you`
              : othersDue
                ? `${othersDue} general reminder${othersDue === 1 ? '' : 's'} due`
                : `${people.length} ${people.length === 1 ? 'person' : 'people'}, all good`}
        </span>
        <button className={'chip' + (selected === GENERAL ? ' on' : othersDue ? ' due' : '')} onClick={() => select(GENERAL)}>
          General{others.length ? ` (${others.length})` : ''}{othersDue ? ' •' : ''}
        </button>
        <button className={'chip' + (selected === NEW ? ' on' : '')} onClick={() => select(NEW)}>+ Add person</button>
      </div>

      <div className="fam-board">
        <div className="fam-grid-wrap">
          {people.length === 0 ? (
            <div className="empty-state"><b>Nobody added yet</b><span>Add the family and friends you want to stay close to, then set reminders for each of them.</span></div>
          ) : (
            <div className="fam-grid">
              {people.map(({ m, reminders, standing }) => (
                <button key={m.id} className={`tile-person ${standing.tone}` + (selected === m.id ? ' on' : '')} aria-pressed={selected === m.id} onClick={() => select(m.id)}>
                  <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
                  <b>{m.name}</b>
                  <small>{standing.text}</small>
                  {reminders.length > 0 && <span className="tile-count" aria-label={`${reminders.length} open reminders`}>{reminders.length}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {paneOpen && <button className="fam-scrim" aria-label="Close" onClick={close} />}
        <aside className={'card fam-pane' + (paneOpen ? ' open' : '')} aria-label={paneOpen ? 'Details' : 'Coming up'}>
          {current ? (
            <MemberDetail key={current.m.id} m={current.m} reminders={current.reminders} update={update} today={today} todayKey={todayKey} onClose={close} />
          ) : selected === GENERAL ? (
            <GeneralDetail others={others} done={done} nameOf={nameOf} update={update} today={today} onClose={close} />
          ) : selected === NEW ? (
            <NewPerson update={update} onAdded={select} onClose={close} />
          ) : (
            <>
              <div className="fam-pane-head"><span className="fam-pane-title"><b>Coming up</b><small>Next 7 days, and birthdays in 14</small></span></div>
              <div className="fam-pane-body">
                {coming.length === 0 && birthdays.length === 0 ? (
                  <p className="board-empty">Nothing coming up. Pick someone to add a reminder.</p>
                ) : (
                  <div className="person-list">
                    {coming.map((i) => <ReminderRow key={i.id} item={i} who={nameOf(i.memberId)} today={today} update={update} />)}
                    {birthdays.map(({ m, d }) => (
                      <button className="birthday-row" key={m.id} onClick={() => select(m.id)}>
                        <span aria-hidden="true">🎂</span>
                        <span>{m.name}&apos;s birthday {inDays(d)}<small>{birthdayLabel(m.birthday!)}</small></span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
