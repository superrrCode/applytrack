"use client";

import { useState, type ChangeEvent } from "react";
import { api } from "@/lib/api";
import { useRefreshAll } from "@/lib/hooks";

interface Result {
  imported: number;
  skippedRepeats: number;
  skippedBlank: number;
}

export default function ImportPage() {
  const refresh = useRefreshAll();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [keepRepeats, setKeepRepeats] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const csv = await file.text();
      setResult(await api<Result>("/import", { method: "POST", body: { csv, keepRepeats } }));
      refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Import from a spreadsheet</h1>
        <p className="mt-1 text-sm text-stone-500">
          In Google Sheets choose File → Download → CSV, then upload it here. ApplyTrack needs a <b>Company</b> and a{" "}
          <b>Role</b> (or Title) column. Status, Date, Link, Notes and Source columns are picked up too.
        </p>
      </div>

      <div className="card space-y-4 p-5">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={keepRepeats} onChange={(e) => setKeepRepeats(e.target.checked)} />
          Keep repeat applications to the same company (off: only the first one is imported)
        </label>
        <label className="btn-primary cursor-pointer">
          {busy ? "Importing…" : "Choose CSV file"}
          <input type="file" accept=".csv,text/csv" onChange={onFile} disabled={busy} className="sr-only" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {result && (
          <p role="status" className="text-sm">
            Imported <b>{result.imported}</b> applications.
            {result.skippedRepeats > 0 && ` Skipped ${result.skippedRepeats} repeat applications to the same company.`}
            {result.skippedBlank > 0 && ` Skipped ${result.skippedBlank} rows with no company or role.`}
          </p>
        )}
      </div>
    </div>
  );
}
