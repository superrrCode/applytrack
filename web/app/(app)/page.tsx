"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { STAGES, STAGE_LABEL, type Application, type Stage } from "@/lib/api";
import { useApplications, useDue, useMoveStage } from "@/lib/hooks";
import ApplicationForm from "@/components/ApplicationForm";

function timeLeft(iso: string) {
  const hours = Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000);
  if (hours < 0) return `${Math.abs(hours)}h overdue`;
  if (hours < 24) return `in ${hours}h`;
  return `in ${Math.round(hours / 24)}d`;
}

function Card({ app, onOpen }: { app: Application; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: app.id });
  const overdue = app.deadlineAt && new Date(app.deadlineAt) < new Date() && !["offer", "rejected"].includes(app.stage);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      className={`card cursor-grab p-3 text-left active:cursor-grabbing ${isDragging ? "z-10 shadow-lg" : "hover:border-stone-300"}`}
      data-testid="card"
    >
      <p className="font-medium leading-snug">{app.company}</p>
      <p className="text-sm text-stone-600">{app.role}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {app.source && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">{app.source}</span>}
        {app.deadlineAt && (
          <span className={`rounded px-1.5 py-0.5 ${overdue ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
            Due {timeLeft(app.deadlineAt)}
          </span>
        )}
      </div>
    </div>
  );
}

function Column({ stage, apps, onOpen }: { stage: Stage; apps: Application[]; onOpen: (a: Application) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section
      ref={setNodeRef}
      aria-label={STAGE_LABEL[stage]}
      className={`flex w-64 shrink-0 flex-col rounded-lg p-2 xl:w-auto xl:min-w-0 xl:flex-1 ${isOver ? "bg-brand-50" : "bg-stone-100"}`}
    >
      <h3 className="flex items-center justify-between px-1 pb-2 text-sm font-semibold text-stone-700">
        {STAGE_LABEL[stage]}
        <span className="rounded-full bg-white px-2 text-xs font-medium text-stone-500">{apps.length}</span>
      </h3>
      <div className="flex min-h-24 flex-col gap-2">
        {apps.map((a) => (
          <Card key={a.id} app={a} onOpen={() => onOpen(a)} />
        ))}
      </div>
    </section>
  );
}

export default function Board() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: due = [] } = useDue();
  const move = useMoveStage();
  const [open, setOpen] = useState<Application | "new" | null>(null);
  const [search, setSearch] = useState("");
  // A small drag distance means a plain click still opens the card.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const columns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = q ? apps.filter((a) => `${a.company} ${a.role}`.toLowerCase().includes(q)) : apps;
    return Object.fromEntries(STAGES.map((s) => [s, visible.filter((a) => a.stage === s)])) as Record<Stage, Application[]>;
  }, [apps, search]);

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over) return;
    const app = apps.find((a) => a.id === active.id);
    const stage = over.id as Stage;
    if (app && app.stage !== stage) move.mutate({ id: app.id, stage });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Applications</h1>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company or role"
          className="input max-w-xs"
          aria-label="Search applications"
        />
        <button className="btn-primary ml-auto" onClick={() => setOpen("new")}>+ Add application</button>
      </div>

      {due.length > 0 && (
        <div className="card border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-2 text-sm font-semibold text-amber-900">Due in the next 3 days</h2>
          <ul className="space-y-1 text-sm">
            {due.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-2">
                <button onClick={() => setOpen(a)} className="font-medium text-amber-950 hover:underline">
                  {a.company}
                </button>
                <span className="text-amber-800">{a.role} · {STAGE_LABEL[a.stage]}</span>
                <span className={`ml-auto whitespace-nowrap ${a.overdue ? "font-semibold text-red-700" : "text-amber-800"}`}>
                  {timeLeft(a.deadlineAt!)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isLoading ? (
        <p className="text-stone-500">Loading…</p>
      ) : apps.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="font-medium">No applications yet</p>
          <p className="mt-1 text-sm text-stone-500">Add one, or import your spreadsheet from the Import tab.</p>
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STAGES.map((s) => (
              <Column key={s} stage={s} apps={columns[s]} onOpen={setOpen} />
            ))}
          </div>
        </DndContext>
      )}

      {open && <ApplicationForm application={open === "new" ? undefined : open} onClose={() => setOpen(null)} />}
    </div>
  );
}
