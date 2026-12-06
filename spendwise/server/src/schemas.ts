import { z } from "zod";

export const CATEGORIES = [
  "food", "transport", "rent", "utilities", "shopping", "health", "entertainment", "education", "other",
] as const;

export const registerSchema = z.object({
  email: z.string().email().transform((e) => e.toLowerCase()),
  name: z.string().min(1).max(80),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().email().transform((e) => e.toLowerCase()),
  password: z.string().min(1),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

export const expenseSchema = z.object({
  // money is stored as integer cents to avoid floating-point rounding errors
  amount: z.number().positive().max(10_000_000).transform((a) => Math.round(a * 100)),
  category: z.enum(CATEGORIES),
  note: z.string().max(200).default(""),
  spentOn: isoDate,
});

export const expenseQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  category: z.enum(CATEGORIES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const budgetSchema = z.object({
  category: z.enum(CATEGORIES),
  monthlyLimit: z.number().positive().transform((a) => Math.round(a * 100)),
});
