import { afterAll, beforeAll, beforeEach } from "vitest";
import { pool } from "../src/db.js";
import { migrate } from "../src/migrate.js";

beforeAll(async () => {
  await migrate();
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, resumes, applications, stage_events RESTART IDENTITY CASCADE");
});

afterAll(async () => {
  await pool.end();
});
