'use client';

import { useState } from 'react';
import { fromIso, iso } from '@/lib/dates';
import { REMINDER_WINDOW_DAYS } from '@/lib/life';

type Mode = 'in' | 'date' | 'none';

const PRESETS: [days: number, label: string][] = [
  [0, 'Today'], [1, 'Tomorrow'], [3, '3 days'], [7, '1 week'], [10, '10 days'], [30, '30 days'],
];

const shift = (from: Date, days: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
const long = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** Title plus "when": a number of days from today, or a date. Either way it saves a plain YYYY-MM-DD. */
export default function ReminderComposer({
  today,
  label,
  placeholder,
  allowNoDate,
  autoFocus,
  onAdd,
}: {
  today: Date;
  label: string;
  placeholder: string;
  allowNoDate?: boolean;
  autoFocus?: boolean;
  onAdd: (title: string, due?: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<Mode>(allowNoDate ? 'none' : 'in');
  const [days, setDays] = useState('1');
  const [date, setDate] = useState('');

  const n = Number(days);
  const daysOk = days.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 3650;
  // Worked out on every render, so a page left open overnight still counts from the real today.
  const due = mode === 'in' ? (daysOk ? iso(shift(today, n)) : '') : mode === 'date' ? date || iso(today) : '';
  const valid = !!title.trim() && (mode === 'none' || !!due);

  const submit = () => {
    if (!valid) return;
    onAdd(title.trim(), due || undefined);
    setTitle('');
    setDate('');
    setDays('1');
    setMode(allowNoDate ? 'none' : 'in');
  };

  const modes: [Mode, string][] = [
    ...(allowNoDate ? [['none', 'No date'] as [Mode, string]] : []),
    ['in', 'In some days'],
    ['date', 'On a date'],
  ];

  let hint = '';
  if (mode !== 'none') {
    if (!due) hint = 'Enter a whole number of days.';
    else {
      const d = fromIso(due);
      const from = shift(d, -REMINDER_WINDOW_DAYS);
      hint = `Due ${long(d)}.` + (from > today ? ` Shows on Today from ${from.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.` : '');
    }
  }

  return (
    <div className="composer" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) submit(); }}>
      <input value={title} autoFocus={autoFocus} placeholder={placeholder} aria-label={label} onChange={(e) => setTitle(e.target.value)} />
      <div className="seg" role="group" aria-label="When">
        {modes.map(([key, text]) => (
          <button key={key} type="button" className={mode === key ? 'on' : ''} aria-pressed={mode === key} onClick={() => setMode(key)}>{text}</button>
        ))}
      </div>
      {mode === 'in' && (
        <div className="chips composer-when">
          {PRESETS.map(([value, text]) => (
            <button key={value} type="button" className={'chip' + (daysOk && n === value ? ' on' : '')} aria-pressed={daysOk && n === value} onClick={() => setDays(String(value))}>{text}</button>
          ))}
          <label className="composer-days">
            after
            <input type="number" inputMode="numeric" min="0" max="3650" value={days} aria-label="Number of days from today" onChange={(e) => setDays(e.target.value)} />
            days
          </label>
        </div>
      )}
      {mode === 'date' && (
        <input className="composer-date" type="date" value={date || iso(today)} min={iso(today)} aria-label="Reminder date" onChange={(e) => setDate(e.target.value)} />
      )}
      <div className="composer-foot">
        <small aria-live="polite">{hint}</small>
        <button type="button" className="btn" disabled={!valid} onClick={submit}>Add reminder</button>
      </div>
    </div>
  );
}
