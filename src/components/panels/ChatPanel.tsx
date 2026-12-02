'use client';

import { useEffect, useRef, useState } from 'react';
import { applyChatDiff, describeDiff } from '@/lib/chatApply';
import { AppState, ProposedDiff } from '@/lib/types';

type Decision = 'accepted' | 'rejected' | { refused: string };
interface Msg {
  role: 'user' | 'assistant';
  text: string;
  diffs?: ProposedDiff[];
  decisions?: Record<number, Decision>;
}

const STORE = 'lifeos-chat';
const SUGGESTIONS = [
  'What should I focus on today?',
  'I skipped the gym today, log it',
  'How did this week go?',
  'Move my reading to the evening',
];

/**
 * Talk to the LifeOS AI. It only proposes changes; nothing is written until
 * you accept a proposal, which is then applied like any other edit.
 */
export default function ChatPanel({
  state,
  update,
  todayKey,
}: {
  state: AppState;
  update: (fn: (draft: AppState) => void) => void;
  todayKey: string;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage
      if (raw) setMsgs(JSON.parse(raw));
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) localStorage.setItem(STORE, JSON.stringify(msgs.slice(-40)));
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs]);

  const send = async (raw: string) => {
    const t = raw.trim();
    if (!t || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', text: t }];
    setMsgs(next);
    setText('');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-20).map(({ role, text }) => ({ role, text })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not reach the AI.');
      setMsgs([...next, { role: 'assistant', text: data.reply ?? '', diffs: data.proposedDiffs ?? [], decisions: {} }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the AI.');
    } finally {
      setBusy(false);
    }
  };

  const decide = (mi: number, di: number, accept: boolean) => {
    const m = msgs[mi];
    const diff = m.diffs?.[di];
    if (!diff) return;
    let decision: Decision = 'rejected';
    if (accept) {
      // Check against a copy first so a refusal leaves state untouched.
      const probe = structuredClone(state);
      const reason = applyChatDiff(probe, diff, todayKey);
      if (reason) decision = { refused: reason };
      else {
        update((draft) => void applyChatDiff(draft, diff, todayKey));
        decision = 'accepted';
      }
    }
    setMsgs(msgs.map((x, i) => (i === mi ? { ...x, decisions: { ...x.decisions, [di]: decision } } : x)));
  };

  return (
    <section className="panel chat">
      <div className="chat-log">
        {msgs.length === 0 && (
          <div className="chat-empty">
            <p>Ask about your day, your plans, or tell it what you did. It suggests changes and you confirm each one.</p>
            <div className="chat-sugg">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, mi) => (
          <div key={mi} className={'chat-msg ' + m.role}>
            {m.text && <div className="chat-bubble">{m.text}</div>}
            {m.diffs?.map((d, di) => {
              const dec = m.decisions?.[di];
              return (
                <div key={di} className="chat-diff">
                  <div className="chat-diff-body">
                    <b>{describeDiff(d, state)}</b>
                    {d.reason && <span>{d.reason}</span>}
                    {typeof dec === 'object' && <span className="late">Couldn&apos;t apply: {dec.refused}</span>}
                  </div>
                  {dec === undefined ? (
                    <div className="prompt-actions">
                      <button className="primary" onClick={() => decide(mi, di, true)}>Accept</button>
                      <button onClick={() => decide(mi, di, false)}>Skip</button>
                    </div>
                  ) : (
                    <span className="chat-dec">{dec === 'accepted' ? 'Applied' : dec === 'rejected' ? 'Skipped' : ''}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {busy && <div className="chat-msg assistant"><div className="chat-bubble quiet">Thinking…</div></div>}
        {error && <p className="late chat-err">{error}</p>}
        <div ref={endRef} />
      </div>

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          value={text}
          rows={1}
          placeholder="Message LifeOS AI"
          aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
        />
        <button className="btn" type="submit" disabled={busy || !text.trim()}>Send</button>
        {msgs.length > 0 && (
          <button type="button" className="btn ghost" onClick={() => setMsgs([])} disabled={busy}>Clear</button>
        )}
      </form>
    </section>
  );
}
