'use client';

import { useState } from 'react';
import { useAppState } from '@/lib/useAppState';
import { useNow } from '@/lib/useNow';
import { currentWeekIndex, iso } from '@/lib/dates';
import Glance from '@/components/Glance';
import Nav, { Tab, TAB_TITLES } from '@/components/Nav';
import SaveIndicator from '@/components/SaveIndicator';
import TodayHeader from '@/components/TodayHeader';
import TodayPanel from '@/components/panels/TodayPanel';
import TimetablePanel from '@/components/panels/TimetablePanel';
import PlansPanel from '@/components/panels/PlansPanel';
import WeekPanel from '@/components/panels/WeekPanel';
import PeoplePanel from '@/components/panels/PeoplePanel';
import RepsPanel from '@/components/panels/RepsPanel';
import PhasesPanel from '@/components/panels/PhasesPanel';
import GoalsPanel from '@/components/panels/GoalsPanel';
import HealthPanel from '@/components/panels/HealthPanel';
import MoneyPanel from '@/components/panels/MoneyPanel';
import FamilyPanel from '@/components/panels/FamilyPanel';

export default function Home() {
  const { state, update, status } = useAppState();
  const [tab, setTab] = useState<Tab>('today');
  const [peopleView, setPeopleView] = useState<'people' | 'log'>('people');
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);

  // Jump to a plan from anywhere (e.g. an activity link on the Today panel):
  // switch to the Plans tab with that plan already open.
  const openPlan = (planId: string) => {
    setOpenPlanId(planId);
    setTab('plans');
  };

  // Ticks every minute, so an app left open overnight rolls over to the new
  // day instead of writing to yesterday's key.
  const now = useNow();
  const today = now ?? new Date(0);
  const ready = now !== null;

  const todayKey = iso(today);
  const curWeek = currentWeekIndex(today, state.startDate);
  const dayOfWeek = today.getDay();

  return (
    <div className="app">
      <Nav active={tab} onChange={setTab} />

      <main className="main" id={'panel-' + tab}>
        {tab === 'today' ? (
          <TodayHeader today={today} curWeek={curWeek} ready={ready} />
        ) : (
          <header className="page-header"><h1>{TAB_TITLES[tab]}</h1></header>
        )}

        {tab === 'today' && (
          <>
            <Glance state={state} today={today} onNavigate={setTab} />
            <TodayPanel
              state={state}
              update={update}
              todayKey={todayKey}
              dayOfWeek={dayOfWeek}
              now={now}
              curWeek={curWeek}
              onOpenPlan={openPlan}
            />
          </>
        )}
        {tab === 'goals' && <GoalsPanel state={state} update={update} today={today} />}
        {tab === 'health' && <HealthPanel state={state} update={update} todayKey={todayKey} today={today} />}
        {tab === 'money' && <MoneyPanel state={state} update={update} todayKey={todayKey} />}
        {tab === 'family' && <FamilyPanel state={state} update={update} todayKey={todayKey} today={today} />}
        {tab === 'people' && (
          <>
            <div className="seg wide" role="group" aria-label="People views">
              <button className={peopleView === 'people' ? 'on' : ''} aria-pressed={peopleView === 'people'} onClick={() => setPeopleView('people')}>People</button>
              <button className={peopleView === 'log' ? 'on' : ''} aria-pressed={peopleView === 'log'} onClick={() => setPeopleView('log')}>Approach log</button>
            </div>
            {peopleView === 'people' ? (
              <PeoplePanel state={state} update={update} todayKey={todayKey} today={today} />
            ) : (
              <RepsPanel state={state} update={update} todayKey={todayKey} />
            )}
          </>
        )}
        {tab === 'timetable' && <TimetablePanel schedule={state.schedule} dayOfWeek={dayOfWeek} now={now} curWeek={curWeek} />}
        {tab === 'plans' && (
          <PlansPanel plans={state.plans} openPlanId={openPlanId} onOpenPlanIdHandled={() => setOpenPlanId(null)} />
        )}
        {tab === 'week' && <WeekPanel state={state} curWeek={curWeek} todayKey={todayKey} />}
        {tab === 'phases' && (
          <PhasesPanel state={state} update={update} today={today} curWeek={curWeek} ready={ready} />
        )}
      </main>

      <SaveIndicator status={status} />
    </div>
  );
}
