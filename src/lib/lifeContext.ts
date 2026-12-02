import { daysBetween, fromIso } from './dates';
import { daysSinceContact, daysToBirthday, contactOverdue, goalProgress, recentAverage } from './life';
import { AppState } from './types';

/**
 * Read-only snapshot of the Goals, Health and Family & friends modules for
 * the AI prompts (chat and Sunday review). The AI can read these but has no
 * diff kinds to change them; edits happen in the app.
 */
export function buildLifeContext(state: AppState, today: Date, todayKey: string) {
  const days = (iso?: string) => (iso ? daysBetween(today, fromIso(iso)) : null);

  return {
    goals: state.goals
      .filter((g) => g.status !== 'done')
      .map((g) => {
        const p = goalProgress(g);
        return {
          title: g.title,
          area: g.area,
          status: g.status,
          why: g.why || undefined,
          targetDate: g.targetDate,
          daysToTarget: days(g.targetDate),
          stepsDone: `${p.done}/${p.total}`,
          openSteps: g.steps.filter((s) => !s.done).map((s) => s.title),
        };
      }),
    goalsFinished: state.goals.filter((g) => g.status === 'done').map((g) => g.title),
    health: {
      last14Days: state.healthLogs
        .filter((l) => l.date <= todayKey && (days(l.date) ?? -99) >= -14)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((l) => ({ date: l.date, sleepHours: l.sleep, energy1to5: l.energy, exerciseMinutes: l.workout, note: l.note || undefined })),
      avg7Days: {
        sleepHours: recentAverage(state, today, 'sleep'),
        energy1to5: recentAverage(state, today, 'energy'),
        exerciseMinutes: recentAverage(state, today, 'workout'),
      },
      upcomingAppointments: state.appointments
        .filter((a) => !a.done)
        .map((a) => ({ title: a.title, date: a.date, inDays: days(a.date), note: a.note || undefined })),
    },
    familyAndFriends: state.familyMembers.map((m) => ({
      name: m.name,
      relation: m.relation,
      daysToBirthday: daysToBirthday(m, today),
      daysSinceContact: daysSinceContact(m, today),
      contactEveryDays: m.contactEveryDays,
      overdueToContact: contactOverdue(m, today),
      notes: m.notes || undefined,
    })),
    familyAndFriendsToDos: state.familyItems
      .filter((i) => !i.done)
      .map((i) => ({
        title: i.title,
        for: state.familyMembers.find((m) => m.id === i.memberId)?.name,
        due: i.due,
        overdue: i.due ? (days(i.due) ?? 0) < 0 : false,
      })),
  };
}
