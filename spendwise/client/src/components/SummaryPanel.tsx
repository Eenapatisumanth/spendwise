import { useState } from "react";
import { api, type Category, formatINR, type Summary } from "../api";

function DailyChart({ daily, month }: { daily: Summary["daily"]; month: string }) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const byDay = new Map(daily.map((d) => [Number(d.day.slice(8)), d.spent]));
  const max = Math.max(1, ...daily.map((d) => d.spent));
  const w = 600;
  const h = 120;
  const bw = w / days;
  return (
    <svg viewBox={`0 0 ${w} ${h + 16}`} className="chart" role="img" aria-label="Daily spending">
      {Array.from({ length: days }, (_, i) => {
        const v = byDay.get(i + 1) ?? 0;
        const bh = (v / max) * h;
        return (
          <g key={i}>
            <rect x={i * bw + 1} y={h - bh} width={bw - 2} height={bh} rx={2}>
              <title>{`${month}-${String(i + 1).padStart(2, "0")}: ${formatINR(v)}`}</title>
            </rect>
            {(i + 1) % 5 === 0 && <text x={i * bw + bw / 2} y={h + 12}>{i + 1}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function SummaryPanel({ summary, onChange }: { summary: Summary; onChange: () => void }) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [limit, setLimit] = useState("");

  async function saveBudget(category: Category) {
    if (Number(limit) > 0) await api.setBudget(category, Number(limit));
    setEditing(null);
    onChange();
  }

  return (
    <section className="card">
      <div className="total">
        <span className="muted">Spent this month</span>
        <strong>{formatINR(summary.total)}</strong>
      </div>
      <DailyChart daily={summary.daily} month={summary.month} />
      <h3>By category</h3>
      {summary.byCategory.length === 0 && <p className="muted">No expenses yet for this month.</p>}
      {summary.byCategory.map((c) => {
        // with a budget: progress towards the limit; without one: share of this month's total
        const pct = c.budget ? Math.min(100, (c.spent / c.budget) * 100) : (c.spent / Math.max(summary.total, 1)) * 100;
        return (
          <div key={c.category} className="cat">
            <div className="cat-head">
              <span>{c.category}</span>
              <span>
                {formatINR(c.spent)}
                {c.budget !== null && <span className="muted"> / {formatINR(c.budget)}</span>}
                {c.overBudget && <span className="badge">over budget</span>}
              </span>
            </div>
            <div className="bar"><div className={c.overBudget ? "fill over" : c.budget ? "fill" : "fill share"} style={{ width: `${pct}%` }} /></div>
            {editing === c.category ? (
              <span className="budget-edit">
                <input type="number" min="1" placeholder="Monthly limit" value={limit} onChange={(e) => setLimit(e.target.value)} />
                <button onClick={() => saveBudget(c.category)}>Save</button>
              </span>
            ) : (
              <button className="link small" onClick={() => { setEditing(c.category); setLimit(String(c.budget ?? "")); }}>
                {c.budget === null ? "Set budget" : "Edit budget"}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
