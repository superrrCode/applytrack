export const STAGES = ["wishlist", "applied", "assessment", "interview", "offer", "rejected"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Application {
  id: number;
  company: string;
  role: string;
  stage: Stage;
  source: string | null;
  link: string | null;
  notes: string;
  resumeId: number | null;
  appliedOn: string | null;
  deadlineAt: string | null;
  position: number;
  overdue?: boolean;
}

export interface Resume {
  id: number;
  label: string;
  url: string | null;
  usedCount: number;
}

export interface Breakdown {
  sent: number;
  responded: number;
  rate: number;
}

export interface Stats {
  byStage: Partial<Record<Stage, number>>;
  sent: number;
  responded: number;
  interviews: number;
  offers: number;
  responseRate: number;
  missedDeadlines: number;
  bySource: (Breakdown & { source: string })[];
  byResume: (Breakdown & { resume: string })[];
  weekly: { week: string; sent: number }[];
}

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, message: string, body: any) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

// Small fetch wrapper: sends cookies, parses JSON and turns error responses into ApiError.
// Calls go to /api on this same site; next.config.ts forwards them to the Express server.
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Request failed", data);
  return data as T;
}
