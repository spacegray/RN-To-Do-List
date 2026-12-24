/*
 * "Download my data": one snapshot of everything, written as JSON (complete, re-importable), Markdown (readable
 * checklists and notes) or CSV (tasks as a spreadsheet). Pure functions, so they run under `node --test`.
 */

import { noteMarkdown, readFormat, type NoteFormat } from './noteFormat.ts';
import { readForm, type NoteForm } from './noteForm.ts';
import { folderName } from './folders.ts';
import type { Photo } from './photos.ts';

export type ExportTask = { title: string; done: boolean; due: number | null; priority: string; tag: string | null; createdAt: number; completedAt: number | null };
export type ExportList = { name: string; color: string; kind: string; saved: boolean; tasks: ExportTask[] };
export type ExportNote = { title: string; body: string; format?: NoteFormat | null; form?: NoteForm | null; folder?: string | null; photos?: Photo[] | null; /** locked: its text isn't in the file */ locked?: boolean; calc: { expr: string; result: string }[] | null; reminder: number | null; pinned: boolean; createdAt: number; changedAt: number };
export const LOCKED_LINE = 'This note is locked. Open it in Plan & Figure to read it.';
export type ExportData = {
  exported: number;
  from: 'account' | 'device';
  account: { email: string; name: string | null } | null;
  settings: Record<string, unknown>;
  lists: ExportList[];
  notes: ExportNote[];
};

type InList = { id: string; name: string; color: string; kind: string; position: number; archivedAt: number | null; createdAt: number };
type InTask = ExportTask & { listId: string };

/** Groups tasks under their lists (active lists in order, then saved ones); open tasks first, newest first. */
export function buildExport(p: {
  lists: InList[]; tasks: InTask[]; notes: ExportNote[]; settings: Record<string, unknown>;
  account: ExportData['account']; from: ExportData['from']; now?: number;
}): ExportData {
  const order = [...p.lists].sort((a, b) =>
    Number(a.archivedAt != null) - Number(b.archivedAt != null) || a.position - b.position || a.createdAt - b.createdAt);
  // tasks whose list is gone (deleted on another device before they moved) still belong in the download
  const known = new Set(p.lists.map((l) => l.id));
  const strays = p.tasks.filter((t) => !known.has(t.listId));
  if (strays.length) order.push({ id: '', name: 'Unfiled', color: 'violet', kind: 'personal', position: Infinity, archivedAt: null, createdAt: 0 });
  const lists = order.map((l) => ({
    name: l.name, color: l.color, kind: l.kind, saved: l.archivedAt != null,
    tasks: (l.id === '' ? strays : p.tasks.filter((t) => t.listId === l.id))
      .sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt - a.createdAt)
      .map(({ title, done, due, priority, tag, createdAt, completedAt }) => ({ title, done, due, priority, tag, createdAt, completedAt })),
  }));
  const notes = [...p.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.changedAt - a.changedAt);
  return { exported: p.now ?? Date.now(), from: p.from, account: p.account, settings: p.settings, lists, notes };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** "2026-12-03 14:00" in local time, or "" */
export function stamp(ms: number | null | undefined, withTime = true): string {
  if (ms == null) return '';
  const d = new Date(ms);
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime && (d.getHours() || d.getMinutes()) ? `${day} ${pad(d.getHours())}:${pad(d.getMinutes())}` : day;
}
const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

export function toJSON(d: ExportData): string {
  return JSON.stringify({
    exported: iso(d.exported),
    from: d.from,
    account: d.account,
    settings: d.settings,
    lists: d.lists.map((l) => ({
      ...l,
      tasks: l.tasks.map((t) => ({ title: t.title, done: t.done, due: iso(t.due), priority: t.priority, tag: t.tag, added: iso(t.createdAt), completed: iso(t.completedAt) })),
    })),
    notes: d.notes.map((n) => ({ title: n.title, body: n.body, format: readFormat(n.format, n.body), calc: n.calc, ...(readForm(n.form, n.body) ? { form: readForm(n.form, n.body) } : null), ...(n.folder ? { folder: n.folder } : null), ...(n.photos?.length ? { photos: n.photos.map((p) => ({ id: p.id, width: p.w, height: p.h, caption: p.caption ?? null })) } : null), ...(n.locked ? { locked: true } : null), reminder: iso(n.reminder), pinned: n.pinned, created: iso(n.createdAt), edited: iso(n.changedAt) })),
  }, null, 2);
}

export function toMarkdown(d: ExportData): string {
  const day = new Date(d.exported).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const out = [`# Plan & Figure export · ${day}`, ''];
  if (d.account) out.push(`${d.account.name ? `${d.account.name} · ` : ''}${d.account.email}`, '');
  for (const l of d.lists) {
    out.push(`## ${l.name}${l.saved ? ' (saved)' : ''}`, '');
    if (!l.tasks.length) out.push('_No tasks_');
    for (const t of l.tasks) {
      const extra = [t.due ? `due ${stamp(t.due)}` : '', t.priority === 'high' ? 'high priority' : '', t.tag ? `#${t.tag}` : ''].filter(Boolean).join(' · ');
      out.push(`- [${t.done ? 'x' : ' '}] ${t.title}${extra ? ` (${extra})` : ''}`);
    }
    out.push('');
  }
  if (d.notes.length) {
    out.push('## Notes', '');
    for (const n of d.notes) {
      out.push(`### ${n.title || 'Untitled'}${n.pinned ? ' 📌' : ''}`, '');
      if (n.folder) out.push(`Folder: ${folderName(n.folder)}`, '');
      if (n.photos?.length) out.push(`_${n.photos.length === 1 ? '1 photo' : `${n.photos.length} photos`}, not in this file: open the note in the app to see ${n.photos.length === 1 ? 'it' : 'them'}_`, '');
      if (n.locked) out.push(`_${LOCKED_LINE}_`, '');
      if (n.body) out.push(noteMarkdown(n.body, n.format), '');
      if (n.calc?.length) { for (const c of n.calc) out.push(`    ${c.expr} = ${c.result}`); out.push(''); }
      if (n.reminder) out.push(`Reminder: ${stamp(n.reminder)}`, '');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** One CSV cell: quoted when needed, and never read as a spreadsheet formula. */
export function csvCell(v: string): string {
  // leading spaces don't hide a formula either ("  =cmd")
  const safe = /^\s*[=+\-@]/.test(v) || /^[\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCSV(d: ExportData): string {
  const rows = [['list', 'title', 'done', 'due', 'priority', 'tag', 'added', 'completed', 'saved list']];
  for (const l of d.lists) {
    for (const t of l.tasks) {
      rows.push([l.name, t.title, t.done ? 'yes' : 'no', stamp(t.due), t.priority, t.tag ?? '', stamp(t.createdAt, false), stamp(t.completedAt, false), l.saved ? 'yes' : 'no']);
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export type ExportFormat = 'md' | 'csv' | 'json';
export const exportFile = (d: ExportData, f: ExportFormat) => ({
  name: `plan-and-figure-export-${stamp(d.exported, false)}.${f}`,
  type: f === 'json' ? 'application/json' : f === 'csv' ? 'text/csv' : 'text/markdown',
  text: f === 'json' ? toJSON(d) : f === 'csv' ? toCSV(d) : toMarkdown(d),
});
