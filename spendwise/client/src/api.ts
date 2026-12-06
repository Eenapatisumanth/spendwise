export const CATEGORIES = [
  "food", "transport", "rent", "utilities", "shopping", "health", "entertainment", "education", "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Expense {
  id: number;
  amount: number;
  category: Category;
  note: string;
  spentOn: string;
}

export interface Summary {
  month: string;
  total: number;
  byCategory: { category: Category; spent: number; budget: number | null; overBudget: boolean }[];
  daily: { day: string; spent: number }[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let token: string | null = localStorage.getItem("token");

export function setToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem("token", t);
  else localStorage.removeItem("token");
}

export const isLoggedIn = () => token !== null;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401 && token) setToken(null);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = body.issues?.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`);
    throw new ApiError(res.status, detail?.join(", ") || body.error || res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  register: (email: string, name: string, password: string) =>
    request<{ token: string }>("/auth/register", { method: "POST", body: JSON.stringify({ email, name, password }) }),
  login: (email: string, password: string) =>
    request<{ token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  listExpenses: (month: string) => request<{ items: Expense[]; total: number }>(`/expenses?month=${month}&limit=100`),
  addExpense: (e: Omit<Expense, "id">) => request<Expense>("/expenses", { method: "POST", body: JSON.stringify(e) }),
  deleteExpense: (id: number) => request<void>(`/expenses/${id}`, { method: "DELETE" }),
  summary: (month: string) => request<Summary>(`/summary?month=${month}`),
  setBudget: (category: Category, monthlyLimit: number) =>
    request("/budgets", { method: "PUT", body: JSON.stringify({ category, monthlyLimit }) }),
};

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
