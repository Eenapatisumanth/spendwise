# SpendWise: Personal Expense Tracker

A full-stack web app for tracking daily spending, setting monthly budgets for each category, and seeing where the money goes. The frontend is **React + TypeScript (Vite)** and the backend is **Node.js + Express + TypeScript** with SQLite. Everything ships as one Docker image.

![SpendWise screenshot](spendwise/docs/screenshot.png)

## Features

- Sign up and log in with JWT authentication and bcrypt-hashed passwords
- Add and delete expenses with an amount, category, note and date
- A monthly view with a daily spending chart (hand-drawn SVG, no chart library)
- A per-category breakdown with **budgets**: a progress bar fills towards each limit and turns red with an *over budget* badge when it's exceeded
- Month picker to browse history
- Responsive layout that also works on mobile

## Tech stack and architecture

```
client/ (React 19, TypeScript, Vite)          server/ (Express 5, TypeScript, Zod, node:sqlite)
  App.tsx ── state + data loading                app.ts ── routes, auth middleware, error handler
  api.ts  ── typed fetch client  ── /api/* ──►   schemas.ts ── Zod validation (single source of truth)
  components/ AuthForm, ExpenseForm,             db.ts ── schema, indexes, constraints
              SummaryPanel (SVG chart)           SQLite: users, expenses, budgets
```

In production, Express also serves the built React app, so there is one origin, no CORS issues and a single container.

## Engineering decisions

- **Money is stored as integer cents.** Floating point can't represent 0.1 exactly, so `0.1 + 0.2` is `0.30000000000000004`. A test checks this case.
- **Zod validates every request** at the boundary. Invalid input returns `422` with a list of field-level issues, which the UI displays.
- **Authorization is enforced in SQL** (`WHERE id = ? AND user_id = ?`), so one user can never read or delete another user's data. Both cases are tested.
- **Aggregations run in the database:** the monthly summary is a single `GROUP BY` with a `LEFT JOIN` to budgets, not a loop in JavaScript.
- **The app factory takes a database** (`createApp(db)`), so tests run against a fresh in-memory database with no mocking.

## Run it

```bash
git clone https://github.com/Eenapatisumanth/spendwise.git
cd spendwise/spendwise

# development (two terminals)
npm run install:all
npm run dev:server        # API on :4000
npm run dev:client        # UI on :5173, proxies /api to :4000

# tests
npm test

# production with Docker
docker build -t spendwise . && docker run -p 4000:4000 -v spendwise-data:/data -e JWT_SECRET=$(openssl rand -hex 32) spendwise
```

Requires Node 22.13+ for the built-in `node:sqlite` module.

## API

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account and receive a token |
| POST | `/api/auth/login` | Log in and receive a token |
| GET | `/api/expenses?month=2026-12&category=food&limit=50&offset=0` | List expenses (paginated) |
| POST | `/api/expenses` | Create an expense |
| PUT | `/api/expenses/:id` | Update an expense |
| DELETE | `/api/expenses/:id` | Delete an expense |
| PUT | `/api/budgets` | Set a monthly budget for a category |
| GET | `/api/summary?month=2026-12` | Totals by category and by day, with budget status |

## Next steps

- CSV import from bank statements, with automatic categorisation
- Recurring expenses such as rent and subscriptions
- Frontend component tests with React Testing Library and Playwright end-to-end tests
