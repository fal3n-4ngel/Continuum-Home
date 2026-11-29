import { env, resolveEmailRecipient } from "@/lib/utils";

export interface SendResendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  apiKey?: string;
}

export async function sendResendEmail(
  opts: SendResendEmailOptions
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = opts.apiKey || env.RESEND_API_KEY;
  if (!apiKey || !opts.to) {
    return { ok: false, error: "Resend API key or recipient missing" };
  }

  const { to: recipient, subjectPrefix } = resolveEmailRecipient(opts.to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.CRON_SENDER_EMAIL,
      to: [recipient],
      subject: `${subjectPrefix}${opts.subject}`,
      html: opts.html,
      ...(opts.text ? { text: opts.text } : {}),
      ...(opts.headers && Object.keys(opts.headers).length > 0 ? { headers: opts.headers } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "Unknown Resend error");
    return { ok: false, error: errText };
  }

  return { ok: true };
}
