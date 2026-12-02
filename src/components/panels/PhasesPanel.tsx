import { PHASES } from '@/lib/data';
import { AppState } from '@/lib/types';
import Hero from '../Hero';

export default function PhasesPanel({
  state,
  update,
  today,
  curWeek,
  ready,
}: {
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  today: Date;
  curWeek: number;
  ready: boolean;
}) {
  return (
    <section className="panel">
      <Hero state={state} update={update} today={today} curWeek={curWeek} ready={ready} />
      <div style={{ marginTop: 24 }}>
        {PHASES.map(([a, b, title, items], i) => {
          const live = curWeek >= a && curWeek <= b;
          const parts = title.split('· ');
          const heading = parts[1] || title;
          return (
            <div className={'phase' + (live ? ' live' : '')} key={i}>
              <div className="wks">{live ? 'Now' : `Weeks ${a + 1}–${b + 1}`}</div>
              <b>{heading}</b>
              <ul>
                {items.map((it, j) => (
                  <li key={j}>{it}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
