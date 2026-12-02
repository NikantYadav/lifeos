import assert from 'node:assert/strict';
import { migrateState, CURRENT_SEED_VERSION } from '../src/lib/migrate';
import { SEED_CHECKS, SEED_PLANS, SEED_SCHEDULE, SEED_TASKS, NEW_MORNING_NOTE, OLD_MORNING_NOTE, SEED_WEEK_GOALS, SEED_HABITS } from '../src/lib/data';
import { parseState } from '../src/lib/validate';
import { EMPTY_STATE, AppState } from '../src/lib/types';

// v10-shaped: seed content minus the v11 additions.
const v10: AppState = structuredClone({ ...EMPTY_STATE, seedVersion: 10, startDate: '2026-09-15' });
v10.plans = structuredClone(SEED_PLANS).filter((p) => p.id !== 'presence');
for (const p of v10.plans) if (p.how) p.how = p.how.filter((h) => !/Voice, pace, fillers|One standout item|Rare, specific compliments/.test(h));
v10.schedule = structuredClone(SEED_SCHEDULE);
for (const d of [1, 2, 3, 4, 5]) for (const r of v10.schedule[d][1]) if (r[0] === '08:35') r[2] = OLD_MORNING_NOTE;
// v10 states still carry the 'out' check the seed no longer has.
v10.checks = [...SEED_CHECKS.map((c): [string, string, string] => [c[0], c[1], c[2]]), ['out', 'Got out of the room', 'Mon, Fri, Sat']];
v10.weekGoals = { ...SEED_WEEK_GOALS, out: 4, convos: 5, approaches: 3, pages: 200 };
v10.habits = SEED_HABITS.map((h, i) => ({ ...h, id: 'h' + i, createdAt: 1 }));
v10.tasks = SEED_TASKS.filter((t) => !/signature story/.test(t.title)).map((t, i) => ({ ...t, id: 't' + i, createdAt: 1, status: 'pending' as const }));
const edited = structuredClone(v10);
edited.schedule[2][1].find((r) => r[0] === '08:35')![2] = 'my own note';

const m = migrateState(v10);
assert.equal(m.seedVersion, CURRENT_SEED_VERSION);
const presence = m.plans.find((p) => p.id === 'presence')!;
assert.ok(presence && presence.milestones!.length === 3 && presence.how!.length === 9);
assert.ok(m.plans.find((p) => p.id === 'speak')!.how!.some((h) => h.includes('Voice, pace')));
assert.ok(m.plans.find((p) => p.id === 'style')!.how!.some((h) => h.includes('standout item')));
assert.ok(m.plans.find((p) => p.id === 'social')!.how!.some((h) => h.includes('compliments')));
assert.deepEqual(m.checks.find((c) => c[0] === 'gym')![3], [1, 2, 3, 4, 5]);
assert.deepEqual(m.checks.find((c) => c[0] === 'startup')![3], [2, 4, 6]);
assert.deepEqual(m.checks.find((c) => c[0] === 'out')![3], [1, 5, 6]);
assert.equal(m.checks.find((c) => c[0] === 'protein')!.length, 3);
assert.ok(!m.checks.some((c) => c[0] === 'preout'), 'pre-out check is retired');
assert.equal(m.tasks.length, v10.tasks.length + 1);
for (const t of m.tasks) assert.ok(t.triggerWeek > 5 || t.status, t.title);
for (const t of m.tasks.slice(-1)) assert.ok(t.triggerWeek > 5);
assert.equal(m.schedule[1][1].find((r) => r[0] === '08:35')![2], NEW_MORNING_NOTE);
assert.ok(!m.schedule[6][1].find((r) => r[1].startsWith('Photo drill'))![2].includes('pre-out'));
assert.equal(m.schedule[1][1].find((r) => r[0] === '15:10')![3], 1); // flags preserved

// idempotent: re-run at older version on migrated output changes nothing
const again = migrateState({ ...m, seedVersion: 10 });
assert.deepEqual({ ...again, seedVersion: 0 }, { ...m, seedVersion: 0 });
assert.equal(migrateState(m), m);

// user edit preserved
const me = migrateState(edited);
assert.equal(me.schedule[2][1].find((r) => r[0] === '08:35')![2], 'my own note');
assert.equal(me.schedule[1][1].find((r) => r[0] === '08:35')![2], NEW_MORNING_NOTE);

// fresh install
const fresh = migrateState({ ...EMPTY_STATE });
assert.equal(fresh.plans.filter((p) => p.id === 'presence').length, 1);
assert.equal(fresh.checks.filter((c) => c[0] === 'preout' || c[0] === 'out').length, 0);
assert.equal(fresh.tasks.filter((t) => /tailor|standout|solo trip/.test(t.title)).length, 0);
assert.equal(fresh.plans.find((p) => p.id === 'speak')!.how!.filter((h) => h.includes('Voice, pace')).length, 1);

// parseState
const p = parseState({ checks: [['a', 'A', 's', [3, 1, 1, 9, -1, 2.5, 'x', 0]], ['b', 'B', 's', []], ['c', 'C', 's', 'nope'], ['d', 'D', 's', [7]], ['e', 'E']] });
assert.deepEqual(p.checks, [['a', 'A', 's', [0, 1, 3]], ['b', 'B', 's'], ['c', 'C', 's'], ['d', 'D', 's'], ['e', 'E', '']]);
console.log('all ok');

// v12: counter goals dropped, check goals kept.
const m12 = migrateState(structuredClone(v10));
assert.deepEqual(Object.keys(m12.weekGoals).sort(), ['gym', 'out', 'protein']);
console.log('v12 ok');

// v13: counter numbers deleted from past days, habit counts kept.
const v12 = structuredClone(m12);
v12.seedVersion = 12;
v12.days = { '2026-10-01': { c: { gym: true }, n: { convos: 3, approaches: 1, 'habit:h0': 2 } } };
const m13 = migrateState(v12);
assert.deepEqual(m13.days['2026-10-01'], { c: { gym: true }, n: { 'habit:h0': 2 } });
console.log('v13 ok');

// parked tasks and Later items survive parseState; bad ones are dropped
const pl = parseState({
  tasks: [{ id: 't1', title: 'Parked', status: 'pending', triggerWeek: 3, parked: true }, { id: 't2', title: 'Live', status: 'pending', triggerWeek: 3 }],
  later: [
    { id: 'l1', kind: 'rows', title: 'Monday café', dow: 1, rows: [['18:30', 'Your café', 'n', 1, 'places', 'A'], ['bad', 'x', 'y']], parkedAt: 5 },
    { id: 'l2', kind: 'check', title: 'Out', check: ['out', 'Got out', 'Mon', [1, 5]], goal: 4, parkedAt: 6 },
    { id: 'l3', kind: 'rows', title: 'no rows', dow: 1, rows: [], parkedAt: 7 },
    { id: 'l4', kind: 'nope', title: 'x' },
  ],
});
assert.equal(pl.tasks[0].parked, true);
assert.equal(pl.tasks[1].parked, undefined);
assert.deepEqual(pl.later.map((l) => l.id), ['l1', 'l2']);
assert.equal(pl.later[0].rows!.length, 1);
assert.equal(pl.later[1].goal, 4);
assert.deepEqual(parseState({}).later, []);
console.log('later ok');

// v14: the old People list is deleted; family & friends and approaches untouched.
const v13: AppState = structuredClone({ ...EMPTY_STATE, seedVersion: 13, startDate: '2026-09-15' });
v13.people = [{ id: 'p', name: 'Sam', where: 'gym', stage: 2, last: '2026-10-01' }];
v13.familyMembers = [{ id: 'f', name: 'Mum', relation: 'mother', notes: '' }];
v13.approaches = [{ id: 'a', date: '2026-10-01', where: 'x', opener: 'y', out: 'good', lesson: '' }];
const m14 = migrateState(v13);
assert.equal(m14.seedVersion, 14);
assert.deepEqual(m14.people, []);
assert.equal(m14.familyMembers.length, 1);
assert.equal(m14.approaches.length, 1);
assert.deepEqual(migrateState(m14), m14);
console.log('v14 ok');
