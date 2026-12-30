"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, STAGES, STAGE_LABEL, type Application } from "@/lib/api";
import { useRefreshAll, useResumes } from "@/lib/hooks";

// <input type="datetime-local"> wants local time without a zone: "2026-12-31T18:00".
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ApplicationForm({
  application,
  onClose,
}: {
  application?: Application;
  onClose: () => void;
}) {
  const { data: resumes = [] } = useResumes();
  const refresh = useRefreshAll();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [repeatOf, setRepeatOf] = useState<Application | null>(null);
  const [busy, setBusy] = useState(false);
  const editing = Boolean(application);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(form: HTMLFormElement, allowRepeat = false) {
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = {
      company: f.company,
      role: f.role,
      stage: f.stage,
      source: f.source || null,
      link: f.link || null,
      notes: f.notes,
      resumeId: f.resumeId ? Number(f.resumeId) : null,
      deadlineAt: f.deadlineAt ? new Date(f.deadlineAt).toISOString() : null,
      ...(editing ? {} : { allowRepeat }),
    };
    setBusy(true);
    setError("");
    try {
      await api(editing ? `/applications/${application!.id}` : "/applications", {
        method: editing ? "PATCH" : "POST",
        body,
      });
      refresh();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setRepeatOf(err.body.existing);
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!application) return;
    setBusy(true);
    await api(`/applications/${application.id}`, { method: "DELETE" });
    refresh();
    onClose();
  }

  const a = application;
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-full max-w-lg rounded-lg p-0 shadow-xl backdrop:bg-stone-900/40"
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          save(e.currentTarget);
        }}
        className="space-y-4 p-6"
      >
        <h2 className="text-lg font-semibold">{editing ? "Edit application" : "Add application"}</h2>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Company
            <input name="company" required defaultValue={a?.company} className="input mt-1" autoFocus />
          </label>
          <label className="text-sm">
            Role
            <input name="role" required defaultValue={a?.role} className="input mt-1" />
          </label>
          <label className="text-sm">
            Stage
            <select name="stage" defaultValue={a?.stage ?? "applied"} className="input mt-1">
              {STAGES.map((s) => (
                <option key={s} value={s}>{STAGE_LABEL[s]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Found on
            <input name="source" defaultValue={a?.source ?? ""} placeholder="Wellfound, LinkedIn…" className="input mt-1" />
          </label>
          <label className="col-span-2 text-sm">
            Job link
            <input name="link" type="url" defaultValue={a?.link ?? ""} placeholder="https://" className="input mt-1" />
          </label>
          <label className="text-sm">
            Résumé sent
            {/* key: re-create the select once résumés load, so the saved choice is shown */}
            <select key={resumes.length} name="resumeId" defaultValue={a?.resumeId ?? ""} className="input mt-1">
              <option value="">Not recorded</option>
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Next deadline
            <input name="deadlineAt" type="datetime-local" defaultValue={toLocalInput(a?.deadlineAt ?? null)} className="input mt-1" />
          </label>
          <label className="col-span-2 text-sm">
            Notes
            <textarea name="notes" rows={3} defaultValue={a?.notes} className="input mt-1" />
          </label>
        </div>

        {repeatOf && (
          <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            You already applied to <b>{repeatOf.company}</b> for <b>{repeatOf.role}</b>. Applying to several
            roles at one company usually lowers your chances.
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn" onClick={(e) => save(e.currentTarget.form!, true)}>
                Add it anyway
              </button>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center gap-2 pt-2">
          {editing && (
            <button type="button" onClick={remove} disabled={busy} className="text-sm text-red-600 hover:underline">
              Delete
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{editing ? "Save" : "Add"}</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
