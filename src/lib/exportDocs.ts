/*
 * "Export" on a list or a note: the same things you see, as words. Plain text for a message or an email, and a version
 * for AI assistants that explains itself. (The PDF is in exportPdf.ts; "Download my data" is in exportData.ts.)
 * Pure functions, so they run under `node --test`.
 */
import { stamp, type ExportTask } from './exportData.ts';
import { noteMarkdown, type NoteFormat } from './noteFormat.ts';

export type DocTask = Pick<ExportTask, 'title' | 'done' | 'due' | 'priority' | 'tag'>;
export type DocList = { name: string; color: string; tasks: DocTask[] };
export type DocNote = { title: string; body: string; format?: NoteFormat | null; calc: { expr: string; result: string }[] | null; reminder: number | null };
export type ExportDoc = { lists: DocList[]; notes: DocNote[]; made: number };

/** "Fri, Dec 25, 12:00 pm". The full date, since the file may be read much later. The year shows when it isn't this one. */
export function when(ms: number, made: number): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date(made).getFullYear() ? { year: 'numeric' } : {}) });
  if (!d.getHours() && !d.getMinutes()) return day;
  return `${day}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP])M/, (_, x) => ` ${x.toLowerCase()}m`)}`;
}

/** The small print after a task: due date, high priority, tag. */
export const details = (t: DocTask, made: number) =>
  [t.due != null ? `due ${when(t.due, made)}` : '', t.priority === 'high' ? 'high priority' : '', t.tag ? `#${t.tag}` : ''].filter(Boolean).join(', ');

/** The same, in pieces for the phone-sized PDF. "Today" keeps its date, since the file may be opened tomorrow. */
export function detailParts(t: DocTask, made: number): string[] {
  let due = t.due != null ? when(t.due, made) : '';
  if (t.due != null && new Date(t.due).toDateString() === new Date(made).toDateString()) due = due.replace(/^\w+/, 'Today');
  return [due, t.priority === 'high' ? (due ? 'High' : 'High priority') : '', // short beside a date, so it all fits one line
    t.tag ? `#${t.tag}` : ''].filter(Boolean);
}

const tidy = (lines: string[]) => lines.join('\n').trimEnd() + '\n';

export function toPlainText(d: ExportDoc): string {
  const out: string[] = [];
  for (const l of d.lists) {
    out.push(l.name.toUpperCase(), '');
    if (!l.tasks.length) out.push('No tasks');
    for (const t of l.tasks) { const more = details(t, d.made); out.push(`[${t.done ? 'x' : ' '}] ${t.title}${more ? ` (${more})` : ''}`); }
    out.push('', '');
  }
  for (const n of d.notes) {
    out.push((n.title || 'Untitled').toUpperCase(), '');
    if (n.calc?.length) out.push(...n.calc.map((c) => `${c.expr} = ${c.result}`), '');
    if (n.body) out.push(n.body, '');
    if (n.reminder) out.push(`Reminder: ${when(n.reminder, d.made)}`, '');
    out.push('');
  }
  return tidy(out);
}

/** Markdown with a short key at the top, exact dates and the time zone, so an assistant doesn't have to guess. */
export function toAssistant(d: ExportDoc, zone = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const what = [d.lists.length ? (d.lists.length === 1 ? 'a to-do list' : `${d.lists.length} to-do lists`) : '', d.notes.length ? (d.notes.length === 1 ? 'a note' : `${d.notes.length} notes`) : ''].filter(Boolean).join(' and ');
  const day = new Date(d.made).toLocaleDateString('en-US', { weekday: 'long' });
  const out = [`This is ${what || 'an empty export'} from my planner, Plan & Figure, as of ${day}, ${stamp(d.made)}.`];
  if (d.lists.length) out.push('"[ ]" is still to do and "[x]" is done.');
  out.push(`Dates are year-month-day with 24-hour times, in the ${zone} time zone.`, '');
  for (const l of d.lists) {
    const done = l.tasks.filter((t) => t.done).length;
    out.push(`## To-do list: ${l.name}`, '', `${l.tasks.length - done} to do, ${done} done`, '');
    for (const t of l.tasks) {
      const more = [t.due != null ? `due: ${stamp(t.due)}` : '', t.priority === 'high' ? 'priority: high' : '', t.tag ? `tag: ${t.tag}` : ''].filter(Boolean).join('; ');
      out.push(`- [${t.done ? 'x' : ' '}] ${t.title}${more ? ` (${more})` : ''}`);
    }
    out.push('');
  }
  for (const n of d.notes) {
    out.push(`## Note: ${n.title || 'Untitled'}`, '');
    if (n.calc?.length) out.push('Calculation:', '', ...n.calc.map((c) => `- ${c.expr} = ${c.result}`), '');
    if (n.body) out.push(noteMarkdown(n.body, n.format), '');
    if (n.reminder) out.push(`Reminder: ${stamp(n.reminder)}`, '');
  }
  return tidy(out);
}

/** "groceries-2026-12-23-0731.pdf": the list or note (or "lists"/"notes" for several), then when it was made, so the newest copy is easy to spot. */
export function fileName(d: ExportDoc, ext: string): string {
  const one = d.lists.length + d.notes.length === 1 ? d.lists[0]?.name ?? d.notes[0]?.title : '';
  const slug = (one ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  const made = new Date(d.made);
  const time = [made.getHours(), made.getMinutes()].map((n) => String(n).padStart(2, '0')).join('');
  return `${slug || (d.lists.length ? 'lists' : 'notes')}-${stamp(new Date(d.made).setHours(0, 0, 0, 0))}-${time}.${ext}`;
}
