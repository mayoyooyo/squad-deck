"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface GameNightItem {
  id: string;
  title: string;
  gameName: string | null;
  server: { id: string; name: string; status: string } | null;
  scheduledAt: number;
  rsvps: Array<{ name: string; status: "going" | "maybe" | "pass" }>;
}

export function GameNightScheduler() {
  const [nights, setNights] = useState<GameNightItem[]>([]);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [nickname, setNickname] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("squad-deck-nickname");
    if (saved) setNickname(saved);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/schedule");
    if (!res.ok) return;
    const data = await res.json();
    setNights(data.nights || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !when) return;
    setCreating(true);
    try {
      const ts = new Date(when).getTime();
      if (!Number.isFinite(ts)) return;
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), scheduledAt: ts }),
      });
      if (res.ok) {
        setTitle("");
        setWhen("");
        await load();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRsvp = async (id: string, status: "going" | "maybe" | "pass") => {
    const clean = nickname.trim();
    if (!clean) return;
    window.localStorage.setItem("squad-deck-nickname", clean);
    await fetch(`/api/schedule/${encodeURIComponent(id)}/rsvp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: clean, status }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/schedule?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="bento-card rounded-3xl p-5">
      <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
        <CalendarDays className="h-4 w-4 text-emerald-500" />
        <span>Upcoming Game Nights</span>
      </div>

      <form onSubmit={handleCreate} className="mt-3 grid gap-2 sm:grid-cols-12">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Friday Valheim Boss Run"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          type="datetime-local"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="submit"
          disabled={creating || !title.trim() || !when}
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 sm:col-span-2"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>

      <input
        type="text"
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        placeholder="Your nickname to RSVP..."
        className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
      />

      {nights.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          No scheduled sessions yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {nights.map((n) => {
            const going = n.rsvps.filter((r) => r.status === "going").map((r) => r.name);
            const maybe = n.rsvps.filter((r) => r.status === "maybe").map((r) => r.name);
            const myStatus = n.rsvps.find(
              (r) => r.name.toLowerCase() === nickname.trim().toLowerCase()
            )?.status;

            return (
              <li
                key={n.id}
                className="rounded-2xl border border-slate-200/70 bg-white/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {n.title}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {new Date(n.scheduledAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(n.id)}
                    className="rounded p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(["going", "maybe", "pass"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={!nickname.trim()}
                      onClick={() => handleRsvp(n.id, st)}
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-semibold capitalize transition disabled:opacity-50",
                        myStatus === st
                          ? st === "going"
                            ? "border-emerald-500 bg-emerald-500 text-slate-950"
                            : st === "maybe"
                              ? "border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                              : "border-rose-500 bg-rose-500/20 text-rose-700 dark:text-rose-300"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      )}
                    >
                      {st}
                    </button>
                  ))}
                  {going.length > 0 ? (
                    <span className="ml-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                      Going: {going.join(", ")}
                    </span>
                  ) : null}
                  {maybe.length > 0 ? (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400">
                      Maybe: {maybe.join(", ")}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
