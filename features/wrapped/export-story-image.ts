import { WrappedCustomContent, WrappedStats2026 } from "./wrapped-stats";

interface ExportStoryOptions {
  firstName: string;
  currency: string;
  stats: WrappedStats2026;
  accentA: string;
  accentB: string;
  customContent?: WrappedCustomContent | null;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    let last = current;
    if (lines.length === maxLines - 1 && words.join(" ").length > [...lines, current].join(" ").length) {
      while (last.length > 0 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      last = `${last.trimEnd()}…`;
    }
    lines.push(last);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

export async function exportWrappedStoryPng({
  firstName,
  currency,
  stats,
  accentA,
  accentB,
  customContent,
}: ExportStoryOptions): Promise<"shared" | "downloaded"> {
  const W = 1080;
  const H = 1920;
  const PAD = 112;
  const INNER_W = W - PAD * 2;

  const bg = readCssVar("--bg-primary", "#F4F4F2");
  const textPrimary = readCssVar("--text-primary", "#111111");
  const textSecondary = readCssVar("--text-secondary", "#595F5B");
  const textMuted = readCssVar("--text-muted", "#858B87");
  const borderSubtle = readCssVar("--border-subtle", "#DCDCD6");

  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {}
  }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // Clean solid canvas background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Very subtle editorial ambient gradients (no clutter)
  const g1 = ctx.createRadialGradient(W * 0.92, H * 0.08, 40, W * 0.92, H * 0.08, 560);
  g1.addColorStop(0, `${accentA}38`);
  g1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.08, H * 0.92, 40, W * 0.08, H * 0.92, 560);
  g2.addColorStop(0, `${accentB}30`);
  g2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Top Header: 4-dot Continuum mark + label + 2026
  const topY = 148;
  const sq = 18;
  const gap = 8;
  const markColors = [textPrimary, accentA, accentB, textPrimary];
  markColors.forEach((color, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    ctx.fillStyle = color;
    drawRoundedRect(ctx, PAD + col * (sq + gap), topY + row * (sq + gap), sq, sq, 5);
    ctx.fill();
  });

  ctx.fillStyle = textSecondary;
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("CONTINUUM WRAPPED", PAD + 66, topY + 22);

  ctx.textAlign = "right";
  ctx.fillStyle = textPrimary;
  ctx.fillText("2026", W - PAD, topY + 22);

  // Generous whitespace down to title block
  const personaLabel = (customContent?.personaTitle || stats.persona.title).toUpperCase();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = textMuted;
  ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(personaLabel, PAD, 410);

  const displayName = firstName === "there" ? "Your" : `${firstName}’s`;
  ctx.fillStyle = textPrimary;
  ctx.font = '600 104px Georgia, "Playfair Display", "Times New Roman", serif';
  ctx.fillText(`${displayName} 2026`, PAD, 520);

  // Hero metric — airy, borderless, calm
  ctx.fillStyle = textMuted;
  ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("TOTAL SPENT", PAD, 700);

  ctx.fillStyle = textPrimary;
  ctx.font = '700 132px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`${currency}${Math.round(stats.totalSpent).toLocaleString()}`, PAD, 845);

  // Single hairline divider
  ctx.strokeStyle = borderSubtle;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 955);
  ctx.lineTo(W - PAD, 955);
  ctx.stroke();

  // Calm, open 2x2 typographic stats (zero boxes)
  const topCat = stats.topCategories[0];
  const statItems: Array<{ label: string; value: string; sub?: string }> = [
    {
      label: "TOP CATEGORY",
      value: topCat ? topCat.name : "—",
      sub: topCat ? `${Math.round(topCat.pct)}% of spend` : undefined,
    },
    {
      label: "PEAK MONTH",
      value: stats.peakMonth && stats.peakMonth.total > 0 ? stats.peakMonth.month : "—",
      sub:
        stats.peakMonth && stats.peakMonth.total > 0
          ? `${currency}${Math.round(stats.peakMonth.total).toLocaleString()}`
          : undefined,
    },
    {
      label: "ANNUAL SUBS",
      value: `${currency}${Math.round(stats.annualSubCost).toLocaleString()}`,
      sub: `${stats.activeSubCount} active`,
    },
    {
      label: "ENTRIES LOGGED",
      value: stats.txnCount.toLocaleString(),
      sub: "in 2026",
    },
  ];

  const colW = INNER_W / 2;
  statItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = PAD + col * colW;
    const y = 1075 + row * 210;

    ctx.fillStyle = textMuted;
    ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(item.label, x, y);

    ctx.fillStyle = textPrimary;
    ctx.font = '700 54px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(truncateLine(ctx, item.value, colW - 36), x, y + 66);

    if (item.sub) {
      ctx.fillStyle = textSecondary;
      ctx.font = '400 24px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(item.sub, x, y + 106);
    }
  });

  // Optional minimal media lines (only if data exists)
  const topScreen = stats.media.topScreen[0];
  const topBook = stats.media.topBooks[0];
  if (topScreen || topBook) {
    let my = 1520;
    ctx.strokeStyle = borderSubtle;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, my - 46);
    ctx.lineTo(W - PAD, my - 46);
    ctx.stroke();

    if (topScreen) {
      ctx.fillStyle = textMuted;
      ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText("WATCHED", PAD, my);
      ctx.fillStyle = textPrimary;
      ctx.font = '500 32px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(truncateLine(ctx, topScreen.title, INNER_W - 180), PAD + 170, my);
      my += 58;
    }
    if (topBook) {
      ctx.fillStyle = textMuted;
      ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText("READ", PAD, my);
      ctx.fillStyle = textPrimary;
      ctx.font = '500 32px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(truncateLine(ctx, topBook.title, INNER_W - 180), PAD + 170, my);
    }
  }

  // Closing quote
  const quote = customContent?.personaQuote || stats.persona.quote;
  ctx.fillStyle = textSecondary;
  ctx.font = 'italic 30px Georgia, "Playfair Display", "Times New Roman", serif';
  const quoteLines = wrapText(ctx, `“${quote}”`, INNER_W, 2);
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, PAD, 1690 + idx * 44);
  });

  // Footer signature
  ctx.fillStyle = textMuted;
  ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = "left";
  ctx.fillText("CONTINUUMHOME.APP", PAD, H - 96);
  ctx.textAlign = "right";
  ctx.fillText("DEC 24 – DEC 31", W - PAD, H - 96);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Failed to export image"))), "image/png");
  });

  const fileName = "continuum-wrapped-2026.png";
  const file = new File([blob], fileName, { type: "image/png" });

  // Use native share sheet on mobile when file sharing is supported
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: "Continuum Wrapped 2026",
      });
      return "shared";
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return "shared";
    }
  }

  // Desktop / fallback download
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
