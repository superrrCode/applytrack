import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db.js";
import { COOKIE, requireAuth, setSessionCookie, signSession, type AuthedRequest } from "../auth.js";

export const authRouter = Router();

// Slows down password guessing: at most 20 sign-in attempts per 15 minutes per IP.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || (process.env.NODE_ENV === "test" ? 1000 : 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please wait 15 minutes and try again." },
});

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

authRouter.post("/register", limiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { name, email, password } = parsed.data;

  const existing = await query("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.length) return res.status(409).json({ error: "An account with this email already exists" });

  const hash = await bcrypt.hash(password, 12);
  const [user] = await query<{ id: number; name: string; email: string }>(
    "INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, name, email",
    [email, hash, name],
  );
  setSessionCookie(res, signSession(user.id));
  res.status(201).json({ user });
});

const loginSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(1),
});

authRouter.post("/login", limiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your email and password" });
  const { email, password } = parsed.data;

  const [user] = await query<{ id: number; name: string; email: string; password_hash: string }>(
    "SELECT id, name, email, password_hash FROM users WHERE email = $1",
    [email],
  );
  // Same message for "no such user" and "wrong password", so the form can't be used to find accounts.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Wrong email or password" });
  }
  setSessionCookie(res, signSession(user.id));
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const [user] = await query("SELECT id, name, email FROM users WHERE id = $1", [req.userId]);
  if (!user) return res.status(401).json({ error: "Not signed in" });
  res.json({ user });
});
