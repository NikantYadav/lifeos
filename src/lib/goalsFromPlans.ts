import { weekDates } from './dates';
import { AppState, Goal, GoalArea, newId } from './types';

const AREA: Record<string, GoalArea> = {
  gym: 'health', food: 'health', skin: 'health', 'sexual-health': 'health', swim: 'health',
  startup: 'work',
  money: 'money',
};

/**
 * One Goal per plan that has milestones: title = plan name, why = its aim,
 * steps = its milestones (done when checked "hit"), target = the end of its
 * last milestone week. Used once to fill an empty Goals list from the plans.
 */
export function goalsFromPlans(state: AppState): Goal[] {
  const now = Date.now();
  return state.plans
    .filter((p) => (p.milestones?.length ?? 0) > 0)
    .map((p, i) => {
      const ms = [...(p.milestones ?? [])].sort((a, b) => a[0] - b[0]);
      const last = ms[ms.length - 1][0];
      return {
        id: newId(),
        title: p.name,
        area: AREA[p.id] ?? 'personal',
        why: p.aim,
        targetDate: weekDates(last, state.startDate)[6],
        status: 'active' as const,
        steps: ms.map(([week, description]) => ({
          id: newId(),
          title: `Week ${week + 1}: ${description}`,
          done: state.milestoneChecks.some((m) => m.planId === p.id && m.week === week && m.status === 'hit'),
        })),
        createdAt: now + i,
      };
    });
}
