import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";

export const STAGES = ["wishlist", "applied", "assessment", "interview", "offer", "rejected"] as const;
export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);

export const companyKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|technologies|technology|labs)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const optionalText = z.string().trim().max(2000).optional().nullable();

const createSchema = z.object({
  company: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(160),
  stage: z.enum(STAGES).default("applied"),
  source: optionalText,
  link: z.url().optional().nullable().or(z.literal("")),
  notes: z.string().max(5000).default(""),
  resumeId: z.number().int().positive().optional().nullable(),
  appliedOn: z.iso.date().optional().nullable(),
  deadlineAt: z.iso.datetime({ offset: true }).optional().nullable(),
  // set true to knowingly apply to a company that is already on the board
  allowRepeat: z.boolean().default(false),
});

const COLUMNS = `id, company, role, stage, source, link, notes, resume_id AS "resumeId",
  to_char(applied_on, 'YYYY-MM-DD') AS "appliedOn", deadline_at AS "deadlineAt", position,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

applicationsRouter.get("/", async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT ${COLUMNS} FROM applications WHERE user_id = $1 ORDER BY stage, position, id`,
    [req.userId],
  );
  res.json({ applications: rows });
});

// Deadlines in the next N hours (default 72), plus anything already overdue in an active stage.
applicationsRouter.get("/due", async (req: AuthedRequest, res) => {
  const hours = Math.min(Number(req.query.hours) || 72, 24 * 30);
  const rows = await query(
    `SELECT ${COLUMNS}, deadline_at < now() AS overdue FROM applications
     WHERE user_id = $1 AND deadline_at IS NOT NULL
       AND stage NOT IN ('offer','rejected')
       AND deadline_at < now() + make_interval(hours => $2)
     ORDER BY deadline_at`,
    [req.userId, hours],
  );
  res.json({ applications: rows });
});

applicationsRouter.post("/", async (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const a = parsed.data;
  const key = companyKey(a.company);

  // The rule I wish I'd had: one application per company, unless you say otherwise.
  if (!a.allowRepeat) {
    const [existing] = await query(
      `SELECT ${COLUMNS} FROM applications WHERE user_id = $1 AND company_key = $2 LIMIT 1`,
      [req.userId, key],
    );
    if (existing) {
      return res.status(409).json({
        error: `You already have an application at ${existing.company} (${existing.role}).`,
        existing,
      });
    }
  }

  if (a.resumeId) {
    const own = await query("SELECT 1 FROM resumes WHERE id = $1 AND user_id = $2", [a.resumeId, req.userId]);
    if (!own.length) return res.status(400).json({ error: "Unknown résumé" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO applications
         (user_id, company, company_key, role, stage, source, link, notes, resume_id, applied_on, deadline_at, position)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
         (SELECT COALESCE(MAX(position), -1) + 1 FROM applications WHERE user_id = $1 AND stage = $5))
       RETURNING ${COLUMNS}`,
      [
        req.userId, a.company, key, a.role, a.stage, a.source ?? null, a.link || null, a.notes,
        a.resumeId ?? null, a.appliedOn ?? (a.stage === "wishlist" ? null : new Date().toISOString().slice(0, 10)),
        a.deadlineAt ?? null,
      ],
    );
    await client.query("INSERT INTO stage_events (application_id, from_stage, to_stage) VALUES ($1, NULL, $2)", [
      rows[0].id, a.stage,
    ]);
    await client.query("COMMIT");
    res.status(201).json({ application: rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

const updateSchema = createSchema.omit({ allowRepeat: true }).partial().extend({
  position: z.number().int().min(0).optional(),
});

applicationsRouter.patch("/:id", async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const u = parsed.data;

  const [current] = await query("SELECT stage FROM applications WHERE id = $1 AND user_id = $2", [id, req.userId]);
  if (!current) return res.status(404).json({ error: "Application not found" });

  if (u.resumeId) {
    const own = await query("SELECT 1 FROM resumes WHERE id = $1 AND user_id = $2", [u.resumeId, req.userId]);
    if (!own.length) return res.status(400).json({ error: "Unknown résumé" });
  }

  // Build "SET col = $n" only for the fields that were sent.
  const map: Record<string, string> = {
    company: "company", role: "role", stage: "stage", source: "source", link: "link", notes: "notes",
    resumeId: "resume_id", appliedOn: "applied_on", deadlineAt: "deadline_at", position: "position",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [field, column] of Object.entries(map)) {
    if (field in u) {
      const value = (u as Record<string, unknown>)[field];
      values.push(field === "link" && value === "" ? null : value);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (u.company) {
    values.push(companyKey(u.company));
    sets.push(`company_key = $${values.length}`);
  }
  if (!sets.length) return res.status(400).json({ error: "Nothing to update" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    values.push(id, req.userId);
    const { rows } = await client.query(
      `UPDATE applications SET ${sets.join(", ")}, updated_at = now()
       WHERE id = $${values.length - 1} AND user_id = $${values.length} RETURNING ${COLUMNS}`,
      values,
    );
    if (u.stage && u.stage !== current.stage) {
      await client.query("INSERT INTO stage_events (application_id, from_stage, to_stage) VALUES ($1, $2, $3)", [
        id, current.stage, u.stage,
      ]);
    }
    await client.query("COMMIT");
    res.json({ application: rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

applicationsRouter.delete("/:id", async (req: AuthedRequest, res) => {
  const rows = await query("DELETE FROM applications WHERE id = $1 AND user_id = $2 RETURNING id", [
    Number(req.params.id), req.userId,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Application not found" });
  res.status(204).end();
});
