'use client';

import { END } from '@/lib/data';
import { daysBetween, TOTAL_WEEKS } from '@/lib/dates';

function greeting(h: number): string {
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayHeader({ today, curWeek, ready }: { today: Date; curWeek: number; ready: boolean }) {
  if (!ready) return <header className="today-header"><h1>&nbsp;</h1></header>;
  const daysLeft = Math.max(0, daysBetween(today, END));
  const pct = Math.max(0, Math.min(100, Math.round(((curWeek + 1) / TOTAL_WEEKS) * 100)));
  return (
    <header className="today-header">
      <p className="eyebrow">{today.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <h1>{greeting(today.getHours())}</h1>
      <div className="week-line" title={`Week ${curWeek + 1} of ${TOTAL_WEEKS}`}>
        <span className="meter"><span style={{ width: pct + '%' }} /></span>
        <span>Week {Math.max(1, curWeek + 1)} of {TOTAL_WEEKS} · {daysLeft} days to 1 March</span>
      </div>
    </header>
  );
}
