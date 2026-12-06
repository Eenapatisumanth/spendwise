import { useCallback, useEffect, useState } from "react";
import { api, type Expense, formatINR, isLoggedIn, setToken, type Summary } from "./api";
import { AuthForm } from "./components/AuthForm";
import { ExpenseForm } from "./components/ExpenseForm";
import { SummaryPanel } from "./components/SummaryPanel";

export default function App() {
  const [authed, setAuthed] = useState(isLoggedIn());
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [list, sum] = await Promise.all([api.listExpenses(month), api.summary(month)]);
      setExpenses(list.items);
      setSummary(sum);
      setError("");
    } catch (err) {
      if (!isLoggedIn()) setAuthed(false);
      else setError((err as Error).message);
    }
  }, [month]);

  useEffect(() => {
    if (authed) load();
  }, [authed, load]);

  if (!authed) return <AuthForm onAuth={() => setAuthed(true)} />;

  async function remove(id: number) {
    await api.deleteExpense(id);
    load();
  }

  return (
    <main>
      <header>
        <h1>SpendWise</h1>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <button className="link" onClick={() => { setToken(null); setAuthed(false); }}>Log out</button>
      </header>
      {error && <p className="error">{error}</p>}
      <ExpenseForm onAdded={load} />
      <div className="grid">
        {summary && <SummaryPanel summary={summary} onChange={load} />}
        <section className="card">
          <h3>Expenses</h3>
          {expenses.length === 0 && <p className="muted">Nothing recorded for this month.</p>}
          <ul className="list">
            {expenses.map((e) => (
              <li key={e.id}>
                <div>
                  <strong>{formatINR(e.amount)}</strong> <span className="tag">{e.category}</span>
                  <div className="muted small">{e.spentOn}{e.note && ` · ${e.note}`}</div>
                </div>
                <button className="link small" onClick={() => remove(e.id)} aria-label="Delete expense">Delete</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
