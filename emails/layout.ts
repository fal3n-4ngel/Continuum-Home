import { EMAIL_CSS, COLORS } from "./theme";

export interface FooterOptions {
  ctaHref: string;
  ctaLabel: string;
  note: string;
  unsubscribe?: { url: string; label: string };
}

export function htmlDoc(title: string, body: string, preheader?: string): string {
  const preheaderHtml = preheader
    ? `<div style="display:none;font-size:1px;color:${COLORS.canvas};line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta charset="utf-8">
  <title>${title}</title>
  <style>${EMAIL_CSS}</style>
</head>
<body class="font-sans" style="background-color:${COLORS.canvas};margin:0;padding:0;">
  ${preheaderHtml}
  ${body}
</body>
</html>`;
}

export function brandMarkHtml(): string {
  return `<table cellpadding="0" cellspacing="0" style="display:inline-table;vertical-align:middle;margin-right:9px;">
    <tr>
      <td style="width:7px;height:7px;background-color:${COLORS.ink};border-radius:2.5px;font-size:0;line-height:0;">&nbsp;</td>
      <td style="width:2.5px;font-size:0;line-height:0;">&nbsp;</td>
      <td style="width:7px;height:7px;background-color:${COLORS.ochre};border-radius:2.5px;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr><td colspan="3" style="height:2.5px;font-size:0;line-height:0;">&nbsp;</td></tr>
    <tr>
      <td style="width:7px;height:7px;background-color:${COLORS.ochre};border-radius:2.5px;font-size:0;line-height:0;">&nbsp;</td>
      <td style="width:2.5px;font-size:0;line-height:0;">&nbsp;</td>
      <td style="width:7px;height:7px;background-color:${COLORS.ink};border-radius:2.5px;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
  </table>`;
}

export function wrap(bodyRows: string, maxWidth = 680): string {
  return `
  <table width="100%" bgcolor="${COLORS.canvas}" cellpadding="0" cellspacing="0" style="background-color:${COLORS.canvas};background-image:linear-gradient(${COLORS.canvas},${COLORS.canvas})!important;">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="100%" style="max-width:${maxWidth}px;" cellpadding="0" cellspacing="0">
        ${bodyRows}
      </table>
    </td></tr>
  </table>`;
}

export function header(rightHtml: string): string {
  return `
          <tr>
            <td style="border-bottom:1px solid ${COLORS.hairline};padding-bottom:16px;">
              <table width="100%" cellpadding="0" cellspacing="0"><tr>
                <td align="left" style="font-size:15px;font-weight:600;">
                  ${brandMarkHtml()}<span class="txt-main font-sans" style="font-size:15px;font-weight:600;letter-spacing:-0.3px;vertical-align:middle;">Continuum Home</span>
                </td>
                <td align="right">${rightHtml}</td>
              </tr></table>
            </td>
          </tr>
          <tr><td height="28"></td></tr>`;
}

export function pill(label: string, bg: string): string {
  return `<span class="font-mono txt-white" style="font-size:9px;font-weight:700;background-color:${bg};background-image:linear-gradient(${bg},${bg});padding:4px 10px;border-radius:9999px;text-transform:uppercase;letter-spacing:0.8px;">${label}</span>`;
}

export function dateStamp(text: string): string {
  return `<span class="txt-muted font-mono" style="font-size:11px;letter-spacing:0.4px;">${text}</span>`;
}

export function previewBanner(): string {
  return `
          <tr><td style="background-color:${COLORS.warnBg};background-image:linear-gradient(${COLORS.warnBg},${COLORS.warnBg});border:1px solid ${COLORS.warnBorder};border-radius:12px;padding:10px 16px;">
            <span style="font-size:11px;font-weight:700;color:${COLORS.warnInk};font-family:ui-monospace,monospace;">⚡ EMAIL PREVIEW — Sample data only. Not your real data.</span>
          </td></tr>
          <tr><td height="20"></td></tr>`;
}

export function footer({ ctaHref, ctaLabel, note, unsubscribe }: FooterOptions): string {
  const unsubRow = unsubscribe
    ? `
              <p class="font-sans txt-muted" style="font-size:11px;margin-top:8px;"><a href="${unsubscribe.url}" style="color:${COLORS.muted};text-decoration:underline;">${unsubscribe.label}</a></p>`
    : "";

  return `
          <tr>
            <td align="center" style="padding:40px 0 24px 0;border-top:1px solid ${COLORS.hairline};display:block;">
              <a href="${ctaHref}" class="btn-primary font-sans">${ctaLabel}</a>
              <p class="font-sans txt-muted" style="font-size:11px;margin-top:16px;">${note}</p>${unsubRow}
            </td>
          </tr>`;
}

export function sectionHeading(text: string, marginTop = 16): string {
  return `
        <tr><td align="left">
          <h2 class="font-serif txt-main" style="font-size:21px;font-weight:600;letter-spacing:-0.01em;margin:${marginTop}px 0 14px 0;">${text}</h2>
        </td></tr>`;
}

export function title(heading: string, subtitle: string): string {
  return `
        <tr><td align="left">
          <h1 class="font-serif txt-main" style="font-size:30px;font-weight:600;margin:0 0 6px 0;letter-spacing:-0.02em;line-height:1.15;">${heading}</h1>
          <p class="font-sans txt-muted" style="font-size:13px;margin:0 0 24px 0;">${subtitle}</p>
        </td></tr>`;
}
