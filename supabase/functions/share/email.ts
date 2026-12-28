/** The invitation. Same look as the reminder email. It holds only names and the doc's title, never what the host wrote. */
export type Invite = { host: string; name: string; title: string; kind: 'trip' | 'bill'; token: string };

const SITE = 'https://planandfigure.com';
const FONT = 'Helvetica,Arial,sans-serif';
const escape = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
/** One short line without web addresses: an invitation mustn't carry someone's advert. */
export const safe = (s: string, max: number) => {
  const v = s.replace(/\p{Cc}+/gu, ' ').replace(/(https?:\/\/|www\.)\S*/gi, ' ').replace(/\b[\w-]+(\.[\w-]+)*\.(com|net|org|io|co|ru|cn|xyz|top|info|biz|link|shop|site|online|app|me|ly)\b\S*/gi, ' ').replace(/\s+/g, ' ').trim();
  return [...v].length > max ? `${[...v].slice(0, max - 1).join('').trimEnd()}…` : v;
};
export const guestLink = (token: string) => `${SITE}/#shared=${token}`;

export function inviteEmail(i: Invite): { subject: string; html: string; text: string; link: string } {
  const host = safe(i.host, 40) || 'Someone';
  const name = safe(i.name, 40);
  const title = safe(i.title, 60) || (i.kind === 'trip' ? 'a trip' : 'a bill');
  const link = guestLink(i.token);
  const what = i.kind === 'trip' ? 'a trip itinerary' : 'a split bill';
  const can = i.kind === 'trip' ? 'See the plan, react and leave comments. You don\'t need an account.' : 'See your share and how to pay. You don\'t need an account.';
  const subject = i.kind === 'trip' ? `${host} shared a trip with you: ${title}` : `${host} shared a bill with you: ${title}`;
  const text = `${name ? `Hi ${name},\n\n` : ''}${host} shared ${what} with you on Plan & Figure.\n\n${title}\n${link}\n\n${can}\n\nThis link is just for you, so please don't forward it.\nDon't know ${host}, or don't want these emails? Stop them here: ${link}&stop=1\nQuestions? support@planandfigure.com\n`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F4F1EA;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(can)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F1EA;">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2DDD1;border-radius:20px;font-family:${FONT};color:#111111;">
      <tr><td style="padding:28px 28px 0;">
        <a href="${SITE}" style="text-decoration:none;color:#111111;"><img src="${SITE}/brand/email-logo.png" width="190" alt="Plan &amp; Figure" style="display:block;border:0;width:190px;height:auto;font-family:${FONT};font-size:22px;font-weight:bold;color:#111111;"></a>
      </td></tr>
      <tr><td style="padding:28px 28px 0;font-size:16px;line-height:1.5;color:#3D3B45;">${name ? `Hi ${escape(name)},<br>` : ''}${escape(host)} shared ${what} with you.</td></tr>
      <tr><td style="padding:14px 28px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#D8F55B;border-radius:16px;"><tr><td style="padding:20px;">
          <h1 style="margin:0 0 6px;font-size:24px;line-height:1.25;font-weight:bold;letter-spacing:-0.3px;word-break:break-word;color:#111111;">${escape(title)}</h1>
          <p style="margin:0;font-size:15px;line-height:1.5;color:#111111;">${escape(can)}</p>
        </td></tr></table>
      </td></tr>
      <tr><td style="padding:22px 28px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#111111;border-radius:999px;">
          <a href="${link}" style="display:inline-block;padding:14px 26px;font-size:16px;line-height:20px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${i.kind === 'trip' ? 'See the trip' : 'See the bill'}</a>
        </td></tr></table>
      </td></tr>
      <tr><td style="padding:24px 28px 28px;font-size:13px;line-height:1.5;color:#5F5E66;">This link is just for you, so please don&rsquo;t forward it. Don&rsquo;t know ${escape(host)}, or don&rsquo;t want these emails? <a href="${link}&amp;stop=1" style="color:#111111;">Stop them</a>.</td></tr>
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
  return { subject, html, text, link };
}
