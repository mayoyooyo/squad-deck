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
import { CustomSelect } from "@/components/ui/CustomSelect";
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
        className="bento-card w-full max-w-md rounded-3xl p-6 shadow-2xl"
      >
        <h2 className="font-display text-lg font-bold">
          Delete &quot;{target.name}&quot;?
        </h2>
        <p className="mt-2 text-xs text-slate-500">
          World saves on disk are preserved by default.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Confirm Delete</span>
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
        className="bento-card w-full max-w-2xl rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">{modal.title}</h2>
            <p className="text-xs text-slate-500">{modal.subtitle}</p>
          </div>
          <button type="button" onClick={onClose}>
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .yml</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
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
        className="bento-card w-full max-w-3xl rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">
            Console &amp; Logs — {modal.server.name}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutoTail}
              className={cn(
                "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold",
                modal.autoTail
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              )}
            >
              Auto-tail: {modal.autoTail ? "ON (3s)" : "OFF"}
            </button>
            <button
              type="button"
              onClick={onCopyLogs}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              title="Copy logs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onDownloadLogs}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              title="Download log file"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={onClose}>
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={modal.filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter logs (e.g. error, warn, joined)..."
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-9 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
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
                className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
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
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={modal.sending || !modal.commandInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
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
        className="bento-card w-full max-w-xl rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">
            Backups — {modal.server.name}
          </h2>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            {modal.detail || "Daily auto-backup + manual snapshots."}
          </span>
          <button
            type="button"
            disabled={modal.creating}
            onClick={onCreate}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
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
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3.5 py-2 font-mono text-xs dark:bg-slate-900/70"
              >
                <span className="truncate">{b.filename}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">
                    {Math.round(b.sizeBytes / 1024)} KB
                  </span>
                  <a
                    href={`/api/servers/${encodeURIComponent(modal.server.id)}/backup/${encodeURIComponent(b.filename)}`}
                    title="Download backup"
                    className="inline-flex items-center rounded-lg border border-slate-200 p-1 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Download className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    disabled={modal.restoring === b.filename}
                    onClick={() => onRestore(b.filename)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    disabled={modal.deleting === b.filename}
                    onClick={() => onDelete(b.filename)}
                    title="Delete backup"
                    className="inline-flex items-center rounded-lg border border-rose-500/35 p-1 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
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
        className="bento-card w-full max-w-md rounded-3xl p-6 shadow-2xl"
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
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50",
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

export function CustomTemplateModal({
  tplName,
  tplAppId,
  tplImage,
  tplPort,
  tplProtocol,
  tplRam,
  tplCpu,
  tplVersions,
  tplMods,
  tplSaving,
  tplError,
  onChangeName,
  onChangeAppId,
  onChangeImage,
  onChangePort,
  onChangeProtocol,
  onChangeRam,
  onChangeCpu,
  onChangeVersions,
  onChangeMods,
  onClose,
  onSubmit,
}: {
  tplName: string;
  tplAppId: string;
  tplImage: string;
  tplPort: string;
  tplProtocol: "tcp" | "udp" | "both";
  tplRam: string;
  tplCpu: string;
  tplVersions: string;
  tplMods: boolean;
  tplSaving: boolean;
  tplError: string | null;
  onChangeName: (v: string) => void;
  onChangeAppId: (v: string) => void;
  onChangeImage: (v: string) => void;
  onChangePort: (v: string) => void;
  onChangeProtocol: (v: "tcp" | "udp" | "both") => void;
  onChangeRam: (v: string) => void;
  onChangeCpu: (v: string) => void;
  onChangeVersions: (v: string) => void;
  onChangeMods: (v: boolean) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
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
        className="bento-card w-full max-w-lg rounded-3xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">
            Add Custom Game Template
          </h2>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              type="text"
              value={tplName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Game Name"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="number"
              value={tplAppId}
              onChange={(e) => onChangeAppId(e.target.value)}
              placeholder="Steam AppID (optional)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <input
            required
            type="text"
            value={tplImage}
            onChange={(e) => onChangeImage(e.target.value)}
            placeholder="Docker Image (e.g. owner/game-server:latest)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              type="number"
              min={1024}
              max={65535}
              value={tplPort}
              onChange={(e) => onChangePort(e.target.value)}
              placeholder="Port"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <CustomSelect
              value={tplProtocol}
              onChange={(v) => onChangeProtocol(v as "tcp" | "udp" | "both")}
              options={[
                { value: "udp", label: "UDP" },
                { value: "tcp", label: "TCP" },
                { value: "both", label: "Both" },
              ]}
            />
            <input
              type="number"
              step={512}
              min={512}
              max={32768}
              value={tplRam}
              onChange={(e) => onChangeRam(e.target.value)}
              placeholder="RAM MB"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="number"
              step={0.5}
              min={0.5}
              max={16}
              value={tplCpu}
              onChange={(e) => onChangeCpu(e.target.value)}
              placeholder="vCPU"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <input
            type="text"
            value={tplVersions}
            onChange={(e) => onChangeVersions(e.target.value)}
            placeholder="Version presets (comma-separated)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={tplMods}
              onChange={(e) => onChangeMods(e.target.checked)}
            />
            <span>Supports Mods</span>
          </label>
          {tplError ? (
            <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {tplError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={tplSaving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
            >
              {tplSaving ? "Saving..." : "Save Template"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
