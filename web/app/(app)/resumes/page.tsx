"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useRefreshAll, useResumes } from "@/lib/hooks";

export default function ResumesPage() {
  const { data: resumes = [] } = useResumes();
  const refresh = useRefreshAll();
  const [error, setError] = useState("");

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form));
    setError("");
    try {
      await api("/resumes", { method: "POST", body: { label: f.label, url: f.url || null } });
      form.reset();
      refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: number) {
    await api(`/resumes/${id}`, { method: "DELETE" });
    refresh();
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Résumé versions</h1>
        <p className="mt-1 text-sm text-stone-500">
          Name each version you send out, then pick it when you add an application. The dashboard shows which
          version gets replies.
        </p>
      </div>

      <form onSubmit={add} className="card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-40 flex-1 text-sm">
          Name
          <input name="label" required placeholder="AI Engineer v2" className="input mt-1" />
        </label>
        <label className="min-w-48 flex-[2] text-sm">
          Link (optional)
          <input name="url" type="url" placeholder="https://drive.google.com/…" className="input mt-1" />
        </label>
        <button className="btn-primary">Add</button>
        {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
      </form>

      <ul className="card divide-y divide-stone-100">
        {resumes.length === 0 && <li className="p-4 text-sm text-stone-500">No versions yet.</li>}
        {resumes.map((r) => (
          <li key={r.id} className="flex items-center gap-3 p-4 text-sm">
            <div>
              <p className="font-medium">
                {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="hover:underline">{r.label}</a> : r.label}
              </p>
              <p className="text-stone-500">Used for {r.usedCount} application{r.usedCount === 1 ? "" : "s"}</p>
            </div>
            <button onClick={() => remove(r.id)} className="ml-auto text-red-600 hover:underline">Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
