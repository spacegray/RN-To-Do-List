import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextReminder, reminderLabel, taskFromUrl } from '../src/lib/emailReminders.ts';
import { dueText, reminderEmail } from '../supabase/functions/send-reminders/email.ts';

const id = 'dddddddd-0000-4000-8000-00000000000a';
const base = { task_id: id, title: 'Call mom', list_name: 'Tasks', due_at: '2026-12-25T17:00:00Z', tz: 'America/New_York' };

test('"Email me" steps through every choice and back to off', () => {
  const seen = [undefined as number | undefined];
  for (let i = 0; i < 4; i++) seen.push(nextReminder(seen.at(-1)));
  assert.deepEqual(seen, [undefined, 0, 60, 1440, undefined]);
  assert.equal(reminderLabel(60), '1 hour before');
});

test('the due time is in the person’s own time zone', () => {
  assert.equal(dueText(base.due_at, 'America/New_York'), 'Fri, Dec 25 at 12:00 PM');
  assert.equal(dueText(base.due_at, 'Nowhere/Land'), 'Fri, Dec 25 at 5:00 PM UTC');
});

test('the email shows the task, and a task can’t add its own HTML or headers', () => {
  const e = reminderEmail({ ...base, title: '<img src=x onerror=1> "hi"\r\nBcc: all@example.com', list_name: 'A & B' });
  assert.ok(!e.html.includes('<img src=x'));
  assert.ok(e.html.includes('&lt;img src=x onerror=1&gt; &quot;hi&quot;') && e.html.includes('A &amp; B'));
  assert.ok(!/[\r\n]/.test(e.subject));
  assert.ok(e.html.includes(`https://planandfigure.com/?task=${id}`) && e.text.includes('Due Fri, Dec 25 at 12:00 PM'));
  assert.ok(reminderEmail({ ...base, title: 'x'.repeat(500) }).subject.length <= 90);
});

test('a link from the email gives up its task id and leaves the rest of the address alone', () => {
  assert.deepEqual(taskFromUrl(`https://planandfigure.com/?task=${id}&code=abc#x`), { id, clean: '/?code=abc#x' });
  assert.deepEqual(taskFromUrl('https://planandfigure.com/?task=javascript:1'), { id: null, clean: '/' });
});
