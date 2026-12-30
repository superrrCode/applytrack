import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";

export const resumesRouter = Router();
resumesRouter.use(requireAuth);

resumesRouter.get("/", async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT r.id, r.label, r.url, COUNT(a.id)::int AS "usedCount"
     FROM resumes r LEFT JOIN applications a ON a.resume_id = r.id
     WHERE r.user_id = $1 GROUP BY r.id ORDER BY r.created_at`,
    [req.userId],
  );
  res.json({ resumes: rows });
});

const schema = z.object({
  label: z.string().trim().min(1).max(80),
  url: z.url().optional().nullable().or(z.literal("")),
});

resumesRouter.post("/", async (req: AuthedRequest, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  try {
    const [row] = await query(
      `INSERT INTO resumes (user_id, label, url) VALUES ($1, $2, $3) RETURNING id, label, url`,
      [req.userId, parsed.data.label, parsed.data.url || null],
    );
    res.status(201).json({ resume: { ...row, usedCount: 0 } });
  } catch (err: any) {
    if (err.code === "23505") return res.status(409).json({ error: "You already have a résumé with that name" });
    throw err;
  }
});

resumesRouter.delete("/:id", async (req: AuthedRequest, res) => {
  const rows = await query("DELETE FROM resumes WHERE id = $1 AND user_id = $2 RETURNING id", [
    Number(req.params.id), req.userId,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Résumé not found" });
  res.status(204).end();
});
