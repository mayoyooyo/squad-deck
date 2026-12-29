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

const MODAL_CARD =
  "w-full min-w-0 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 shadow-xl dark:border-[#252a34] dark:bg-[#111318]";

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div onClick={(e) => e.stopPropagation()} className={cn(MODAL_CARD, "max-w-md")}>
        <h2 className="truncate font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
          Delete &quot;{target.name}&quot;?
        </h2>
        <p className="mt-2 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
          World saves on disk are preserved by default.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1f242d]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold leading-none text-white transition hover:bg-rose-500 disabled:opacity-50"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div onClick={(e) => e.stopPropagation()} className={cn(MODAL_CARD, "max-w-2xl")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
              {modal.title}
            </h2>
            <p className="truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              {modal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <pre className="mt-4 max-h-96 overflow-auto rounded-xl border border-[#252a34] bg-[#0a0b0e] p-4 font-mono text-xs text-[#f0f2f5]">
          {modal.yaml}
        </pre>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1f242d]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .yml</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-semibold leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div onClick={(e) => e.stopPropagation()} className={cn(MODAL_CARD, "max-w-3xl")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            Console &amp; Logs — {modal.server.name}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutoTail}
              className={cn(
                "inline-flex h-9 items-center rounded-lg border px-3 font-mono text-[11px] font-medium leading-none transition",
                modal.autoTail
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "border-[#e2e5ea] bg-white text-[#4b5563] hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
              )}
            >
              Auto-tail: {modal.autoTail ? "ON (3s)" : "OFF"}
            </button>
            <button
              type="button"
              onClick={onCopyLogs}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
              title="Download log file"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="relative mt-3 min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
          <input
            type="text"
            value={modal.filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter logs (e.g. error, warn, joined)..."
            className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-white pr-3.5 pl-9 font-mono text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
          />
        </div>
        <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-[#252a34] bg-[#0a0b0e] p-4 font-mono text-xs text-[#f0f2f5]">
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
                className="inline-flex h-8 items-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] px-2.5 font-mono text-[11px] font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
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
            className="h-10 min-w-0 flex-1 rounded-lg border border-[#e2e5ea] bg-white px-3.5 font-mono text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
          />
          <button
            type="submit"
            disabled={modal.sending || !modal.commandInput.trim()}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-semibold leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div onClick={(e) => e.stopPropagation()} className={cn(MODAL_CARD, "max-w-xl")}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            Backups — {modal.server.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            {modal.detail || "Daily auto-backup + manual snapshots."}
          </span>
          <button
            type="button"
            disabled={modal.creating}
            onClick={onCreate}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-semibold leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{modal.creating ? "Backing up..." : "Create Backup"}</span>
          </button>
        </div>
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {modal.loading ? (
            <p className="text-xs text-[#6b7280]">Loading...</p>
          ) : modal.backups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#cfd5de] p-4 text-center text-xs text-[#6b7280] dark:border-[#323946]">
              No backups yet.
            </p>
          ) : (
            modal.backups.map((b) => (
              <div
                key={b.filename}
                className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] px-3.5 py-2 font-mono text-xs dark:border-[#252a34] dark:bg-[#171a21]"
              >
                <span className="min-w-0 flex-1 truncate text-[#0f1115] dark:text-[#f0f2f5]">
                  {b.filename}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] text-[#6b7280]">
                    {Math.round(b.sizeBytes / 1024)} KB
                  </span>
                  <a
                    href={`/api/servers/${encodeURIComponent(modal.server.id)}/backup/${encodeURIComponent(b.filename)}`}
                    title="Download backup"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={modal.restoring === b.filename}
                    onClick={() => onRestore(b.filename)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 text-[11px] font-semibold leading-none text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-400"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    disabled={modal.deleting === b.filename}
                    onClick={() => onDelete(b.filename)}
                    title="Delete backup"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div onClick={(e) => e.stopPropagation()} className={cn(MODAL_CARD, "max-w-md")}>
        <h2 className="font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
          {dialog.title}
        </h2>
        <p className="mt-2 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
          {dialog.description}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold leading-none text-white transition disabled:opacity-50",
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
