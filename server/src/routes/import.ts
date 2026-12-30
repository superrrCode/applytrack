import { Router } from "express";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";
import { companyKey } from "./applications.js";

export const importRouter = Router();
importRouter.use(requireAuth);

// Accepts the CSV you get from "File > Download > CSV" in Google Sheets or Excel.
const HEADERS: Record<string, string[]> = {
  company: ["company", "company name", "employer"],
  role: ["role", "title", "position", "job title"],
  stage: ["status", "stage"],
  appliedOn: ["date", "applied on", "applied", "date applied"],
  link: ["link", "url", "job link"],
  notes: ["notes", "note", "comments"],
  source: ["source", "platform", "site"],
};

const STAGE_WORDS: [RegExp, string][] = [
  [/offer/i, "offer"],
  [/interview|shortlist/i, "interview"],
  [/assess|test|take.?home|assignment/i, "assessment"],
  [/reject|closed|declin|not selected/i, "rejected"],
  [/to apply|wish|saved|later/i, "wishlist"],
];

export function toStage(status = "") {
  for (const [pattern, stage] of STAGE_WORDS) if (pattern.test(status)) return stage;
  return "applied";
}

// Handles 12/23/2026, 2026-12-23 and 23 Dec 2026. Returns null when it can't tell.
export function toDate(value = ""): string | null {
  const v = value.trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

const bodySchema = z.object({
  csv: z.string().min(1).max(5_000_000),
  keepRepeats: z.boolean().default(false),
});

importRouter.post("/", async (req: AuthedRequest, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Paste or upload a CSV file" });

  let records: Record<string, string>[];
  try {
    records = parse(parsed.data.csv, { columns: true, skip_empty_lines: true, trim: true, bom: true });
  } catch {
    return res.status(400).json({ error: "That file isn't valid CSV" });
  }
  if (!records.length) return res.status(400).json({ error: "The CSV has no rows" });
  if (records.length > 5000) return res.status(400).json({ error: "Import up to 5,000 rows at a time" });

  // Work out which CSV column is which.
  const columns = Object.keys(records[0]);
  const pick: Record<string, string | undefined> = {};
  for (const [field, names] of Object.entries(HEADERS)) {
    pick[field] = columns.find((c) => names.includes(c.toLowerCase()));
  }
  if (!pick.company || !pick.role) {
    return res.status(400).json({ error: "The CSV needs a Company column and a Role (or Title) column" });
  }

  const client = await pool.connect();
  let imported = 0;
  let repeats = 0;
  let blank = 0;
  try {
    await client.query("BEGIN");
    const seen = new Set(
      (await client.query("SELECT company_key FROM applications WHERE user_id = $1", [req.userId])).rows.map(
        (r) => r.company_key,
      ),
    );
    for (const row of records) {
      const company = row[pick.company!]?.trim();
      const role = row[pick.role!]?.trim();
      if (!company || !role) {
        blank++;
        continue;
      }
      const key = companyKey(company);
      if (seen.has(key) && !parsed.data.keepRepeats) {
        repeats++;
        continue;
      }
      seen.add(key);
      const stage = toStage(pick.stage ? row[pick.stage] : "");
      const link = pick.link && /^https?:\/\//.test(row[pick.link] ?? "") ? row[pick.link] : null;
      const { rows } = await client.query(
        `INSERT INTO applications (user_id, company, company_key, role, stage, source, link, notes, applied_on, position)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          req.userId, company.slice(0, 120), key, role.slice(0, 160), stage,
          pick.source ? row[pick.source] || null : null, link,
          (pick.notes ? row[pick.notes] ?? "" : "").slice(0, 5000),
          pick.appliedOn ? toDate(row[pick.appliedOn]) : null, imported,
        ],
      );
      await client.query("INSERT INTO stage_events (application_id, from_stage, to_stage) VALUES ($1, NULL, $2)", [
        rows[0].id, stage,
      ]);
      imported++;
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  res.json({ imported, skippedRepeats: repeats, skippedBlank: blank });
});
