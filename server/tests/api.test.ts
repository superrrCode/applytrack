import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { companyKey } from "../src/routes/applications.js";
import { toDate, toStage } from "../src/routes/import.js";

const app = createApp();

async function signUp(email = "queen@example.com") {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").send({ name: "Queen", email, password: "correct-horse-1" });
  expect(res.status).toBe(201);
  return agent;
}

describe("auth", () => {
  it("registers, keeps the session in an httpOnly cookie and signs in again", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Queen", email: "Q@Example.com", password: "correct-horse-1" });
    expect(res.status).toBe(201);
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/);
    expect(res.body.user.email).toBe("q@example.com");

    const login = await request(app).post("/api/auth/login").send({ email: "q@example.com", password: "correct-horse-1" });
    expect(login.status).toBe(200);
  });

  it("rejects a wrong password with the same message as an unknown email", async () => {
    await signUp();
    const wrong = await request(app).post("/api/auth/login").send({ email: "queen@example.com", password: "nope-nope" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "nobody@example.com", password: "nope-nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.body.error).toBe(wrong.body.error);
  });

  it("refuses short passwords and duplicate emails", async () => {
    expect((await request(app).post("/api/auth/register").send({ name: "A", email: "a@b.co", password: "short" })).status).toBe(400);
    await signUp("dup@example.com");
    const again = await request(app).post("/api/auth/register").send({ name: "B", email: "dup@example.com", password: "long-enough-1" });
    expect(again.status).toBe(409);
  });

  it("blocks the API without a session", async () => {
    expect((await request(app).get("/api/applications")).status).toBe(401);
  });
});

describe("applications", () => {
  it("creates an application and blocks a second one at the same company", async () => {
    const agent = await signUp();
    const first = await agent.post("/api/applications").send({ company: "Acme Technologies Pvt Ltd", role: "AI Engineer" });
    expect(first.status).toBe(201);

    const repeat = await agent.post("/api/applications").send({ company: "ACME", role: "Frontend Intern" });
    expect(repeat.status).toBe(409);
    expect(repeat.body.existing.role).toBe("AI Engineer");

    const allowed = await agent.post("/api/applications").send({ company: "acme", role: "Frontend Intern", allowRepeat: true });
    expect(allowed.status).toBe(201);
  });

  it("logs every stage change so the funnel is accurate", async () => {
    const agent = await signUp();
    const { body } = await agent.post("/api/applications").send({ company: "Globex", role: "SDE Intern" });
    await agent.patch(`/api/applications/${body.application.id}`).send({ stage: "assessment" });
    await agent.patch(`/api/applications/${body.application.id}`).send({ stage: "rejected" });

    const stats = await agent.get("/api/stats");
    expect(stats.body.sent).toBe(1);
    // It reached the assessment stage, so it counts as a response even though it was later rejected.
    expect(stats.body.responded).toBe(1);
    expect(stats.body.responseRate).toBe(100);
    expect(stats.body.byStage.rejected).toBe(1);
  });

  it("lists upcoming and overdue deadlines, but not closed applications", async () => {
    const agent = await signUp();
    const soon = new Date(Date.now() + 5 * 3600_000).toISOString();
    const past = new Date(Date.now() - 2 * 3600_000).toISOString();
    await agent.post("/api/applications").send({ company: "Initech", role: "QA", stage: "assessment", deadlineAt: soon });
    await agent.post("/api/applications").send({ company: "Umbrella", role: "Dev", stage: "applied", deadlineAt: past });
    await agent.post("/api/applications").send({ company: "Hooli", role: "Dev", stage: "rejected", deadlineAt: soon });

    const due = await agent.get("/api/applications/due");
    expect(due.body.applications.map((a: any) => a.company)).toEqual(["Umbrella", "Initech"]);
    expect(due.body.applications[0].overdue).toBe(true);
  });

  it("never shows or changes another user's applications", async () => {
    const alice = await signUp("alice@example.com");
    const bob = await signUp("bob@example.com");
    const { body } = await alice.post("/api/applications").send({ company: "Secret Co", role: "Engineer" });

    expect((await bob.get("/api/applications")).body.applications).toHaveLength(0);
    expect((await bob.patch(`/api/applications/${body.application.id}`).send({ stage: "offer" })).status).toBe(404);
    expect((await bob.delete(`/api/applications/${body.application.id}`)).status).toBe(404);
    // Bob can also apply to Secret Co: the one-per-company rule is per user.
    expect((await bob.post("/api/applications").send({ company: "Secret Co", role: "Engineer" })).status).toBe(201);
  });

  it("rejects bad input", async () => {
    const agent = await signUp();
    expect((await agent.post("/api/applications").send({ company: "", role: "x" })).status).toBe(400);
    expect((await agent.post("/api/applications").send({ company: "A", role: "B", stage: "hired" })).status).toBe(400);
  });
});

describe("résumé versions", () => {
  it("tracks which résumé went to which job and its response rate", async () => {
    const agent = await signUp();
    const ai = (await agent.post("/api/resumes").send({ label: "AI Engineer v2" })).body.resume;
    const sw = (await agent.post("/api/resumes").send({ label: "Software Engineer v1" })).body.resume;
    const a = (await agent.post("/api/applications").send({ company: "A", role: "AI", resumeId: ai.id })).body.application;
    await agent.post("/api/applications").send({ company: "B", role: "AI", resumeId: ai.id });
    await agent.post("/api/applications").send({ company: "C", role: "Web", resumeId: sw.id });
    await agent.patch(`/api/applications/${a.id}`).send({ stage: "interview" });

    const byResume = (await agent.get("/api/stats")).body.byResume;
    expect(byResume.find((r: any) => r.resume === "AI Engineer v2")).toMatchObject({ sent: 2, responded: 1, rate: 50 });
    expect((await agent.post("/api/resumes").send({ label: "AI Engineer v2" })).status).toBe(409);
  });

  it("won't attach another user's résumé", async () => {
    const alice = await signUp("alice@example.com");
    const bob = await signUp("bob@example.com");
    const r = (await alice.post("/api/resumes").send({ label: "Mine" })).body.resume;
    expect((await bob.post("/api/applications").send({ company: "X", role: "Y", resumeId: r.id })).status).toBe(400);
  });
});

describe("CSV import", () => {
  it("imports a Google Sheets export, maps statuses and skips repeat companies", async () => {
    const agent = await signUp();
    const csv = [
      "Company,Role,Status,Date,Link,Notes",
      "Acme,AI Engineer,Applied,12/23/2026,https://acme.com/jobs/1,via Wellfound",
      "Acme,Frontend Intern,Applied,12/23/2026,,",
      "Globex,SDE,Interview,2026-12-20,,shortlisted",
      "Initech,QA,Closed,,,",
      ",Missing company,Applied,,,",
    ].join("\n");
    const res = await agent.post("/api/import").send({ csv });
    expect(res.body).toEqual({ imported: 3, skippedRepeats: 1, skippedBlank: 1 });

    const apps = (await agent.get("/api/applications")).body.applications;
    const globex = apps.find((a: any) => a.company === "Globex");
    expect(globex.stage).toBe("interview");
    expect(apps.find((a: any) => a.company === "Acme").appliedOn).toBe("2026-12-23");
  });

  it("explains what's wrong with a CSV it can't use", async () => {
    const agent = await signUp();
    const res = await agent.post("/api/import").send({ csv: "Name,Email\nA,b@c.com" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Company column/);
  });
});

describe("helpers", () => {
  it("normalises company names", () => {
    expect(companyKey("Acme Technologies Pvt. Ltd.")).toBe("acme");
    expect(companyKey("  micro1  ")).toBe("micro1");
  });
  it("maps tracker statuses and dates", () => {
    expect(toStage("Closed")).toBe("rejected");
    expect(toStage("To apply")).toBe("wishlist");
    expect(toStage("Take-home sent")).toBe("assessment");
    expect(toDate("12/3/2026")).toBe("2026-12-03");
    expect(toDate("")).toBeNull();
  });
});

