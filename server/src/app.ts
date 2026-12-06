import bcrypt from "bcryptjs";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import type { DB } from "./db.js";
import { budgetSchema, expenseQuerySchema, expenseSchema, loginSchema, registerSchema } from "./schemas.js";

type AuthedRequest = Request & { userId?: number };

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface ExpenseRow {
  id: number;
  amount_cents: number;
  category: string;
  note: string;
  spent_on: string;
}

const toExpense = (r: ExpenseRow) => ({
  id: r.id,
  amount: r.amount_cents / 100,
  category: r.category,
  note: r.note,
  spentOn: r.spent_on,
});

export function createApp(db: DB, jwtSecret = process.env.JWT_SECRET ?? "dev-only-secret-change-me") {
  const app = express();
  app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173" }));
  app.use(express.json({ limit: "100kb" }));

  const signToken = (userId: number) => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: "7d" });

  const auth = (req: AuthedRequest, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      const payload = jwt.verify(token, jwtSecret) as jwt.JwtPayload;
      req.userId = Number(payload.sub);
      next();
    } catch {
      next(new HttpError(401, "Not authenticated"));
    }
  };

  // ---- auth ----------------------------------------------------------------
  app.post("/api/auth/register", (req, res) => {
    const { email, name, password } = registerSchema.parse(req.body);
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
      throw new HttpError(409, "Email already registered");
    }
    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)").run(email, name, hash);
    const id = Number(result.lastInsertRowid);
    res.status(201).json({ token: signToken(id), user: { id, email, name } });
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = db.prepare("SELECT id, name, password_hash FROM users WHERE email = ?").get(email) as
      | { id: number; name: string; password_hash: string }
      | undefined;
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      throw new HttpError(401, "Incorrect email or password");
    }
    res.json({ token: signToken(user.id), user: { id: user.id, email, name: user.name } });
  });

  // ---- expenses ------------------------------------------------------------
  app.get("/api/expenses", auth, (req: AuthedRequest, res) => {
    const q = expenseQuerySchema.parse(req.query);
    const where = ["user_id = ?"];
    const params: (string | number)[] = [req.userId!];
    if (q.month) {
      where.push("substr(spent_on, 1, 7) = ?");
      params.push(q.month);
    }
    if (q.category) {
      where.push("category = ?");
      params.push(q.category);
    }
    const clause = where.join(" AND ");
    const total = (db.prepare(`SELECT COUNT(*) AS n FROM expenses WHERE ${clause}`).get(...params) as { n: number }).n;
    const rows = db
      .prepare(`SELECT * FROM expenses WHERE ${clause} ORDER BY spent_on DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, q.limit, q.offset) as unknown as ExpenseRow[];
    res.json({ items: rows.map(toExpense), total });
  });

  app.post("/api/expenses", auth, (req: AuthedRequest, res) => {
    const e = expenseSchema.parse(req.body);
    const r = db
      .prepare("INSERT INTO expenses (user_id, amount_cents, category, note, spent_on) VALUES (?, ?, ?, ?, ?)")
      .run(req.userId!, e.amount, e.category, e.note, e.spentOn);
    const row = db.prepare("SELECT * FROM expenses WHERE id = ?").get(r.lastInsertRowid) as unknown as ExpenseRow;
    res.status(201).json(toExpense(row));
  });

  app.put("/api/expenses/:id", auth, (req: AuthedRequest, res) => {
    const e = expenseSchema.parse(req.body);
    const r = db
      .prepare("UPDATE expenses SET amount_cents=?, category=?, note=?, spent_on=? WHERE id=? AND user_id=?")
      .run(e.amount, e.category, e.note, e.spentOn, Number(req.params.id), req.userId!);
    if (r.changes === 0) throw new HttpError(404, "Expense not found");
    const row = db.prepare("SELECT * FROM expenses WHERE id = ?").get(Number(req.params.id)) as unknown as ExpenseRow;
    res.json(toExpense(row));
  });

  app.delete("/api/expenses/:id", auth, (req: AuthedRequest, res) => {
    const r = db.prepare("DELETE FROM expenses WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.userId!);
    if (r.changes === 0) throw new HttpError(404, "Expense not found");
    res.status(204).end();
  });

  // ---- budgets & summary ---------------------------------------------------
  app.put("/api/budgets", auth, (req: AuthedRequest, res) => {
    const b = budgetSchema.parse(req.body);
    db.prepare(
      `INSERT INTO budgets (user_id, category, monthly_limit_cents) VALUES (?, ?, ?)
       ON CONFLICT(user_id, category) DO UPDATE SET monthly_limit_cents = excluded.monthly_limit_cents`,
    ).run(req.userId!, b.category, b.monthlyLimit);
    res.json({ category: b.category, monthlyLimit: b.monthlyLimit / 100 });
  });

  app.get("/api/summary", auth, (req: AuthedRequest, res) => {
    const month = String(req.query.month ?? new Date().toISOString().slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, "month must be YYYY-MM");
    const rows = db
      .prepare(
        `SELECT e.category, SUM(e.amount_cents) AS spent, b.monthly_limit_cents AS budget
         FROM expenses e
         LEFT JOIN budgets b ON b.user_id = e.user_id AND b.category = e.category
         WHERE e.user_id = ? AND substr(e.spent_on, 1, 7) = ?
         GROUP BY e.category ORDER BY spent DESC`,
      )
      .all(req.userId!, month) as { category: string; spent: number; budget: number | null }[];
    const daily = db
      .prepare(
        `SELECT spent_on AS day, SUM(amount_cents) AS spent FROM expenses
         WHERE user_id = ? AND substr(spent_on, 1, 7) = ? GROUP BY spent_on ORDER BY spent_on`,
      )
      .all(req.userId!, month) as { day: string; spent: number }[];
    const byCategory = rows.map((r) => ({
      category: r.category,
      spent: r.spent / 100,
      budget: r.budget === null ? null : r.budget / 100,
      overBudget: r.budget !== null && r.spent > r.budget,
    }));
    res.json({
      month,
      total: rows.reduce((s, r) => s + r.spent, 0) / 100,
      byCategory,
      daily: daily.map((d) => ({ day: d.day, spent: d.spent / 100 })),
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // ---- errors --------------------------------------------------------------
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      res.status(422).json({ error: "Validation failed", issues: err.issues.map((i) => ({ path: i.path, message: i.message })) });
    } else if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
    } else {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return app;
}
