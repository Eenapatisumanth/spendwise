import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { openDb } from "../src/db.js";

let app: ReturnType<typeof createApp>;

async function signup(email = "ada@example.com") {
  const res = await request(app).post("/api/auth/register").send({ email, name: "Ada", password: "password123" });
  return { Authorization: `Bearer ${res.body.token}` };
}

beforeEach(() => {
  app = createApp(openDb(":memory:"), "test-secret");
});

describe("auth", () => {
  it("registers, rejects duplicates and logs in", async () => {
    await signup();
    const dup = await request(app).post("/api/auth/register").send({ email: "ADA@example.com", name: "A", password: "password123" });
    expect(dup.status).toBe(409);
    const bad = await request(app).post("/api/auth/login").send({ email: "ada@example.com", password: "nope" });
    expect(bad.status).toBe(401);
    const ok = await request(app).post("/api/auth/login").send({ email: "ada@example.com", password: "password123" });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
  });

  it("protects expense routes", async () => {
    expect((await request(app).get("/api/expenses")).status).toBe(401);
  });
});

describe("expenses", () => {
  it("creates, lists, updates and deletes", async () => {
    const h = await signup();
    const created = await request(app).post("/api/expenses").set(h)
      .send({ amount: 249.5, category: "food", note: "groceries", spentOn: "2026-11-03" });
    expect(created.status).toBe(201);
    expect(created.body.amount).toBe(249.5);

    const id = created.body.id;
    const updated = await request(app).put(`/api/expenses/${id}`).set(h)
      .send({ amount: 300, category: "food", note: "groceries + snacks", spentOn: "2026-11-03" });
    expect(updated.body.amount).toBe(300);

    const list = await request(app).get("/api/expenses?month=2026-11").set(h);
    expect(list.body.total).toBe(1);

    expect((await request(app).delete(`/api/expenses/${id}`).set(h)).status).toBe(204);
    expect((await request(app).delete(`/api/expenses/${id}`).set(h)).status).toBe(404);
  });

  it("validates input", async () => {
    const h = await signup();
    const res = await request(app).post("/api/expenses").set(h).send({ amount: -5, category: "yachts", spentOn: "yesterday" });
    expect(res.status).toBe(422);
    expect(res.body.issues.length).toBe(3);
  });

  it("stores money without floating-point drift", async () => {
    const h = await signup();
    for (const amount of [0.1, 0.2]) {
      await request(app).post("/api/expenses").set(h).send({ amount, category: "other", spentOn: "2026-11-01" });
    }
    const s = await request(app).get("/api/summary?month=2026-11").set(h);
    expect(s.body.total).toBe(0.3); // 0.1 + 0.2 would be 0.30000000000000004 as floats
  });

  it("isolates users from each other", async () => {
    const alice = await signup("alice@example.com");
    const eve = await signup("eve@example.com");
    const e = await request(app).post("/api/expenses").set(alice).send({ amount: 10, category: "food", spentOn: "2026-11-01" });
    expect((await request(app).get("/api/expenses").set(eve)).body.total).toBe(0);
    expect((await request(app).delete(`/api/expenses/${e.body.id}`).set(eve)).status).toBe(404);
  });
});

describe("summary and budgets", () => {
  it("aggregates by category and flags overspending", async () => {
    const h = await signup();
    const add = (amount: number, category: string, spentOn: string) =>
      request(app).post("/api/expenses").set(h).send({ amount, category, spentOn });
    await add(500, "food", "2026-11-01");
    await add(700, "food", "2026-11-15");
    await add(200, "transport", "2026-11-15");
    await add(999, "food", "2026-10-30"); // different month
    await request(app).put("/api/budgets").set(h).send({ category: "food", monthlyLimit: 1000 });

    const s = await request(app).get("/api/summary?month=2026-11").set(h);
    expect(s.body.total).toBe(1400);
    expect(s.body.byCategory[0]).toEqual({ category: "food", spent: 1200, budget: 1000, overBudget: true });
    expect(s.body.byCategory[1].overBudget).toBe(false);
    expect(s.body.daily).toEqual([{ day: "2026-11-01", spent: 500 }, { day: "2026-11-15", spent: 900 }]);
  });
});
