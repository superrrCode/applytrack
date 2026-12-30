import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

const SECRET = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
export const COOKIE = "applytrack_session";

export interface AuthedRequest extends Request {
  userId?: number;
}

export function signSession(userId: number) {
  return jwt.sign({ sub: String(userId) }, SECRET, { expiresIn: "7d" });
}

// The session token lives in an httpOnly cookie, so page JavaScript can never read it.
export function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: "Not signed in" });
  try {
    const payload = jwt.verify(token, SECRET) as { sub: string };
    req.userId = Number(payload.sub);
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please sign in again" });
  }
}
