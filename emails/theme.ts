export const EMAIL_CSS = `
    :root { color-scheme: light; supported-color-schemes: light; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background-color: #FFFFFF !important; -webkit-font-smoothing: antialiased; }
    table { border-collapse: collapse; border-spacing: 0; }
    .txt-main       { color: #111111 !important; -webkit-text-fill-color: #111111 !important; }
    .txt-muted      { color: #626863 !important; -webkit-text-fill-color: #626863 !important; }
    .txt-terracotta { color: #5B7A67 !important; -webkit-text-fill-color: #5B7A67 !important; }
    .txt-ochre      { color: #7E95AB !important; -webkit-text-fill-color: #7E95AB !important; }
    .txt-green      { color: #16a34a !important; -webkit-text-fill-color: #16a34a !important; }
    .txt-red        { color: #dc2626 !important; -webkit-text-fill-color: #dc2626 !important; }
    .txt-white      { color: #FFFFFF !important; -webkit-text-fill-color: #FFFFFF !important; }
    .txt-warn       { color: #8A5410 !important; -webkit-text-fill-color: #8A5410 !important; }
    .font-sans      { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .font-serif     { font-family: Georgia, "Times New Roman", serif; font-style: normal; }
    .font-mono      { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .bento-card {
      background-color: #FFFFFF !important;
      background-image: linear-gradient(#FFFFFF, #FFFFFF) !important;
      border: 1px solid #E5EAE6;
      border-radius: 12px;
    }
    .btn-primary {
      display: inline-block;
      background-color: #111111 !important;
      background-image: linear-gradient(#111111, #111111) !important;
      color: #FFFFFF !important; -webkit-text-fill-color: #FFFFFF !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 12px; font-weight: 600;
      letter-spacing: 0.2px;
      text-decoration: none; padding: 12px 28px; border-radius: 9999px;
    }
    .mobile-only { display: none; max-height: 0; overflow: hidden; mso-hide: all; }
    @media only screen and (max-width: 560px) {
      .stack-tile { display: block !important; width: 100% !important; margin-bottom: 10px !important; }
      .stack-spacer { display: none !important; width: 0 !important; height: 0 !important; }
      .hide-mobile { display: none !important; }
      .mobile-only { display: block !important; max-height: none !important; overflow: visible !important; }
    }
    .cat-bar-bg {
      height: 6px;
      background-color: #EAF2ED !important;
      background-image: linear-gradient(#EAF2ED, #EAF2ED) !important;
      border-radius: 9999px; overflow: hidden;
    }
    .cat-bar {
      height: 100%;
      background-color: #2F5E47 !important;
      background-image: linear-gradient(#2F5E47, #2F5E47) !important;
      border-radius: 9999px;
    }`;

export const COLORS = {
  canvas: "#FFFFFF",
  card: "#FFFFFF",
  ink: "#111111",
  muted: "#626863",
  hairline: "#E5EAE6",
  rowDivider: "#EEF1EE",
  terracotta: "#2F5E47",
  ochre: "#5B7A67",
  swissGreen: "#2F5E47",
  swissSoft: "#F6FAF7",
  swissPill: "#EAF2ED",
  swissBorder: "#D4E3DA",
  positive: "#16a34a",
  negative: "#dc2626",
  warnBg: "#FBF3E8",
  warnBorder: "#E8CD9E",
  warnInk: "#8A5410",
} as const;
