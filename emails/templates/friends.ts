import { htmlDoc, wrap, header, pill, title, footer } from "../layout";
import { COLORS } from "../theme";
import { inr2 } from "../format";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface FriendNotificationEmailData {
  subject: string;
  badgeLabel: string;
  badgeColor?: string;
  accentColor?: string;
  heading: string;
  subtitle: string;
  cardLabel: string;
  cardTitle: string;
  cardSubtitle?: string | null;
  ctaLabel: string;
  ctaPath?: string;
  note: string;
  appUrl: string;
  unsubscribeUrl?: string;
}

export function buildFriendNotificationEmail(
  data: FriendNotificationEmailData
): { subject: string; html: string } {
  let baseUrl = data.appUrl;
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const ctaHref = `${baseUrl}${data.ctaPath || "/dashboard?tab=expenses"}`;
  const badgeColor = data.badgeColor || COLORS.swissGreen;

  const card = `
            <table width="100%" class="bento-card" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
              <tr><td style="padding:20px;">
                <div class="font-mono" style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:${COLORS.swissGreen};-webkit-text-fill-color:${COLORS.swissGreen};">${escapeHtml(data.cardLabel)}</div>
                <div class="font-sans txt-main" style="font-size:16px;font-weight:600;margin-top:6px;">${escapeHtml(data.cardTitle)}</div>
                ${
                  data.cardSubtitle
                    ? `<div class="font-sans txt-muted" style="font-size:12px;margin-top:4px;line-height:1.5;">${escapeHtml(data.cardSubtitle)}</div>`
                    : ""
                }
              </td></tr>
            </table>`;

  const body = wrap(`
${header(pill(escapeHtml(data.badgeLabel), badgeColor))}
${title(escapeHtml(data.heading), escapeHtml(data.subtitle))}
        <tr><td>
          ${card}
        </td></tr>
${footer({
    ctaHref,
    ctaLabel: escapeHtml(data.ctaLabel),
    note: escapeHtml(data.note),
    unsubscribe: data.unsubscribeUrl
      ? { url: data.unsubscribeUrl, label: "Unsubscribe from expense & split alerts" }
      : undefined,
  })}
  `);

  return {
    subject: data.subject,
    html: htmlDoc(data.subject, body, data.subtitle),
  };
}

export interface SplitCreatedEmailData {
  expenseTitle: string;
  totalAmount: number;
  friendShare: number;
  category?: string | null;
  date?: string | null;
  ownerName?: string | null;
  ownerEmail: string;
  friendName?: string | null;
  isContinuumUser: boolean;
  appUrl: string;
  unsubscribeUrl?: string;
}

export function buildSplitCreatedEmail(
  data: SplitCreatedEmailData
): { subject: string; html: string } {
  let baseUrl = data.appUrl;
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const ownerDisplay = data.ownerName?.trim() || data.ownerEmail;
  const greetingName = data.friendName?.trim() || "there";
  const badgeLabel = data.isContinuumUser ? "New Split" : "Shared Expense";
  const badgeColor = data.isContinuumUser ? COLORS.swissGreen : COLORS.ochre;

  const metaParts: string[] = [];
  if (data.category) metaParts.push(escapeHtml(data.category));
  if (data.date) metaParts.push(escapeHtml(data.date));
  const metaLine = metaParts.join(" • ");

  const splitCard = `
            <table width="100%" class="bento-card" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
              <tr><td style="padding:20px;">
                <table width="100%" cellpadding="0" cellspacing="0"><tr>
                  <td align="left" valign="middle">
                    <div class="font-mono" style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:${COLORS.swissGreen};-webkit-text-fill-color:${COLORS.swissGreen};">Shared Expense</div>
                    <div class="font-sans txt-main" style="font-size:16px;font-weight:600;line-height:1.3;margin-top:4px;">${escapeHtml(data.expenseTitle)}</div>
                    ${
                      metaLine
                        ? `<div class="font-mono" style="font-size:9px;font-weight:600;color:${COLORS.swissGreen};-webkit-text-fill-color:${COLORS.swissGreen};background-color:${COLORS.swissPill};border:1px solid ${COLORS.swissBorder};padding:2px 8px;border-radius:9999px;margin-top:8px;display:inline-block;">${metaLine}</div>`
                        : ""
                    }
                  </td>
                  <td align="right" valign="middle" style="padding-left:16px;">
                    <div class="font-mono txt-muted" style="font-size:9px;text-transform:uppercase;letter-spacing:0.6px;">Your Share</div>
                    <div class="font-sans txt-main" style="font-size:20px;font-weight:700;margin-top:2px;">${inr2(data.friendShare)}</div>
                    <div class="font-sans txt-muted" style="font-size:11px;font-weight:500;margin-top:4px;">Total ${inr2(data.totalAmount)}</div>
                  </td>
                </tr></table>
              </td></tr>
            </table>`;

  const continuumPerkBox = data.isContinuumUser
    ? `
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${COLORS.swissSoft};border:1px solid ${COLORS.swissBorder};border-radius:12px;margin-bottom:16px;">
              <tr><td style="padding:14px 18px;">
                <div class="font-mono txt-main" style="font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">Visible in Your Continuum App</div>
                <p class="font-sans txt-muted" style="font-size:12px;margin:6px 0 0 0;line-height:1.5;">
                  You can view this balance under <strong>Expenses → Splits</strong> in Continuum Home and settle your ${inr2(data.friendShare)} share in 1 click after paying ${escapeHtml(ownerDisplay)}.
                </p>
              </td></tr>
            </table>`
    : `
            <p class="font-sans txt-muted" style="font-size:11px;margin:4px 0 12px 0;line-height:1.5;text-align:center;">
              Want to track your own shared expenses &amp; splits? <a href="${baseUrl}" style="color:${COLORS.ink};text-decoration:underline;">Continuum Home</a> is a free, encrypted personal finance dashboard.
            </p>`;

  const subtitle = `Hi ${greetingName}, ${ownerDisplay} split "${data.expenseTitle}" with you. Your share is ${inr2(data.friendShare)} out of ${inr2(data.totalAmount)}.`;
  const preheader = `${ownerDisplay} split "${data.expenseTitle}" with you — your share is ${inr2(data.friendShare)}.`;

  const body = wrap(`
${header(pill(badgeLabel, badgeColor))}
${title("New Expense Split", escapeHtml(subtitle))}
        <tr><td>
          ${splitCard}
          ${continuumPerkBox}
        </td></tr>
${footer({
    ctaHref: data.isContinuumUser ? `${baseUrl}/dashboard?tab=expenses` : baseUrl,
    ctaLabel: data.isContinuumUser ? "View in Splits & Settle" : "Learn About Continuum Home",
    note: `Split notification sent on behalf of ${escapeHtml(ownerDisplay)}.`,
    unsubscribe: data.unsubscribeUrl
      ? {
          url: data.unsubscribeUrl,
          label: data.isContinuumUser ? "Unsubscribe from expense & split alerts" : "Unsubscribe from these alerts",
        }
      : undefined,
  })}
  `);

  return {
    subject: `${ownerDisplay} split "${data.expenseTitle}" with you (${inr2(data.friendShare)})`,
    html: htmlDoc("New Expense Split", body, preheader),
  };
}
