/** The reminder email. Same look as supabase/templates/sign_in.html: tables and inline styles for Gmail, Outlook and Apple Mail. */
export type Reminder = { task_id: string; title: string; list_name: string; due_at: string; tz: string };

const SITE = 'https://planandfigure.com';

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
<body style="margin:0;padding:0;background:#EDEAE2;">
<div style="display:none;max-height:0;overflow:hidden;">Due ${escape(due)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EDEAE2;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border:2px solid #111111;border-radius:18px;overflow:hidden;">
      <tr><td style="background:#FAF8F3;border-bottom:3px solid #111111;padding:16px 22px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="44" valign="middle"><img src="${SITE}/brand/mark-192.png" width="40" height="40" alt="" style="display:block;border:0;"></td>
          <td valign="middle" style="padding-left:10px;font-family:'Bricolage Grotesque',Helvetica,Arial,sans-serif;font-size:24px;font-weight:800;letter-spacing:-0.5px;color:#111111;">Plan <span style="color:#4B2BFF;">&amp;</span> Figure</td>
          <td align="right" valign="middle" style="font-family:'Courier New',monospace;font-size:11px;letter-spacing:2px;color:#5F5E66;">REMINDER</td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:26px 22px 24px;font-family:Helvetica,Arial,sans-serif;color:#111111;">
        <p style="margin:0 0 10px;font-size:15px;line-height:1.5;color:#3D3B45;">Here's the reminder you asked for:</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border:2px solid #111111;border-radius:14px;background:#FFFDF6;"><tr>
          <td width="26" valign="top" style="padding:18px 0 18px 16px;"><div style="width:20px;height:20px;border:2px solid #111111;border-radius:6px;background:#FFFFFF;"></div></td>
          <td valign="top" style="padding:15px 16px 16px 12px;">
            <h1 style="margin:0 0 6px;font-size:21px;line-height:1.3;word-break:break-word;">${escape(title)}</h1>
            <p style="margin:0;font-family:'Courier New',monospace;font-size:14px;line-height:1.5;color:#3D3B45;"><strong>Due ${escape(due)}</strong><br>${escape(list)}</p>
          </td>
        </tr></table>
        <a href="${link}" style="display:inline-block;padding:13px 22px;border:2px solid #111111;border-radius:999px;background:#D8F55B;color:#111111;font-size:15px;font-weight:bold;text-decoration:none;">Open Plan &amp; Figure</a>
        <p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#5F5E66;">You turned on &ldquo;Email me&rdquo; for this task. To stop it, open the task and tap &ldquo;Email me&rdquo; until it says off.</p>
      </td></tr>
      <tr><td style="background:#111111;padding:14px 22px;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#FAF8F3;">
        <strong>Plan &amp; Figure</strong> &nbsp;·&nbsp; <a href="${SITE}" style="color:#FAF8F3;">planandfigure.com</a><br>
        Questions? <a href="mailto:support@planandfigure.com" style="color:#D8F55B;">support@planandfigure.com</a><br>
        <a href="${SITE}/privacy" style="color:#FAF8F3;">Privacy</a> &nbsp;·&nbsp; <a href="${SITE}/terms" style="color:#FAF8F3;">Terms</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
