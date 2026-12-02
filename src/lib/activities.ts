import { AppState, Plan, SchedRow } from './types';

/** One activity-list row: a check key plus the label/sub text to show. */
export interface Activity {
  key: string;
  label: string;
  sub?: string;
  /** The plan this activity's details live in, when one shares its id. */
  planId?: string;
}

/**
 * Today's activity list: every key-block schedule row for this day of week,
 * in schedule order, plus any `state.checks` entries whose key isn't already
 * covered by one of those rows (protein, skin, etc. have no schedule row on
 * every day, so they'd otherwise never surface as a toggle).
 */
export function buildActivities(rows: SchedRow[], checks: AppState['checks'], plans: Plan[]): Activity[] {
  const planIds = new Set(plans.map((p) => p.id));
  const fromSchedule: Activity[] = [];
  const seen = new Set<string>();

  for (const [, title, note, isKeyBlock, planId] of rows) {
    if (!isKeyBlock || !planId || seen.has(planId)) continue;
    seen.add(planId);
    fromSchedule.push({ key: planId, label: title, sub: note || undefined, planId: planIds.has(planId) ? planId : undefined });
  }

  const fromChecks: Activity[] = checks
    .filter(([k]) => !seen.has(k))
    .map(([k, lbl, sub]) => ({ key: k, label: lbl, sub: sub || undefined, planId: planIds.has(k) ? k : undefined }));

  return [...fromSchedule, ...fromChecks];
}


const HEALTH_RE = /\b(gym|swim\w*|neck|posture|kegels?|shoulder|rehab|protein|skin|sleep|run|running|walk\w*|yoga|stretch\w*|mobility|workout|exercise\w*|cardio|physio|meds?|vitamins?|water|steps|abs|core)\b/i;

/** Body, training and self-care activities: shown under Health on Today and on the Health page. */
export function isHealthActivity(a: Activity): boolean {
  return HEALTH_RE.test(a.key.replace(/[-_]/g, ' ')) || HEALTH_RE.test(a.label);
}
