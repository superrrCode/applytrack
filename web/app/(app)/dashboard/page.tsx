"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { STAGES, STAGE_LABEL, type Breakdown } from "@/lib/api";
import { useStats } from "@/lib/hooks";

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

function BreakdownTable({ title, rows, name }: { title: string; rows: (Breakdown & Record<string, any>)[]; name: string }) {
  return (
    <div className="card p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">No data yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr>
              <th className="pb-2 font-medium">{name}</th>
              <th className="pb-2 text-right font-medium">Sent</th>
              <th className="pb-2 text-right font-medium">Replies</th>
              <th className="pb-2 text-right font-medium">Rate</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r) => (
              <tr key={r[name.toLowerCase()]} className="border-t border-stone-100">
                <td className="py-1.5">{r[name.toLowerCase()]}</td>
                <td className="py-1.5 text-right">{r.sent}</td>
                <td className="py-1.5 text-right">{r.responded}</td>
                <td className="py-1.5 text-right">{r.rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { data: s, isLoading } = useStats();
  if (isLoading || !s) return <p className="text-stone-500">Loading…</p>;

  const max = Math.max(1, ...STAGES.map((st) => s.byStage[st] ?? 0));
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Metric label="Applications sent" value={s.sent} />
        <Metric label="Got a reply" value={s.responded} hint="Reached assessment or later" />
        <Metric label="Response rate" value={`${s.responseRate}%`} />
        <Metric label="Interviews" value={s.interviews} />
        <Metric
          label="Missed deadlines"
          value={s.missedDeadlines}
          hint={s.missedDeadlines ? "Deadlines that passed while still waiting on you" : "None, nice"}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold">Where your applications are now</h2>
          <div className="space-y-2">
            {STAGES.map((st) => (
              <div key={st} className="flex items-center gap-3 text-sm">
                <span className="w-24 text-stone-600">{STAGE_LABEL[st]}</span>
                <div className="h-5 flex-1 rounded bg-stone-100">
                  <div
                    className={`h-5 rounded ${st === "rejected" ? "bg-stone-300" : "bg-brand-500"}`}
                    style={{ width: `${((s.byStage[st] ?? 0) / max) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right tabular-nums">{s.byStage[st] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold">Applications per week</h2>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.weekly}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="week" tickFormatter={(w) => w.slice(5)} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} width={32} />
                <Tooltip cursor={{ fill: "#f5f5f4" }} />
                <Bar dataKey="sent" name="Sent" fill="#2f7d6d" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <BreakdownTable title="Which job sites reply" rows={s.bySource} name="Source" />
        <BreakdownTable title="Which résumé works" rows={s.byResume} name="Resume" />
      </div>
    </div>
  );
}
