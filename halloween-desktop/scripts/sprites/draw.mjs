// Procedural creature artwork. Each function draws one 128x128 frame centred on (64, 64).
// `anim` is "idle" | "move" | "death"; `t` is a 0..1 phase (loops for idle/move) or the
// death progress (0 = alive, 1 = finished).

export const FRAME = 128;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ellipse(ctx, x, y, rx, ry, fill, stroke) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function line(ctx, pts, color, width) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function fur(ctx, cx, cy, rx, ry, count, seed, color) {
  const r = rng(seed);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < count; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const l = 3 + r() * 4;
    const dir = a + (r() - 0.5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(dir) * l, y + Math.sin(dir) * l);
    ctx.stroke();
  }
}

// --------------------------------------------------------------------- spider
export function spider(ctx, anim, t) {
  const moving = anim === "move";
  const p = anim === "death" ? t : 0;
  ctx.save();
  ctx.translate(64, 64 + p * 12);
  const sc = 1 - 0.2 * p;
  ctx.scale(sc, sc);
  if (p > 0.4) ctx.rotate(((p - 0.4) / 0.6) * Math.PI * 0.85);

  const amp = moving ? 9 : 2;
  const spin = moving ? 1 : 0.35;
  const fan = [-0.75, -0.25, 0.3, 0.8];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const phase = t * TAU * spin + (((i + (side > 0 ? 1 : 0)) % 2) * Math.PI);
      const swing = Math.sin(phase) * amp;
      const lift = Math.max(0, Math.cos(phase)) * (moving ? 4 : 1);
      const ax = 14 - i * 7;
      const ay = side * 6;
      const th = fan[i];
      const curl = 1 - 0.7 * p;
      const kx = ax + Math.sin(th) * 22 * curl + swing * 0.4;
      const ky = ay + side * (Math.cos(th) * 22 * curl + 2) - side * lift;
      let fx = kx + swing + Math.sin(th) * 8 * curl;
      let fy = ky + side * (20 * curl - 6);
      fx = fx * (1 - 0.5 * p) + ax * 0.5 * p;
      fy = fy * (1 - 0.5 * p) + ay * 0.5 * p;
      line(ctx, [[ax, ay], [kx, ky], [fx, fy]], "#21150e", 3.6);
      line(ctx, [[ax, ay], [kx, ky], [fx, fy]], "#6a4a30", 1.4);
    }
  }
  const g = ctx.createRadialGradient(-16, -4, 2, -14, 0, 24);
  g.addColorStop(0, "#5a3f2a");
  g.addColorStop(1, "#1c120c");
  ellipse(ctx, -14, 0, 21, 17, g);
  fur(ctx, -14, 0, 20, 16, 70, 11, "rgba(150,110,70,0.65)");
  ellipse(ctx, 12, 0, 13, 12, "#2a1b11");
  fur(ctx, 12, 0, 12, 11, 40, 23, "rgba(150,110,70,0.6)");
  ctx.fillStyle = "#ff3b30";
  for (const [ex, ey] of [[21, -4], [21, 4], [18, -7], [18, 7]]) {
    ctx.beginPath();
    ctx.arc(ex, ey, 1.9, 0, TAU);
    ctx.fill();
  }
  line(ctx, [[24, -3], [28, -2]], "#e8e0d0", 1.6);
  line(ctx, [[24, 3], [28, 2]], "#e8e0d0", 1.6);
  ctx.restore();
}

// ------------------------------------------------------------------ cockroach
export function cockroach(ctx, anim, t) {
  const moving = anim === "move";
  const p = anim === "death" ? t : 0;
  ctx.save();
  ctx.translate(64, 64);
  const flip = Math.cos(p * Math.PI);
  ctx.scale(1, Math.abs(flip) < 0.06 ? 0.06 : flip);
  const belly = flip < 0;
  const flail = anim === "death" ? 1 - p * 0.6 : 0;
  const spin = moving ? 2 : 0.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const phase = t * TAU * spin + (((i + (side > 0 ? 1 : 0)) % 2) * Math.PI);
      const swing = Math.sin(phase * (anim === "death" ? 3 : 1)) * (moving ? 8 : anim === "death" ? 9 * flail : 2);
      const ax = 14 - i * 12;
      const out = 22 + (i === 1 ? 4 : 0);
      line(ctx, [[ax, side * 8], [ax + swing * 0.5, side * (8 + out * 0.6)], [ax + swing + (i - 1) * 6, side * (8 + out)]], "#2b1609", 3);
    }
  }
  for (const side of [-1, 1]) {
    const w = Math.sin(t * TAU * 3 + side) * 5;
    ctx.beginPath();
    ctx.moveTo(32, side * 4);
    ctx.bezierCurveTo(44, side * 8 + w, 50, side * 18 + w, 62, side * 22 + w * 1.5);
    ctx.strokeStyle = "#2b1609";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(-6, belly ? 0 : -6, 2, -4, 0, 32);
  g.addColorStop(0, belly ? "#d8b98a" : "#9a4f1d");
  g.addColorStop(1, belly ? "#a8814f" : "#3b1d0c");
  ellipse(ctx, -4, 0, 28, 16, g);
  ellipse(ctx, 22, 0, 11, 10, belly ? "#b88f58" : "#5b2f14");
  line(ctx, [[24, 0], [-30, 0]], "rgba(0,0,0,0.35)", 1.2);
  for (let i = 0; i < 5; i++) line(ctx, [[10 - i * 9, -14 + i], [10 - i * 9, 14 - i]], "rgba(0,0,0,0.25)", 1);
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(29, -5, 2, 0, TAU);
  ctx.arc(29, 5, 2, 0, TAU);
  ctx.fill();
  ellipse(ctx, 6, -6, 10, 3.5, "rgba(255,255,255,0.22)");
  ctx.restore();
}

// ---------------------------------------------------------------------- rat
export function rat(ctx, anim, t) {
  const moving = anim === "move";
  const p = anim === "death" ? t : 0;
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(p * 1.2);
  ctx.scale(1, 1 - 0.35 * p);
  const spin = moving ? 2 : 0.4;
  for (const side of [-1, 1]) {
    for (const [ax, ph] of [[10, 0], [-14, Math.PI]]) {
      const sw = Math.sin(t * TAU * spin + ph + (side > 0 ? Math.PI : 0)) * (moving ? 6 : 1.5) * (1 - p);
      ellipse(ctx, ax + sw, side * 12, 5, 3, "#d99a9a");
    }
  }
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  const wag = Math.sin(t * TAU * (moving ? 2 : 1)) * (moving ? 10 : 4);
  ctx.bezierCurveTo(-44, wag, -52, -wag, -62, wag * 0.5);
  ctx.strokeStyle = "#caa0a0";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke();
  const g = ctx.createRadialGradient(-6, -4, 2, -4, 0, 28);
  g.addColorStop(0, "#8d8785");
  g.addColorStop(1, "#4d4947");
  ellipse(ctx, -6, 0, 25, 13, g);
  ellipse(ctx, 21, 0, 13, 8, "#7a7573");
  ellipse(ctx, 34, 0, 3.2, 2.6, "#e0a0a8");
  ellipse(ctx, 16, -9, 5.5, 5.5, "#6c6664");
  ellipse(ctx, 16, 9, 5.5, 5.5, "#6c6664");
  ellipse(ctx, 16, -9, 3, 3, "#d99a9a");
  ellipse(ctx, 16, 9, 3, 3, "#d99a9a");
  if (p > 0.7) {
    line(ctx, [[24, -6], [29, -2]], "#111", 1.4);
    line(ctx, [[29, -6], [24, -2]], "#111", 1.4);
  } else {
    ctx.fillStyle = "#ff3b30";
    ctx.beginPath();
    ctx.arc(27, -3.5, 1.6, 0, TAU);
    ctx.arc(27, 3.5, 1.6, 0, TAU);
    ctx.fill();
  }
  for (const s of [-1, 1]) {
    line(ctx, [[32, s * 2], [44, s * 7]], "rgba(255,255,255,0.6)", 0.8);
    line(ctx, [[32, s * 1], [45, s * 2]], "rgba(255,255,255,0.6)", 0.8);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------- ghost
export function ghost(ctx, anim, t) {
  const p = anim === "death" ? t : 0;
  const bob = Math.sin(t * TAU) * (anim === "death" ? 0 : 4);
  ctx.save();
  ctx.translate(64, 62 + bob - p * 8);
  ctx.scale(1 - 0.25 * p, 1 + 0.35 * p);
  ctx.globalAlpha = Math.pow(1 - p, 1.3);
  ctx.shadowColor = "rgba(190,235,255,0.9)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, -14, 28, Math.PI, 0);
  const hem = 36;
  const ph = t * TAU * (anim === "move" ? 2 : 1);
  ctx.lineTo(28, hem - 6);
  for (let x = 28; x >= -28; x -= 4) ctx.lineTo(x, hem + Math.sin(x * 0.32 + ph) * 5);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -40, 0, 40);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#bfd9ee");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.ellipse(-30, 6 + Math.sin(ph) * 3, 8, 5, 0.4, 0, TAU);
  ctx.ellipse(30, 6 + Math.sin(ph + 1) * 3, 8, 5, -0.4, 0, TAU);
  ctx.fillStyle = "rgba(235,248,255,0.9)";
  ctx.fill();
  ellipse(ctx, -10, -14, 5, 8, "#10151c");
  ellipse(ctx, 10, -14, 5, 8, "#10151c");
  ellipse(ctx, 0, 6, 6, 9 + Math.sin(ph) * 1.5, "#10151c");
  ctx.restore();
  if (p > 0) {
    const r = rng(77);
    for (let i = 0; i < 34; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * 26;
      const sx = Math.cos(a) * d;
      const sy = -10 + Math.sin(a) * d * 1.2;
      const sp = 0.4 + r();
      const x = 64 + sx + (r() - 0.5) * 36 * p;
      const y = 62 + sy - p * 44 * sp;
      ctx.fillStyle = `rgba(${200 + r() * 40},${235},255,${Math.max(0, 1 - p) * 0.9})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.6 * (1 - p * 0.6), 0, TAU);
      ctx.fill();
    }
  }
}

// --------------------------------------------------------------- frankenstein
export function frankenstein(ctx, anim, t) {
  const moving = anim === "move";
  const p = anim === "death" ? t : 0;
  const ph = t * TAU;
  ctx.save();
  // Collapse: pivot around the feet and fall forward, shifted/scaled to stay inside the frame.
  ctx.translate(64 - 34 * p, 64);
  ctx.scale(1 - 0.32 * p, 1 - 0.32 * p);
  ctx.translate(0, 54);
  ctx.rotate(Math.pow(p, 1.6) * (Math.PI / 2));
  ctx.translate(0, -54);
  const sway = anim === "idle" ? Math.sin(ph) * 1.5 : 0;
  ctx.translate(sway, 0);

  const swing = moving ? Math.sin(ph) * 0.5 : 0;
  for (const [s, shade] of [[1, "#1f2030"], [-1, "#2b2d44"]]) {
    ctx.save();
    ctx.translate(-2 + s * 3, 20);
    ctx.rotate(swing * s);
    ctx.fillStyle = shade;
    ctx.fillRect(-7, 0, 14, 32);
    ctx.fillStyle = "#0b0b0e";
    ctx.fillRect(-7, 30, 22, 9);
    ctx.restore();
  }
  ctx.fillStyle = "#394063";
  ctx.beginPath();
  ctx.roundRect(-19, -16, 38, 40, 4);
  ctx.fill();
  ctx.fillStyle = "#d9d9d4";
  ctx.fillRect(-3, -14, 6, 34);
  ctx.fillStyle = "#4b5380";
  ctx.beginPath();
  ctx.moveTo(-19, -16);
  ctx.lineTo(-3, -16);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  for (const s of [0, 1]) {
    ctx.save();
    ctx.translate(14, -10);
    ctx.rotate(-0.12 + (moving ? Math.sin(ph + s * Math.PI) * 0.12 : 0) + s * 0.1);
    ctx.fillStyle = s ? "#2f3554" : "#394063";
    ctx.fillRect(0, -5, 32, 10);
    ellipse(ctx, 34, 0, 6, 6, "#86b36b");
    ctx.restore();
  }
  ctx.fillStyle = "#86b36b";
  ctx.fillRect(-6, -24, 12, 10);
  const hx = anim === "idle" ? Math.sin(ph) * 3 : 0;
  ctx.save();
  ctx.translate(hx, 0);
  ctx.fillStyle = "#86b36b";
  ctx.beginPath();
  ctx.roundRect(-17, -56, 34, 36, 3);
  ctx.fill();
  ctx.fillStyle = "#14141a";
  ctx.fillRect(-17, -58, 34, 10);
  ctx.fillRect(-17, -50, 6, 8);
  ctx.fillStyle = "#9aa0a8";
  ctx.fillRect(-23, -40, 6, 6);
  ctx.fillRect(17, -40, 6, 6);
  ctx.fillRect(-20, -42, 3, 10);
  ctx.fillRect(17, -42, 3, 10);
  ctx.fillStyle = "#fff";
  ellipse(ctx, -6, -37, 4.5, 3.5, "#f2f2e8");
  ellipse(ctx, 8, -37, 4.5, 3.5, "#f2f2e8");
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(p > 0.6 ? -6 : -5, -37, 1.8, 0, TAU);
  ctx.arc(p > 0.6 ? 8 : 9, -37, 1.8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#86b36b";
  ctx.fillRect(-12, -45, 28, 5);
  line(ctx, [[-12, -43], [14, -43]], "#4a6b3a", 2);
  line(ctx, [[-4, -50], [0, -46], [4, -51], [8, -47]], "#b3261e", 1.6);
  line(ctx, [[-8, -26], [10, -26]], "#2a3a22", 2);
  for (let i = -2; i <= 2; i++) line(ctx, [[i * 4 + 1, -29], [i * 4 + 1, -23]], "#2a3a22", 1.2);
  ctx.restore();
  ctx.restore();
  if (p > 0.55) {
    const r = rng(5);
    for (let i = 0; i < 12; i++) {
      const a = (p - 0.55) / 0.45;
      ctx.fillStyle = `rgba(190,190,180,${0.5 * (1 - a * 0.7)})`;
      ctx.beginPath();
      ctx.arc(64 + (r() - 0.2) * 60 * (0.4 + a), 112 - r() * 14 * a, 4 + r() * 5 * a, 0, TAU);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------- clown
export function clown(ctx, anim, t) {
  const moving = anim === "move";
  const p = anim === "death" ? t : 0;
  const ph = t * TAU;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - p * 1.15);
  ctx.translate(64, 66);
  ctx.scale(1 + p * 0.1, 1 - p * 0.05);
  ctx.rotate((moving ? Math.sin(ph) * 0.06 : Math.sin(ph) * 0.02));
  for (const s of [-1, 1]) {
    ellipse(ctx, s * 13, 52, 15, 6.5, s > 0 ? "#f2c400" : "#c0392b");
    ctx.fillStyle = s > 0 ? "#c0392b" : "#f2c400";
    ctx.fillRect(s * 13 - 5, 26, 10, 26);
  }
  ellipse(ctx, 0, 6, 30, 32, "#6a2fb5");
  const r = rng(3);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = ["#f2c400", "#2ecc71", "#ff6b9a"][i % 3];
    ctx.beginPath();
    ctx.arc((r() - 0.5) * 46, 6 + (r() - 0.5) * 50, 3.2, 0, TAU);
    ctx.fill();
  }
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 26, -10);
    ctx.rotate(s * (0.5 + (moving ? Math.sin(ph + (s > 0 ? Math.PI : 0)) * 0.35 : 0.1)));
    ctx.fillStyle = "#6a2fb5";
    ctx.fillRect(-5, 0, 10, 30);
    ellipse(ctx, 0, 33, 7, 7, "#fff");
    ctx.restore();
  }
  for (let i = 0; i < 8; i++) ellipse(ctx, Math.cos((i / 8) * TAU) * 16, -24 + Math.sin((i / 8) * TAU) * 4, 6, 6, ["#ff6b9a", "#f2c400", "#2ecc71", "#3498db"][i % 4]);
  for (const s of [-1, 1]) {
    ellipse(ctx, s * 22, -44, 13, 13, "#ff6b00");
    ellipse(ctx, s * 12, -56, 12, 12, "#e63900");
  }
  ellipse(ctx, 0, -40, 20, 21, "#f4eee4");
  ellipse(ctx, -8, -46, 6, 7, "#fff", "#111");
  ellipse(ctx, 8, -46, 6, 7, "#fff", "#111");
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(-8, -45, 2.4, 0, TAU);
  ctx.arc(8, -45, 2.4, 0, TAU);
  ctx.fill();
  line(ctx, [[-15, -55], [-4, -51]], "#111", 2);
  line(ctx, [[15, -55], [4, -51]], "#111", 2);
  ctx.fillStyle = "#3498db";
  ctx.beginPath();
  ctx.moveTo(-8, -54);
  ctx.lineTo(-11, -48);
  ctx.lineTo(-8, -42);
  ctx.lineTo(-5, -48);
  ctx.fill();
  ellipse(ctx, 0, -38, 6, 6, "#e0201b");
  ctx.beginPath();
  ctx.moveTo(-16, -32);
  ctx.quadraticCurveTo(0, -12, 16, -32);
  ctx.quadraticCurveTo(0, -26, -16, -32);
  ctx.fillStyle = "#c0160f";
  ctx.fill();
  ctx.fillStyle = "#fff";
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 4 - 1.5, -29 + Math.abs(i) * 0.8);
    ctx.lineTo(i * 4 + 1.5, -29 + Math.abs(i) * 0.8);
    ctx.lineTo(i * 4, -25 + Math.abs(i) * 0.4);
    ctx.fill();
  }
  ctx.restore();
  if (p > 0) {
    const r2 = rng(19);
    for (let i = 0; i < 16; i++) {
      const a = r2() * TAU;
      const d = r2() * 30 * (0.3 + p);
      ctx.fillStyle = `rgba(${150 + r2() * 50},${150 + r2() * 40},${160},${(0.75 * (1 - p)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 1.2 - p * 12, 6 + p * 24 * (0.5 + r2() * 0.5), 0, TAU);
      ctx.fill();
    }
  }
}

export const CREATURES = { spider, cockroach, ghost, frankenstein, rat, clown };
