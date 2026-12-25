/** The reminder email. The logo and bell are pictures in public/brand, drawn from assets/brand/email-*.svg. Tables and inline styles for Gmail, Outlook and Apple Mail. */
export type Reminder = { task_id: string; title: string; list_name: string; due_at: string; tz: string };

const SITE = 'https://planandfigure.com';
const FONT = 'Helvetica,Arial,sans-serif';

const escape = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
/** One line, no control characters: subjects can't hold line breaks. */
const oneLine = (s: string) => s.replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim();
const short = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('').trimEnd()}…` : s);

/** "Fri, Dec 25 at 12:00 PM" in the person's own time zone (UTC, and saying so, if it isn't one we know). */
export function dueText(iso: string, tz: string): string {
  const at = new Date(iso);
  const say = (timeZone: string) => {
    const day = at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone });
    const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).replace(/\u202f/g, ' ');
    return `${day} at ${time}`;
  };
  try { return say(tz); } catch { return `${say('UTC')} UTC`; }
}

export function reminderEmail(r: Reminder): { subject: string; html: string; text: string } {
  const title = oneLine(r.title);
  const list = oneLine(r.list_name);
  const due = dueText(r.due_at, r.tz);
  const link = `${SITE}/?task=${encodeURIComponent(r.task_id)}`;
  const subject = `Reminder: ${short(title, 80)}`;
  const text = `${title}\nDue ${due}\nList: ${list}\n\nOpen Plan & Figure: ${link}\n\nYou asked for this email. To stop it, open the task and tap "Email me" until it says off.\nQuestions? support@planandfigure.com\n`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F4F1EA;">
<div style="display:none;max-height:0;overflow:hidden;">Due ${escape(due)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F1EA;">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2DDD1;border-radius:20px;font-family:${FONT};color:#111111;">
      <tr><td style="padding:28px 28px 0;">
        <a href="${SITE}" style="text-decoration:none;color:#111111;"><img src="${SITE}/brand/email-logo.png" width="190" alt="Plan &amp; Figure" style="display:block;border:0;width:190px;height:auto;font-family:${FONT};font-size:22px;font-weight:bold;color:#111111;"></a>
      </td></tr>
      <tr><td style="padding:28px 28px 0;font-size:16px;line-height:1.5;color:#3D3B45;">Here&rsquo;s the reminder you asked for.</td></tr>
      <tr><td style="padding:14px 28px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#D8F55B;border-radius:16px;"><tr>
          <td valign="middle" style="padding:20px 8px 20px 20px;">
            <h1 style="margin:0 0 6px;font-size:24px;line-height:1.25;font-weight:bold;letter-spacing:-0.3px;word-break:break-word;color:#111111;">${escape(title)}</h1>
            <p style="margin:0;font-size:15px;line-height:1.5;color:#111111;">Due ${escape(due)}</p>
            <p style="margin:0;font-size:14px;line-height:1.5;color:#3D4A12;">List: ${escape(list)}</p>
          </td>
          <td width="48" valign="middle" style="padding:20px 20px 20px 8px;"><img src="${SITE}/brand/email-bell.png" width="48" height="48" alt="" style="display:block;border:0;"></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:22px 28px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#111111;border-radius:999px;">
          <a href="${link}" style="display:inline-block;padding:14px 26px;font-size:16px;line-height:20px;font-weight:bold;color:#FFFFFF;text-decoration:none;">Open this task</a>
        </td></tr></table>
      </td></tr>
      <tr><td style="padding:24px 28px 28px;font-size:13px;line-height:1.5;color:#5F5E66;">You turned on &ldquo;Email me&rdquo; for this task. To stop it, open the task and tap &ldquo;Email me&rdquo; until it says off.</td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;"><tr>
      <td align="center" style="padding:20px 16px 0;font-family:${FONT};font-size:13px;line-height:1.7;color:#5F5E66;">
        Questions? <a href="mailto:support@planandfigure.com" style="color:#111111;">support@planandfigure.com</a><br>
        <a href="${SITE}" style="color:#5F5E66;">planandfigure.com</a> &nbsp;·&nbsp; <a href="${SITE}/privacy" style="color:#5F5E66;">Privacy</a> &nbsp;·&nbsp; <a href="${SITE}/terms" style="color:#5F5E66;">Terms</a>
      </td></tr></table>
  </td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
