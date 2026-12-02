'use client';

import { useState } from 'react';
import { useAppState } from '@/lib/useAppState';
import { useNow } from '@/lib/useNow';
import { currentWeekIndex, iso } from '@/lib/dates';
import TruncationTitles from '@/components/TruncationTitles';
import Nav, { Tab, TAB_TITLES } from '@/components/Nav';
import SaveIndicator from '@/components/SaveIndicator';
import TodayHeader from '@/components/TodayHeader';
import TodayPanel from '@/components/panels/TodayPanel';
import TimetablePanel from '@/components/panels/TimetablePanel';
import PlansPanel from '@/components/panels/PlansPanel';
import WeekPanel from '@/components/panels/WeekPanel';
import PhasesPanel from '@/components/panels/PhasesPanel';
import GoalsPanel from '@/components/panels/GoalsPanel';
import HealthPanel from '@/components/panels/HealthPanel';
import ChatPanel from '@/components/panels/ChatPanel';
import NeedsPanel from '@/components/panels/NeedsPanel';
import { needsSummary } from '@/lib/needs';
import FamilyPanel from '@/components/panels/FamilyPanel';

export default function Home() {
  const { state, update, status } = useAppState();
  const [tab, setTab] = useState<Tab>('today');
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
      <TruncationTitles />
      <Nav active={tab} onChange={setTab} badges={ready ? { needs: needsSummary(state, today, curWeek).total } : {}} />

      <main className="main" id={'panel-' + tab}>
        {tab === 'today' ? (
          <TodayHeader today={today} curWeek={curWeek} ready={ready} />
        ) : (
          <header className="page-header"><h1>{TAB_TITLES[tab]}</h1></header>
        )}

        {tab === 'today' && (
          <TodayPanel
              state={state}
              update={update}
              todayKey={todayKey}
              dayOfWeek={dayOfWeek}
              now={now}
              curWeek={curWeek}
              onOpenPlan={openPlan}
              onNavigate={setTab}
            />
        )}
        {tab === 'goals' && <GoalsPanel state={state} update={update} today={today} />}
        {tab === 'health' && <HealthPanel state={state} update={update} todayKey={todayKey} today={today} />}
        {tab === 'needs' && <NeedsPanel state={state} update={update} todayKey={todayKey} today={today} curWeek={curWeek} />}
        {tab === 'chat' && <ChatPanel state={state} update={update} todayKey={todayKey} />}
        {tab === 'family' && <FamilyPanel state={state} update={update} todayKey={todayKey} today={today} />}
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
