// Fills the database with a demo account so the app can be tried without typing anything.
// Sign in with demo@applytrack.dev / demo-password-1
import bcrypt from "bcryptjs";
import { pool } from "./db.js";
import { migrate } from "./migrate.js";
import { companyKey } from "./routes/applications.js";

const day = 86_400_000;
const apps: [string, string, string, string, number, number | null][] = [
  // company, role, stage, source, days ago applied, deadline in hours (null = none)
  ["Northwind Labs", "AI Engineer Intern", "interview", "Wellfound", 12, 30],
  ["Brightpath", "Full Stack Developer", "assessment", "Company site", 6, 20],
  ["Quillmark", "Junior Software Engineer", "assessment", "Internshala", 4, -5],
  ["Tidewater Health", "Backend Engineer (Node)", "applied", "LinkedIn", 3, null],
  ["Lumen Retail", "Frontend Developer", "applied", "Wellfound", 2, null],
  ["Orbitly", "Forward Deployed Engineer", "applied", "Company site", 1, 60],
  ["Kestrel AI", "Applied AI Engineer", "rejected", "Wellfound", 20, null],
  ["Parcelpoint", "SDE Intern", "rejected", "Naukri", 18, null],
  ["Fieldnote", "Product Engineer", "offer", "Referral", 25, null],
  ["Cobalt Finance", "Software Engineer", "applied", "Naukri", 9, null],
  ["Harbor & Co", "Full Stack Intern", "rejected", "Internshala", 15, null],
  ["Sparrow Labs", "AI Automation Engineer", "interview", "Referral", 10, 70],
  ["Greenline", "React Developer", "applied", "Cutshort", 5, null],
  ["Atlas Learning", "Junior Developer", "wishlist", "Company site", 0, null],
  ["Mosaic Studio", "TypeScript Engineer", "wishlist", "Wellfound", 0, null],
];

async function seed() {
  await migrate();
  await pool.query("DELETE FROM users WHERE email = 'demo@applytrack.dev'");
  const hash = await bcrypt.hash("demo-password-1", 12);
  const { rows } = await pool.query(
    "INSERT INTO users (email, password_hash, name) VALUES ('demo@applytrack.dev', $1, 'Demo User') RETURNING id",
    [hash],
  );
  const userId = rows[0].id;
  const ai = (await pool.query("INSERT INTO resumes (user_id, label) VALUES ($1, 'AI Engineer v2') RETURNING id", [userId])).rows[0].id;
  const sw = (await pool.query("INSERT INTO resumes (user_id, label) VALUES ($1, 'Software Engineer v1') RETURNING id", [userId])).rows[0].id;

  for (const [i, [company, role, stage, source, ago, deadline]] of apps.entries()) {
    const resume = stage === "wishlist" ? null : /AI|Deployed/.test(role) ? ai : sw;
    const applied = stage === "wishlist" ? null : new Date(Date.now() - ago * day).toISOString().slice(0, 10);
    const { rows } = await pool.query(
      `INSERT INTO applications (user_id, company, company_key, role, stage, source, resume_id, applied_on, deadline_at, position)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [userId, company, companyKey(company), role, stage, source, resume, applied,
        deadline === null ? null : new Date(Date.now() + deadline * 3_600_000), i],
    );
    // Record the path each application took, so the funnel numbers make sense.
    const path = { wishlist: ["wishlist"], applied: ["applied"], assessment: ["applied", "assessment"],
      interview: ["applied", "assessment", "interview"], offer: ["applied", "interview", "offer"],
      rejected: i % 2 ? ["applied", "rejected"] : ["applied", "assessment", "rejected"] }[stage]!;
    let from: string | null = null;
    for (const to of path) {
      await pool.query("INSERT INTO stage_events (application_id, from_stage, to_stage) VALUES ($1,$2,$3)", [rows[0].id, from, to]);
      from = to;
    }
  }
  console.log("Demo account ready: demo@applytrack.dev / demo-password-1");
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
