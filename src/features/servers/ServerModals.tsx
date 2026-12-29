"use client";

import React from "react";
import {
  Archive,
  Check,
  Copy,
  Download,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BackupEntry, HostedServerItem } from "./types";

export interface ComposeModalState {
  title: string;
  subtitle: string;
  filename: string;
  yaml: string;
}

export interface ConsoleModalState {
  server: HostedServerItem;
  mode: string;
  lines: string[];
  loading: boolean;
  commandInput: string;
  sending: boolean;
  autoTail: boolean;
  filter: string;
}

export interface BackupModalState {
  server: HostedServerItem;
  backups: BackupEntry[];
  loading: boolean;
  creating: boolean;
  restoring: string | null;
  deleting: string | null;
  detail?: string;
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: "warning" | "danger";
  onConfirm: () => Promise<void>;
}

export function DeleteConfirmModal({
  target,
  busy,
  onClose,
  onConfirm,
}: {
  target: HostedServerItem;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-card w-full max-w-md min-w-0 overflow-hidden rounded-3xl p-6 shadow-2xl"
      >
        <h2 className="truncate font-display text-lg font-bold">
          Delete &quot;{target.name}&quot;?
        </h2>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          World saves on disk are preserved by default.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-semibold leading-none transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold leading-none text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{busy ? "Deleting..." : "Confirm Delete"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ComposeYamlModal({
  modal,
  copied,
  onClose,
  onDownload,
  onCopy,
}: {
  modal: ComposeModalState;
  copied: boolean;
  onClose: () => void;
  onDownload: () => void;
  onCopy: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-card w-full max-w-2xl min-w-0 overflow-hidden rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-bold">{modal.title}</h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {modal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <pre className="mt-4 max-h-96 overflow-auto rounded-2xl bg-slate-950 p-4 font-mono text-xs text-emerald-300">
          {modal.yaml}
        </pre>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold leading-none transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .yml</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold leading-none text-white transition hover:bg-indigo-500"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy YAML"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConsoleModal({
  modal,
  copied,
  onClose,
  onToggleAutoTail,
  onCopyLogs,
  onDownloadLogs,
  onFilterChange,
  onCommandInputChange,
  onSendCommand,
}: {
  modal: ConsoleModalState;
  copied: boolean;
  onClose: () => void;
  onToggleAutoTail: () => void;
  onCopyLogs: () => void;
  onDownloadLogs: () => void;
  onFilterChange: (value: string) => void;
  onCommandInputChange: (value: string) => void;
  onSendCommand: (cmdOverride?: string) => void;
}) {
  const visibleLines = modal.filter.trim()
    ? modal.lines.filter((l) =>
        l.toLowerCase().includes(modal.filter.trim().toLowerCase())
      )
    : modal.lines;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-card w-full max-w-3xl min-w-0 overflow-hidden rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold">
            Console &amp; Logs — {modal.server.name}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutoTail}
              className={cn(
                "inline-flex h-9 items-center rounded-xl border px-3 font-mono text-[11px] font-semibold leading-none transition",
                modal.autoTail
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
              )}
            >
              Auto-tail: {modal.autoTail ? "ON (3s)" : "OFF"}
            </button>
            <button
              type="button"
              onClick={onCopyLogs}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
              title="Copy logs"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onDownloadLogs}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
              title="Download log file"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="relative mt-3 min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={modal.filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter logs (e.g. error, warn, joined)..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-9 font-mono text-xs leading-none focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <pre className="mt-3 max-h-72 overflow-auto rounded-2xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
          {modal.loading ? "Loading..." : visibleLines.join("\n") || "(empty)"}
        </pre>
        {modal.server.quickCommands.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {modal.server.quickCommands.map((qc) => (
              <button
                key={qc.command}
                type="button"
                disabled={modal.sending}
                onClick={() => onSendCommand(qc.command)}
                className="inline-flex h-8 items-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 font-mono text-[11px] font-semibold leading-none text-indigo-700 transition hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-300"
              >
                {qc.label}
              </button>
            ))}
          </div>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSendCommand();
          }}
          className="mt-3 flex gap-2"
        >
          <input
            type="text"
            value={modal.commandInput}
            onChange={(e) => onCommandInputChange(e.target.value)}
            placeholder="Send RCON command..."
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-xs leading-none focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={modal.sending || !modal.commandInput.trim()}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold leading-none text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export function BackupsModal({
  modal,
  onClose,
  onCreate,
  onRestore,
  onDelete,
}: {
  modal: BackupModalState;
  onClose: () => void;
  onCreate: () => void;
  onRestore: (filename: string) => void;
  onDelete: (filename: string) => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-card w-full max-w-xl min-w-0 overflow-hidden rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold">
            Backups — {modal.server.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {modal.detail || "Daily auto-backup + manual snapshots."}
          </span>
          <button
            type="button"
            disabled={modal.creating}
            onClick={onCreate}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold leading-none text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{modal.creating ? "Backing up..." : "Create Backup"}</span>
          </button>
        </div>
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {modal.loading ? (
            <p className="text-xs text-slate-500">Loading...</p>
          ) : modal.backups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
              No backups yet.
            </p>
          ) : (
            modal.backups.map((b) => (
              <div
                key={b.filename}
                className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50/90 px-3.5 py-2 font-mono text-xs dark:bg-slate-900/70"
              >
                <span className="min-w-0 flex-1 truncate">{b.filename}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">
                    {Math.round(b.sizeBytes / 1024)} KB
                  </span>
                  <a
                    href={`/api/servers/${encodeURIComponent(modal.server.id)}/backup/${encodeURIComponent(b.filename)}`}
                    title="Download backup"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={modal.restoring === b.filename}
                    onClick={() => onRestore(b.filename)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 text-[11px] font-semibold leading-none text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    disabled={modal.deleting === b.filename}
                    onClick={() => onDelete(b.filename)}
                    title="Delete backup"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 text-rose-500 transition hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialogModal({
  dialog,
  busy,
  onClose,
  onConfirm,
}: {
  dialog: ConfirmDialogState;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => !busy && onClose()}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-card w-full max-w-md min-w-0 overflow-hidden rounded-3xl p-6 shadow-2xl"
      >
        <h2 className="font-display text-lg font-bold">{dialog.title}</h2>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
          {dialog.description}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-semibold leading-none transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold leading-none text-white transition disabled:opacity-50",
              dialog.variant === "danger"
                ? "bg-rose-600 hover:bg-rose-500"
                : "bg-amber-600 hover:bg-amber-500"
            )}
          >
            {dialog.variant === "danger" ? (
              <Trash2 className="h-3.5 w-3.5" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            <span>{busy ? "Working..." : dialog.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
