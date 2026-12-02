'use client';

import { useEffect, useRef, useState } from 'react';
import InstallSettings from './InstallSettings';

export type Tab =
  | 'today' | 'goals' | 'health' | 'money' | 'family' | 'people'
  | 'timetable' | 'plans' | 'week' | 'phases';

export const TAB_TITLES: Record<Tab, string> = {
  today: 'Today',
  goals: 'Goals',
  health: 'Health',
  money: 'Money',
  family: 'Family',
  people: 'People',
  timetable: 'Timetable',
  plans: 'Plans',
  week: 'Scorecard',
  phases: '24 weeks',
};

const GROUPS: { label?: string; items: Tab[] }[] = [
  { items: ['today'] },
  { label: 'Life', items: ['goals', 'health', 'money', 'family', 'people'] },
  { label: 'Plan', items: ['timetable', 'plans', 'week', 'phases'] },
];

const PRIMARY: Tab[] = ['today', 'goals', 'health', 'money'];

const svg = (children: React.ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const ICONS: Record<Tab, React.ReactNode> = {
  today: svg(<><rect x="3.5" y="4.5" width="17" height="16" rx="3" /><path d="M3.5 9.5h17M8 3v3M16 3v3" /></>),
  goals: svg(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>),
  health: svg(<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" />),
  money: svg(<><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16.5 14.5h.01" /></>),
  family: svg(<><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10.5V19h12v-8.5" /><path d="M10 19v-4.5h4V19" /></>),
  people: svg(<><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19c.8-3.3 3-5 5.5-5s4.7 1.7 5.5 5" /><circle cx="17" cy="9.5" r="2.3" /><path d="M15.7 14.3c1.9.3 3.4 1.8 4 4.7" /></>),
  timetable: svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  plans: svg(<><path d="M6 3.5h9l4 4v13H6z" /><path d="M9 11h6M9 15h6" /></>),
  week: svg(<path d="M5 19V10M12 19V5M19 19v-6" />),
  phases: svg(<path d="M4 6h16M4 12h10M4 18h13" />),
};

const MORE_ICON = (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" />
  </svg>
);

const SETTINGS_ICON = svg(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 13a7.7 7.7 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.3 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.5L6.6 11a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7.6 7.6 0 0 0 1.7 1L11 21h4l.3-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5Z" />
  </>
);

export default function Nav({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const settingsPopRef = useRef<HTMLDivElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);

  const moreTabs = GROUPS.flatMap((g) => g.items).filter((t) => !PRIMARY.includes(t));
  const moreActive = moreTabs.includes(active);

  const go = (t: Tab) => {
    onChange(t);
    setMoreOpen(false);
  };

  // Close the sheet on Escape and return focus to the button that opened it.
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        moreBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    sheetRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  // Desktop settings popover: close on outside click or Escape.
  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        settingsBtnRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (
        settingsPopRef.current &&
        !settingsPopRef.current.contains(e.target as Node) &&
        !settingsBtnRef.current?.contains(e.target as Node)
      ) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [settingsOpen]);

  return (
    <>
      {/* Wide screens: sidebar */}
      <aside className="sidebar">
        <div className="brand">Life<span>OS</span></div>
        <nav aria-label="Main">
          {GROUPS.map((g, i) => (
            <div className="nav-group" key={i}>
              {g.label && <div className="nav-label">{g.label}</div>}
              {g.items.map((id) => (
                <button
                  key={id}
                  className={'nav-item' + (active === id ? ' on' : '')}
                  aria-current={active === id ? 'page' : undefined}
                  onClick={() => onChange(id)}
                >
                  <span className="ic">{ICONS[id]}</span>
                  {TAB_TITLES[id]}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button
            ref={settingsBtnRef}
            type="button"
            className="nav-item"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((v) => !v)}
          >
            <span className="ic">{SETTINGS_ICON}</span>
            Settings
          </button>
          {settingsOpen && (
            <div className="nav-settings-pop" role="dialog" aria-modal="true" aria-label="Settings" ref={settingsPopRef}>
              <InstallSettings />
            </div>
          )}
        </div>
      </aside>

      {/* Phones: bottom bar */}
      <nav className="tabbar" aria-label="Main">
        {PRIMARY.map((id) => (
          <button
            key={id}
            aria-current={active === id ? 'page' : undefined}
            className={active === id ? 'on' : undefined}
            onClick={() => go(id)}
          >
            <span className="ic">{ICONS[id]}</span>
            {TAB_TITLES[id]}
          </button>
        ))}
        <button
          ref={moreBtnRef}
          className={moreActive ? 'on' : undefined}
          aria-current={moreActive ? 'page' : undefined}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <span className="ic">{MORE_ICON}</span>
          More
        </button>
      </nav>

      {moreOpen && (
        <div className="sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="More sections" ref={sheetRef} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            {moreTabs.map((id) => (
              <button
                key={id}
                className={'sheet-item' + (active === id ? ' on' : '')}
                aria-current={active === id ? 'page' : undefined}
                onClick={() => go(id)}
              >
                <span className="ic">{ICONS[id]}</span>
                {TAB_TITLES[id]}
              </button>
            ))}
            <InstallSettings />
          </div>
        </div>
      )}
    </>
  );
}
