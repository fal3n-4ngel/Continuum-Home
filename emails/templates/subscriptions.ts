import { htmlDoc, wrap, header, footer, title, pill, previewBanner } from "../layout";
import { inr2 } from "../format";
import { COLORS } from "../theme";
import { formatBillingCycleLabel } from "@/lib/finance";
import type { BillingCycle, CustomIntervalUnit } from "@/lib/firebase/validators/subscription.schema";

export interface UpcomingRenewal {
  name: string;
  icon: string | null;
  cost: number;
  billingCycle: BillingCycle;
  customIntervalValue?: number | null;
  customIntervalUnit?: CustomIntervalUnit | null;
  nextBillingDate: string;
  daysUntil: number;
}

export interface SubscriptionsEmailData {
  renewals: UpcomingRenewal[];
  appUrl: string;
  unsubscribeUrl?: string;
  isPreview?: boolean;
}

const SWISS_GREEN = COLORS.swissGreen;
const SWISS_GREEN_SOFT = COLORS.swissSoft;
const SWISS_GREEN_PILL = COLORS.swissPill;
const SWISS_GREEN_BORDER = COLORS.swissBorder;

function urgencyLabel(daysUntil: number): string {
  if (daysUntil <= 0) return "RENEWING TODAY";
  return `RENEWING IN ${daysUntil} DAY${daysUntil === 1 ? "" : "S"}`;
}

function renewalRow(sub: UpcomingRenewal, isLast: boolean): string {
  const cycleLabel = formatBillingCycleLabel(sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
  const borderStyle = isLast ? "" : "border-bottom:1px solid #EEF1EE;";
  return `
              <tr>
                <td style="padding:15px 20px;${borderStyle}">
                  <table width="100%" cellpadding="0" cellspacing="0"><tr>
                    <td align="left" valign="middle">
                      <table cellpadding="0" cellspacing="0"><tr>
                        <td align="center" valign="middle" style="font-size:18px;width:38px;height:38px;background-color:${SWISS_GREEN_SOFT};border:1px solid ${SWISS_GREEN_BORDER};border-radius:10px;">
                          ${sub.icon || "💳"}
                        </td>
                        <td valign="middle" style="padding-left:14px;">
                          <div class="font-sans txt-main" style="font-size:14px;font-weight:600;line-height:1.25;">${sub.name}</div>
                          <div class="font-mono" style="font-size:9px;font-weight:600;letter-spacing:0.5px;color:${SWISS_GREEN};-webkit-text-fill-color:${SWISS_GREEN};background-color:${SWISS_GREEN_PILL};border:1px solid ${SWISS_GREEN_BORDER};padding:2px 8px;border-radius:9999px;margin-top:5px;display:inline-block;">${urgencyLabel(sub.daysUntil)}</div>
                        </td>
                      </tr></table>
                    </td>
                    <td align="right" valign="middle" style="padding-left:12px;">
                      <div class="font-sans txt-main" style="font-size:15px;font-weight:600;line-height:1.25;">${inr2(sub.cost)}</div>
                      <div class="font-sans txt-muted" style="font-size:11px;font-weight:400;margin-top:4px;white-space:nowrap;">${cycleLabel} · ${sub.nextBillingDate}</div>
                    </td>
                  </tr></table>
                </td>
              </tr>`;
}

export function buildSubscriptionsEmail(data: SubscriptionsEmailData): { subject: string; html: string } {
  const totalDue = data.renewals.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
  const count = data.renewals.length;
  const earliestDate = data.renewals
    .map((r) => r.nextBillingDate)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))[0];

  const summaryCard = `
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${SWISS_GREEN_SOFT};border:1px solid ${SWISS_GREEN_BORDER};border-radius:12px;margin-bottom:14px;">
              <tr><td style="padding:16px 20px;">
                <table width="100%" cellpadding="0" cellspacing="0"><tr>
                  <td align="left" valign="middle">
                    <div class="font-mono" style="font-size:9px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:${SWISS_GREEN};-webkit-text-fill-color:${SWISS_GREEN};">Total Upcoming · ${count} ${count === 1 ? "Renewal" : "Renewals"}</div>
                    <div class="font-sans txt-main" style="font-size:24px;font-weight:700;letter-spacing:-0.02em;margin-top:4px;">${inr2(totalDue)}</div>
                  </td>
                  ${earliestDate ? `
                  <td align="right" valign="middle">
                    <div class="font-mono" style="font-size:9px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:${SWISS_GREEN};-webkit-text-fill-color:${SWISS_GREEN};">Next Charge</div>
                    <div class="font-mono txt-main" style="font-size:13px;font-weight:600;margin-top:5px;">${earliestDate}</div>
                  </td>` : ""}
                </tr></table>
              </td></tr>
            </table>`;

  const renewalsListCard = `
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFFFFF;border:1px solid #E5EAE6;border-radius:12px;margin-bottom:12px;">
              ${data.renewals.map((r, i) => renewalRow(r, i === data.renewals.length - 1)).join("")}
            </table>`;

  const body = wrap(`
${header(pill("Renewal Alert", SWISS_GREEN))}${data.isPreview ? previewBanner() : ""}
${title("Upcoming Renewals", "A calm heads-up on subscriptions renewing in the next 2–3 days.")}

        <tr><td>
          ${summaryCard}
          ${renewalsListCard}
        </td></tr>
${footer({
    ctaHref: `${data.appUrl.replace(/\/$/, "")}/dashboard?tab=expenses`,
    ctaLabel: "Manage Subscriptions",
    note: "Automated renewal reminder from Continuum Home.",
    unsubscribe: data.unsubscribeUrl
      ? { url: data.unsubscribeUrl, label: "Unsubscribe from renewal alerts" }
      : undefined,
  })}
  `);

  const names = data.renewals.map((r) => r.name).slice(0, 3).join(", ");
  const preheader = `${data.renewals.length} upcoming renewal${data.renewals.length === 1 ? "" : "s"}${names ? `: ${names}` : ""}`;

  return {
    subject: `Alert: ${data.renewals.length} Upcoming Subscription Renewals`,
    html: htmlDoc("Upcoming Renewals", body, preheader),
  };
}

export interface FamilyMemberSubscriptionEmailData {
  subscription: UpcomingRenewal;
  memberName: string;
  memberShare: number;
  totalMembers: number;
  ownerEmail: string;
  isContinuumUser: boolean;
  appUrl: string;
  unsubscribeUrl?: string;
}

export function buildFamilyMemberSubscriptionEmail(
  data: FamilyMemberSubscriptionEmailData
): { subject: string; html: string } {
  const { subscription: sub, memberName, memberShare, totalMembers, ownerEmail, isContinuumUser } = data;
  const baseUrl = data.appUrl.replace(/\/$/, "");
  const badgeLabel = isContinuumUser ? "Continuum Member" : "Family Plan";
  const badgeColor = isContinuumUser ? COLORS.ink : SWISS_GREEN;

  const cycleLabel = formatBillingCycleLabel(sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);

  const shareCard = `
            <table width="100%" class="bento-card" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
              <tr><td style="padding:20px;">
                <table width="100%" cellpadding="0" cellspacing="0"><tr>
                  <td align="left" valign="middle">
                    <table cellpadding="0" cellspacing="0"><tr>
                      <td align="center" valign="middle" style="font-size:20px;width:42px;height:42px;background-color:${SWISS_GREEN_SOFT};border:1px solid ${SWISS_GREEN_BORDER};border-radius:10px;">
                        ${sub.icon || "💳"}
                      </td>
                      <td valign="middle" style="padding-left:14px;">
                        <div class="font-sans txt-main" style="font-size:15px;font-weight:600;line-height:1.2;">${sub.name}</div>
                        <div class="font-mono" style="font-size:9px;font-weight:600;letter-spacing:0.5px;color:${SWISS_GREEN};-webkit-text-fill-color:${SWISS_GREEN};background-color:${SWISS_GREEN_PILL};border:1px solid ${SWISS_GREEN_BORDER};padding:2px 8px;border-radius:9999px;margin-top:6px;display:inline-block;">${urgencyLabel(sub.daysUntil)}</div>
                      </td>
                    </tr></table>
                  </td>
                  <td align="right" valign="middle">
                    <div class="font-mono txt-muted" style="font-size:9px;text-transform:uppercase;letter-spacing:0.6px;">Your Share</div>
                    <div class="font-sans txt-main" style="font-size:20px;font-weight:700;margin-top:2px;">${inr2(memberShare)}</div>
                    <div class="font-sans txt-muted" style="font-size:11px;font-weight:500;margin-top:4px;">Total ${inr2(sub.cost)} / ${totalMembers} • ${sub.nextBillingDate}</div>
                  </td>
                </tr></table>
              </td></tr>
            </table>`;

  const continuumPerkBox = isContinuumUser
    ? `
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${SWISS_GREEN_SOFT};border:1px solid ${SWISS_GREEN_BORDER};border-radius:12px;margin-bottom:16px;">
              <tr><td style="padding:14px 18px;">
                <div class="font-mono txt-main" style="font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">Visible in Your Continuum App</div>
                <p class="font-sans txt-muted" style="font-size:12px;margin:6px 0 0 0;line-height:1.5;">
                  You can also view this plan under <strong>Subscriptions → Shared With You</strong> in Continuum Home and log your ${inr2(memberShare)} payment in 1 click after paying ${ownerEmail}.
                </p>
              </td></tr>
            </table>`
    : `
            <p class="font-sans txt-muted" style="font-size:11px;margin:4px 0 12px 0;line-height:1.5;text-align:center;">
              Want to track your own shared bills &amp; renewals? <a href="${baseUrl}" style="color:${COLORS.ink};text-decoration:underline;">Continuum Home</a> is a free, encrypted personal finance dashboard.
            </p>`;

  const body = wrap(`
${header(pill(badgeLabel, badgeColor))}
${title(
    `${sub.name} — Payment Reminder`,
    `Hi ${memberName}, ${sub.name} (${cycleLabel.toLowerCase()}) renews in ${sub.daysUntil} days. Your share is ${inr2(memberShare)} — please pay ${ownerEmail} before ${sub.nextBillingDate}.`
  )}
        <tr><td>
          ${shareCard}
          ${continuumPerkBox}
        </td></tr>
${footer({
    ctaHref: isContinuumUser ? `${baseUrl}/dashboard?tab=expenses` : baseUrl,
    ctaLabel: isContinuumUser ? "View in Subscriptions & Log Payment" : "Learn About Continuum Home",
    note: `Automated payment reminder sent on behalf of ${ownerEmail}.`,
    unsubscribe: data.unsubscribeUrl
      ? { url: data.unsubscribeUrl, label: isContinuumUser ? "Unsubscribe from subscription alerts" : "Unsubscribe from these reminders" }
      : undefined,
  })}
  `);

  const preheader = `Reminder: pay ${ownerEmail} ${inr2(memberShare)} for ${sub.name} (renews in ${sub.daysUntil} days).`;

  return {
    subject: `Payment Reminder: ${sub.name} (${inr2(memberShare)}) due to ${ownerEmail}`,
    html: htmlDoc(`${sub.name} Payment Reminder`, body, preheader),
  };
}
