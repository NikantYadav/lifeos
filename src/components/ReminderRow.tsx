import { daysBetween, fromIso } from '@/lib/dates';
import { dueLabel } from '@/lib/life';
import { AppState, FamilyItem } from '@/lib/types';

/** One open reminder: tick it off or remove it. Shared by Today and each person's card. */
export default function ReminderRow({
  item,
  who,
  today,
  update,
  removable,
}: {
  item: FamilyItem;
  who?: string;
  today: Date;
  update: (fn: (draft: AppState) => void) => void;
  removable?: boolean;
}) {
  const d = item.due ? daysBetween(today, fromIso(item.due)) : null;
  const tone = d === null ? '' : d < 0 ? 'late' : d === 0 ? 'hot' : '';

  return (
    <div className="item-row">
      <button
        className="check"
        aria-pressed={false}
        onClick={() => update((draft) => { const x = draft.familyItems.find((y) => y.id === item.id); if (x) x.done = true; })}
      >
        <i />
        <span>
          {item.title}
          <small className={tone}>{[who, item.due && dueLabel(item.due, today)].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      {removable && (
        <button className="x" aria-label={`Remove ${item.title}`} onClick={() => update((draft) => (draft.familyItems = draft.familyItems.filter((y) => y.id !== item.id)))}>×</button>
      )}
    </div>
  );
}
