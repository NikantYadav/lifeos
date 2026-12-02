'use client';

import { useState } from 'react';
import { EXPENSE_CATEGORIES, formatINR, INCOME_CATEGORIES, monthLabel, monthOf, monthSummary, shiftMonth } from '@/lib/life';
import { AppState, newId, TransactionKind } from '@/lib/types';

type Update = (fn: (draft: AppState) => void) => void;

export default function MoneyPanel({ state, update, todayKey }: { state: AppState; update: Update; todayKey: string }) {
  const [ym, setYm] = useState(monthOf(todayKey));
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Food');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayKey);
  const [editBudgets, setEditBudgets] = useState(false);

  const sum = monthSummary(state, ym);
  const categories: readonly string[] = kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const budgetTotal = Object.values(state.budgets).reduce((a, b) => a + b, 0);

  const add = () => {
    const v = parseFloat(amount);
    if (!Number.isFinite(v) || v <= 0 || !date) return;
    update((draft) => {
      draft.transactions.push({ id: newId(), date, amount: v, kind, category, note: note.trim() });
    });
    setAmount('');
    setNote('');
    // Show the month the entry landed in so it never seems to vanish.
    setYm(monthOf(date));
  };

  const remove = (id: string) => update((draft) => (draft.transactions = draft.transactions.filter((t) => t.id !== id)));

  const setBudget = (cat: string, raw: string) => {
    const v = parseFloat(raw);
    const next = Number.isFinite(v) && v > 0 ? v : undefined;
    if (next === state.budgets[cat]) return;
    update((draft) => {
      if (Number.isFinite(v) && v > 0) draft.budgets[cat] = v;
      else delete draft.budgets[cat];
    });
  };

  const spentCats = EXPENSE_CATEGORIES.filter((c) => sum.byCategory[c] || state.budgets[c]);
  // Categories outside the fixed list (e.g. written by another client) still show up.
  for (const c of Object.keys(sum.byCategory)) if (!spentCats.includes(c as never)) spentCats.push(c as never);

  return (
    <section className="panel">
      <div className="month-nav">
        <button className="btn ghost" onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Previous month">‹</button>
        <b>{monthLabel(ym)}</b>
        <button className="btn ghost" onClick={() => setYm(shiftMonth(ym, 1))} aria-label="Next month">›</button>
      </div>

      <div className="stats">
        <div className="stat"><span>Spent</span><b>{formatINR(sum.expense)}</b></div>
        <div className="stat"><span>Income</span><b>{formatINR(sum.income)}</b></div>
        <div className={'stat' + (sum.net < 0 ? ' neg' : '')}><span>Left over</span><b>{formatINR(sum.net)}</b></div>
        {budgetTotal > 0 && (
          <div className={'stat' + (sum.expense > budgetTotal ? ' neg' : '')}>
            <span>Budget</span><b>{formatINR(budgetTotal - sum.expense)}</b>
            <small>{sum.expense > budgetTotal ? 'over' : 'remaining'} of {formatINR(budgetTotal)}</small>
          </div>
        )}
      </div>

      <h2>Add</h2>
      <div className="card form-card">
        <div className="seg" role="group" aria-label="Type">
          {(['expense', 'income'] as const).map((k) => (
            <button
              key={k}
              className={kind === k ? 'on' : ''}
              aria-pressed={kind === k}
              onClick={() => { setKind(k); setCategory(k === 'expense' ? 'Food' : 'Salary'); }}
            >
              {k === 'expense' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>
        <div className="field-grid">
          <div>
            <label className="lbl" htmlFor="mAmt">Amount (₹)</label>
            <input id="mAmt" type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
          <div>
            <label className="lbl" htmlFor="mCat">Category</label>
            <select id="mCat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="lbl" htmlFor="mDate">Date</label>
            <input id="mDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="lbl" htmlFor="mNote">Note</label>
            <input id="mNote" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
        </div>
        <div className="form-actions"><button className="btn" onClick={add}>Add {kind}</button></div>
      </div>

      <div className="section-head">
        <h2>By category</h2>
        <button className="link-toggle" onClick={() => setEditBudgets((v) => !v)}>{editBudgets ? 'Done' : 'Set budgets'}</button>
      </div>
      <div className="card list">
        {(editBudgets ? [...EXPENSE_CATEGORIES] : spentCats).map((c) => {
          const spent = sum.byCategory[c] ?? 0;
          const budget = state.budgets[c];
          const pct = budget ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
          return (
            <div className="cat-row" key={c}>
              <span className="cat-name">{c}</span>
              {editBudgets ? (
                <input
                  className="budget-input"
                  type="number"
                  inputMode="decimal"
                  aria-label={`Monthly budget for ${c}`}
                  placeholder="No budget"
                  defaultValue={budget ?? ''}
                  onBlur={(e) => setBudget(c, e.target.value)}
                />
              ) : (
                <>
                  {budget ? (
                    <span className={'meter' + (spent > budget ? ' over' : '')}><span style={{ width: pct + '%' }} /></span>
                  ) : <span className="meter empty" />}
                  <span className="cat-amt">
                    {formatINR(spent)}{budget ? <small> / {formatINR(budget)}</small> : null}
                  </span>
                </>
              )}
            </div>
          );
        })}
        {!editBudgets && spentCats.length === 0 && <div className="empty">Nothing spent this month.</div>}
      </div>

      <h2>Entries</h2>
      <div className="card list">
        {sum.transactions.length === 0 ? (
          <div className="empty">No entries for {monthLabel(ym)}.</div>
        ) : (
          sum.transactions.map((t) => (
            <div className="tx-row" key={t.id}>
              <span className="tx-date">{t.date.slice(8)}</span>
              <span className="tx-main">
                <b>{t.category}</b>
                {t.note && <small>{t.note}</small>}
              </span>
              <span className={'tx-amt' + (t.kind === 'income' ? ' in' : '')}>
                {t.kind === 'income' ? '+' : '−'}{formatINR(t.amount)}
              </span>
              <button className="x" aria-label={`Remove ${t.category} entry`} onClick={() => remove(t.id)}>×</button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
