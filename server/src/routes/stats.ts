import { Router } from "express";
import { query } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";

export const statsRouter = Router();
statsRouter.use(requireAuth);

// "Got a response" = the application ever reached assessment, interview or offer.
const REACHED = `EXISTS (SELECT 1 FROM stage_events e WHERE e.application_id = a.id
                 AND e.to_stage IN ('assessment','interview','offer'))`;

statsRouter.get("/", async (req: AuthedRequest, res) => {
  const uid = req.userId;

  const [byStage, totals, bySource, byResume, weekly, missed] = await Promise.all([
    query(`SELECT stage, COUNT(*)::int AS count FROM applications WHERE user_id = $1 GROUP BY stage`, [uid]),
    query(
      `SELECT COUNT(*) FILTER (WHERE a.stage <> 'wishlist')::int AS sent,
              COUNT(*) FILTER (WHERE ${REACHED})::int AS responded,
              COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM stage_events e WHERE e.application_id = a.id
                 AND e.to_stage IN ('interview','offer')))::int AS interviews,
              COUNT(*) FILTER (WHERE a.stage = 'offer')::int AS offers
       FROM applications a WHERE a.user_id = $1`,
      [uid],
    ),
    query(
      `SELECT COALESCE(NULLIF(a.source, ''), 'Unknown') AS source, COUNT(*)::int AS sent,
              COUNT(*) FILTER (WHERE ${REACHED})::int AS responded
       FROM applications a WHERE a.user_id = $1 AND a.stage <> 'wishlist'
       GROUP BY 1 ORDER BY sent DESC LIMIT 10`,
      [uid],
    ),
    query(
      `SELECT COALESCE(r.label, 'Not recorded') AS resume, COUNT(*)::int AS sent,
              COUNT(*) FILTER (WHERE ${REACHED})::int AS responded
       FROM applications a LEFT JOIN resumes r ON r.id = a.resume_id
       WHERE a.user_id = $1 AND a.stage <> 'wishlist'
       GROUP BY 1 ORDER BY sent DESC`,
      [uid],
    ),
    query(
      `SELECT to_char(date_trunc('week', applied_on), 'YYYY-MM-DD') AS week, COUNT(*)::int AS sent
       FROM applications WHERE user_id = $1 AND applied_on IS NOT NULL
         AND applied_on > now() - interval '12 weeks'
       GROUP BY 1 ORDER BY 1`,
      [uid],
    ),
    // Deadlines that passed while the application was still waiting on you.
    query(
      `SELECT COUNT(*)::int AS count FROM applications
       WHERE user_id = $1 AND deadline_at < now() AND stage IN ('applied','assessment')`,
      [uid],
    ),
  ]);

  const t = totals[0];
  const rate = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  res.json({
    byStage: Object.fromEntries(byStage.map((r) => [r.stage, r.count])),
    sent: t.sent,
    responded: t.responded,
    interviews: t.interviews,
    offers: t.offers,
    responseRate: rate(t.responded, t.sent),
    missedDeadlines: missed[0].count,
    bySource: bySource.map((r) => ({ ...r, rate: rate(r.responded, r.sent) })),
    byResume: byResume.map((r) => ({ ...r, rate: rate(r.responded, r.sent) })),
    weekly,
  });
});
