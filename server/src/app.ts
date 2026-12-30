import express, { type NextFunction, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import path from "node:path";
import { existsSync } from "node:fs";
import { authRouter } from "./routes/auth.js";
import { applicationsRouter } from "./routes/applications.js";
import { resumesRouter } from "./routes/resumes.js";
import { statsRouter } from "./routes/stats.js";
import { importRouter } from "./routes/import.js";

export function createApp() {
  const app = express();
  app.use(helmet());
  // Only needed when the frontend runs on a different origin (e.g. Vercel + Render).
  if (process.env.WEB_ORIGIN) app.use(cors({ origin: process.env.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "6mb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api/applications", applicationsRouter);
  app.use("/api/resumes", resumesRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/import", importRouter);

  // In production one server also hosts the built React app.
  const webDist = path.resolve(process.cwd(), "../web/dist");
  if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  }

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));
  // Express 5 sends errors from async handlers here, so no try/catch is needed in every route.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side" });
  });
  return app;
}
