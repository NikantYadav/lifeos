import { dueMilestones } from '@/components/MilestonePrompt';
import { dueHabits } from './habits';
import { isOverdue, visibleTasks } from './tasks';
import { AppState } from './types';

/** Everything waiting on the user today, counted once for the nav badge, Today summary and Needs you page. */
export function needsSummary(state: AppState, today: Date, curWeek: number) {
  const habits = dueHabits(state.habits, today);
  const tasks = visibleTasks(state.tasks, curWeek);
  const overdueTasks = tasks.filter((t) => isOverdue(t, curWeek)).length;
  const milestones = dueMilestones(state, today);
  const sunday = today.getDay() === 0;
  const total = habits.length + tasks.length + milestones.length + (sunday ? 1 : 0);
  return { habits, tasks, overdueTasks, milestones, sunday, total };
}
