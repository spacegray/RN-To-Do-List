/** The choices for "Email me", in the order the button steps through them (undefined is off). */
const STEPS: (number | undefined)[] = [undefined, 0, 60, 1440];

export const nextReminder = (minutes: number | undefined) => STEPS[(STEPS.indexOf(minutes) + 1) % STEPS.length];

export const reminderLabel = (minutes: number | undefined) =>
  minutes === undefined ? 'Off' : minutes === 0 ? 'When it’s due' : minutes === 60 ? '1 hour before' : '1 day before';

/** The task id in a reminder email's link (planandfigure.com/?task=…), and the address without it. */
export function taskFromUrl(href: string): { id: string | null; clean: string } {
  const url = new URL(href);
  const raw = url.searchParams.get('task');
  url.searchParams.delete('task');
  const id = raw && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw) ? raw.toLowerCase() : null;
  return { id, clean: url.pathname + url.search + url.hash };
}
