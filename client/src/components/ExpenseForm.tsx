import { type FormEvent, useState } from "react";
import { api, CATEGORIES, type Category } from "../api";

export function ExpenseForm({ onAdded }: { onAdded: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<Category>("food");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.addExpense({ amount: Number(amount), category, note, spentOn });
      setAmount("");
      setNote("");
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="card row-form" onSubmit={submit}>
      <input type="number" step="0.01" min="0.01" placeholder="Amount (₹)" value={amount}
        onChange={(e) => setAmount(e.target.value)} required />
      <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <input placeholder="Note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      <input type="date" value={spentOn} max={today} onChange={(e) => setSpentOn(e.target.value)} required />
      <button>Add</button>
      {error && <p className="error full">{error}</p>}
    </form>
  );
}
