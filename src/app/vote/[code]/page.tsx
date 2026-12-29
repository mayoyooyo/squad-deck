"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Check,
  Copy,
  Minus,
  Play,
  Server,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { RemotePlayBadge } from "@/components/ui/RemotePlayBadge";
import { cn } from "@/lib/utils";

interface VoteTallyItem {
  appid: number;
  name: string;
  headerImage: string;
  remotePlayTogether: boolean;
  copyCount: number;
  notes: string;
  activeServer?: {
    id: string;
    name: string;
    status: string;
    hostPort: number;
    tailscaleIp: string;
  } | null;
  upvotes: number;
  meh: number;
  vetoes: number;
  score: number;
  ballots: Array<{ voterName: string; vote: number }>;
}

interface VoteRoomData {
  session: {
    code: string;
    title: string;
    voters: string[];
    expiresAt: number;
  };
  tally: VoteTallyItem[];
  winner: VoteTallyItem | null;
}

export default function VoteRoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params?.code || "").toUpperCase();

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [data, setData] = useState<VoteRoomData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voterName, setVoterName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("squad-deck-nickname");
    if (saved) setVoterName(saved);
  }, []);

  const fetchRoom = useCallback(async () => {
    if (!code) return;
    const res = await fetch(`/api/vote?code=${encodeURIComponent(code)}`);
    if (!res.ok) {
      setError("Vote room not found or expired.");
      return;
    }
    const json = await res.json();
    setData(json);
    setError(null);
  }, [code]);

  const isExpired = Boolean(data?.session.expiresAt && Date.now() > data.session.expiresAt);

  useEffect(() => {
    fetchRoom();
    if (isExpired) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchRoom();
      }
    }, 4000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchRoom();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchRoom, isExpired]);

  const castVote = async (appid: number, vote: 1 | 0 | -1) => {
    const cleanName = voterName.trim();
    if (!cleanName) {
      setNameError("Enter your nickname first so the squad knows who voted!");
      nameInputRef.current?.focus();
      return;
    }
    setNameError(null);
    window.localStorage.setItem("squad-deck-nickname", cleanName);
    await fetch("/api/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "cast",
        code,
        voterName: cleanName,
        appid,
        vote,
      }),
    });
    await fetchRoom();
  };

  const copyShareUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {error}
        </h1>
        <Link
          href="/picker"
          className="mt-4 inline-block rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Create a New Vote Room
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24">
      <section className="relative overflow-hidden border-b border-slate-200/60 pt-10 pb-20 dark:border-slate-800/60">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <span>ROOM {code}</span>
                <span>·</span>
                <span>No Login Required</span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white">
                {data?.session.title || "Loading Squad Vote..."}
              </h1>
            </div>

            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-4 py-2.5 text-xs font-semibold text-slate-800 backdrop-blur-md transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copied ? "Link Copied!" : "Copy Share Link"}</span>
            </button>
          </div>

          {/* Nickname Bar */}
          <div className="bento-card mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
            <div className="flex flex-1 items-center gap-3">
              <label
                htmlFor="voter-nickname"
                className="shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Your Nickname
              </label>
              <input
                ref={nameInputRef}
                id="voter-nickname"
                type="text"
                value={voterName}
                onChange={(e) => {
                  setVoterName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(null);
                }}
                placeholder="e.g. Pim, Beam, Ton..."
                className={cn(
                  "w-full max-w-xs rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-slate-900 dark:text-white",
                  nameError ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                )}
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Users className="h-4 w-4 text-indigo-500" />
              <span>
                Voters ({data?.session.voters.length ?? 0}):{" "}
                {data?.session.voters.join(", ") || "Waiting for votes..."}
              </span>
            </div>
            {nameError ? (
              <p role="alert" className="w-full text-xs font-semibold text-rose-600 dark:text-rose-400">
                {nameError}
              </p>
            ) : null}
          </div>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-5xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Live Leader / Winner Banner */}
        {data?.winner ? (
          <div className="bento-card rounded-3xl border-emerald-500/40 bg-emerald-500/8 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950">
                  <Trophy className="h-6 w-6" />
                </span>
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                    Current Leader · Score {data.winner.score}
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {data.winner.name}
                  </h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data.winner.activeServer ? (
                  <Link
                    href="/servers"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
                  >
                    <Server className="h-4 w-4" />
                    <span>
                      {data.winner.activeServer.status === "online"
                        ? `Server Online :${data.winner.activeServer.hostPort}`
                        : "Wake Server"}
                    </span>
                  </Link>
                ) : null}
                <a
                  href={`steam://run/${data.winner.appid}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4" />
                  <span>Launch in Steam</span>
                </a>
              </div>
            </div>
            {data.winner.notes ? (
              <div className="mt-3 rounded-xl bg-white/75 p-3 font-mono text-xs text-slate-700 dark:bg-slate-900/75 dark:text-slate-200">
                {data.winner.notes}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Ballot Cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          {(data?.tally || []).map((item) => {
            const myVote = item.ballots.find(
              (b) => b.voterName.toLowerCase() === voterName.trim().toLowerCase()
            )?.vote;

            return (
              <article
                key={item.appid}
                className="bento-card flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="aspect-[460/215] w-full overflow-hidden bg-slate-900">
                  <GameHeaderImg src={item.headerImage} alt={item.name} />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                    <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-300">
                      {item.score > 0 ? `+${item.score}` : item.score}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    {item.remotePlayTogether ? <RemotePlayBadge compact /> : null}
                    <span className="font-mono text-xs text-slate-500">
                      {item.copyCount} {item.copyCount === 1 ? "copy" : "copies"}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => castVote(item.appid, 1)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition",
                        myVote === 1
                          ? "border-emerald-500 bg-emerald-500 text-slate-950"
                          : "border-slate-200 bg-white/70 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                      )}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>Up ({item.upvotes})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => castVote(item.appid, 0)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition",
                        myVote === 0
                          ? "border-slate-500 bg-slate-500 text-white"
                          : "border-slate-200 bg-white/70 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                      )}
                    >
                      <Minus className="h-3.5 w-3.5" />
                      <span>Meh ({item.meh})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => castVote(item.appid, -1)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition",
                        myVote === -1
                          ? "border-rose-500 bg-rose-500 text-white"
                          : "border-slate-200 bg-white/70 text-slate-700 hover:border-rose-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                      )}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      <span>Veto ({item.vetoes})</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
