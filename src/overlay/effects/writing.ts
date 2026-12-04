import { clamp01, envelope, mulberry32, type EffectDraw } from "./util";

/**
 * A threatening message scrawled across the screen in dripping red, fading in and out.
 * Pure opacity envelope — no flashing (max_flash_rate 0). The phrase and placement are
 * derived from the effect seed so Rust stays in charge of *when* it appears.
 */
const PHRASES = [
  "I KNOW WHAT YOU DID LAST NIGHT",
  "I SEE YOU",
  "DON'T LOOK BEHIND YOU",
  "YOU CAN'T HIDE",
  "WE'RE WATCHING",
  "IT'S TOO LATE",
  "COME PLAY WITH US",
  "YOU'RE NEXT",
  "GET OUT",
  "HELP ME",
  "I'M STILL HERE",
  "BEHIND YOU",
  "YOU LET ME IN",
  "SAY MY NAME",
  "SWEET DREAMS",
];

export const writing: EffectDraw = ({ ctx, w, h, progress, seed }) => {
  const r = mulberry32(seed);
  const phrase = PHRASES[seed % PHRASES.length];
  const alpha = envelope(progress, 0.14, 0.26);
  if (alpha <= 0.01) return;

  // Size the text to span most of the width without overflowing.
  const margin = w * 0.08;
  const maxWidth = w - margin * 2;
  let font = Math.min(h * 0.12, 120);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontFor = (px: number) => `700 ${px}px Georgia, "Times New Roman", serif`;
  ctx.font = fontFor(font);
  while (ctx.measureText(phrase).width > maxWidth && font > 22) {
    font -= 4;
    ctx.font = fontFor(font);
  }

  const cx = w / 2 + (r() - 0.5) * w * 0.04;
  const cy = h * (0.3 + r() * 0.4);
  // A faint dark wash so the words read on any wallpaper.
  ctx.globalAlpha = alpha * 0.5;
  const wash = ctx.createRadialGradient(cx, cy, font * 0.5, cx, cy, maxWidth * 0.7);
  wash.addColorStop(0, "rgba(0,0,0,0.65)");
  wash.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 8;
  const metrics = ctx.measureText(phrase);
  const textW = metrics.width;

  // Drips grow as the message lingers, so the words look freshly smeared in blood.
  const drip = clamp01((progress - 0.2) / 0.6);
  ctx.strokeStyle = "#5e0606";
  for (let i = 0; i < phrase.length; i++) {
    if (r() > 0.4) continue;
    const ch = phrase[i];
    if (ch === " ") continue;
    const frac = (i + 0.5) / phrase.length;
    const x = cx - textW / 2 + textW * frac;
    const len = (10 + r() * font * 0.9) * drip;
    ctx.lineWidth = 2 + r() * 3;
    ctx.beginPath();
    ctx.moveTo(x, cy + font * 0.28);
    ctx.lineTo(x, cy + font * 0.28 + len);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, cy + font * 0.28 + len, ctx.lineWidth * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = "#5e0606";
    ctx.fill();
  }

  // The words themselves, dark blood-red with a slightly uneven, hand-smeared fill.
  const grad = ctx.createLinearGradient(0, cy - font, 0, cy + font);
  grad.addColorStop(0, "#b3160f");
  grad.addColorStop(1, "#6e0707");
  ctx.fillStyle = grad;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((r() - 0.5) * 0.04);
  ctx.fillText(phrase, 0, 0);
  ctx.restore();
  ctx.restore();
};
