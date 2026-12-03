// Halloween UI illustrations, drawn on a transparent 256x256 canvas centred on (128,128).
// Friendly-spooky flat style with soft gradients, to sit on the app's dark surfaces.

const S = 256;
export const ART_SIZE = S;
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

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ------------------------------------------------------------- pumpkin
export function pumpkin(ctx) {
  glow(ctx, 128, 130, 120, "rgba(234,88,12,0.28)");
  // Stem
  ctx.strokeStyle = "#3f6212";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(128, 70);
  ctx.quadraticCurveTo(136, 46, 120, 36);
  ctx.stroke();

  const lobes = [
    [128, 44, 48],
    [96, 48, 40],
    [160, 48, 40],
    [74, 52, 30],
    [182, 52, 30],
  ];
  for (const [cx, , rx] of lobes) void cx && void rx;
  const draw = (cx, rx, shade) => {
    const g = ctx.createLinearGradient(cx, 60, cx, 210);
    g.addColorStop(0, shade[0]);
    g.addColorStop(1, shade[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, 134, rx, 78, 0, 0, TAU);
    ctx.fill();
  };
  draw(80, 40, ["#c2410c", "#7c2d12"]);
  draw(176, 40, ["#c2410c", "#7c2d12"]);
  draw(104, 46, ["#ea580c", "#9a3412"]);
  draw(152, 46, ["#ea580c", "#9a3412"]);
  draw(128, 54, ["#fb923c", "#c2410c"]);

  // Face (carved, glowing)
  ctx.save();
  ctx.shadowColor = "rgba(253,224,71,0.9)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#fde047";
  // Eyes
  const eye = (x, dir) => {
    ctx.beginPath();
    ctx.moveTo(x, 118);
    ctx.lineTo(x + dir * 26, 104);
    ctx.lineTo(x + dir * 26, 128);
    ctx.closePath();
    ctx.fill();
  };
  eye(104, -1);
  eye(152, 1);
  // Nose
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(118, 144);
  ctx.lineTo(138, 144);
  ctx.closePath();
  ctx.fill();
  // Jagged grin
  ctx.beginPath();
  ctx.moveTo(90, 158);
  const teeth = [168, 150, 176, 150, 166];
  let x = 90;
  const step = 76 / (teeth.length - 1);
  ctx.lineTo(x, 158);
  for (let i = 0; i < teeth.length; i++) {
    ctx.lineTo(x, 158);
    ctx.lineTo(x + step / 2, teeth[i] + 20);
    x += step;
  }
  ctx.lineTo(166, 158);
  ctx.quadraticCurveTo(128, 196, 90, 158);
  ctx.fill();
  ctx.restore();
}

// --------------------------------------------------------------- ghost
export function ghost(ctx) {
  glow(ctx, 128, 120, 110, "rgba(191,219,254,0.3)");
  ctx.save();
  ctx.shadowColor = "rgba(200,225,255,0.8)";
  ctx.shadowBlur = 16;
  const g = ctx.createLinearGradient(0, 40, 0, 220);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#c7d7ec");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 110, 70, Math.PI, 0);
  ctx.lineTo(198, 196);
  const tails = 5;
  for (let i = 0; i < tails; i++) {
    const x = 198 - (i * 140) / tails;
    const up = i % 2 === 0;
    ctx.quadraticCurveTo(x - 14, up ? 176 : 212, x - 28, 196);
  }
  ctx.lineTo(58, 110);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Arms
  ctx.fillStyle = "#dbe6f4";
  ctx.beginPath();
  ctx.ellipse(66, 128, 16, 26, 0.5, 0, TAU);
  ctx.ellipse(190, 128, 16, 26, -0.5, 0, TAU);
  ctx.fill();
  // Face
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.ellipse(106, 104, 11, 16, 0, 0, TAU);
  ctx.ellipse(150, 104, 11, 16, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(128, 138, 13, 18, 0, 0, TAU);
  ctx.fill();
  // Blush
  ctx.fillStyle = "rgba(244,114,182,0.5)";
  ctx.beginPath();
  ctx.arc(90, 126, 9, 0, TAU);
  ctx.arc(166, 126, 9, 0, TAU);
  ctx.fill();
}

// ----------------------------------------------------------------- bat
export function bat(ctx) {
  ctx.save();
  ctx.translate(128, 128);
  const g = ctx.createLinearGradient(0, -40, 0, 50);
  g.addColorStop(0, "#4c1d95");
  g.addColorStop(1, "#1e1b2e");
  ctx.fillStyle = g;
  // Body
  ctx.beginPath();
  ctx.ellipse(0, 6, 26, 34, 0, 0, TAU);
  ctx.fill();
  // Ears
  ctx.beginPath();
  ctx.moveTo(-18, -26);
  ctx.lineTo(-26, -52);
  ctx.lineTo(-4, -34);
  ctx.moveTo(18, -26);
  ctx.lineTo(26, -52);
  ctx.lineTo(4, -34);
  ctx.fill();
  // Wings
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 18, -8);
    ctx.quadraticCurveTo(s * 70, -48, s * 118, -20);
    ctx.quadraticCurveTo(s * 92, -16, s * 100, 14);
    ctx.quadraticCurveTo(s * 74, 2, s * 74, 30);
    ctx.quadraticCurveTo(s * 52, 14, s * 40, 40);
    ctx.quadraticCurveTo(s * 30, 14, s * 18, 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Eyes
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(119, 120, 5, 0, TAU);
  ctx.arc(137, 120, 5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1e1b2e";
  ctx.beginPath();
  ctx.arc(119, 121, 2, 0, TAU);
  ctx.arc(137, 121, 2, 0, TAU);
  ctx.fill();
  // Fangs
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(123, 134);
  ctx.lineTo(127, 134);
  ctx.lineTo(125, 142);
  ctx.moveTo(129, 134);
  ctx.lineTo(133, 134);
  ctx.lineTo(131, 142);
  ctx.fill();
}

// --------------------------------------------------------------- skull
export function skull(ctx) {
  glow(ctx, 128, 118, 100, "rgba(226,232,240,0.18)");
  const g = ctx.createLinearGradient(0, 50, 0, 210);
  g.addColorStop(0, "#f8fafc");
  g.addColorStop(1, "#cbd5e1");
  ctx.fillStyle = g;
  // Cranium
  ctx.beginPath();
  ctx.arc(128, 112, 66, Math.PI, 0);
  ctx.lineTo(194, 150);
  ctx.quadraticCurveTo(194, 170, 170, 172);
  ctx.lineTo(86, 172);
  ctx.quadraticCurveTo(62, 170, 62, 150);
  ctx.closePath();
  ctx.fill();
  // Jaw
  roundRect(ctx, 96, 168, 64, 34, 16);
  ctx.fill();
  // Eye sockets
  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.ellipse(104, 116, 20, 23, 0, 0, TAU);
  ctx.ellipse(152, 116, 20, 23, 0, 0, TAU);
  ctx.fill();
  // Glint
  ctx.fillStyle = "rgba(251,146,60,0.9)";
  ctx.beginPath();
  ctx.arc(110, 120, 5, 0, TAU);
  ctx.arc(158, 120, 5, 0, TAU);
  ctx.fill();
  // Nose
  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(128, 134);
  ctx.lineTo(119, 154);
  ctx.lineTo(137, 154);
  ctx.closePath();
  ctx.fill();
  // Teeth
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const x = 104 + i * 12;
    ctx.beginPath();
    ctx.moveTo(x, 170);
    ctx.lineTo(x, 198);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(98, 184);
  ctx.lineTo(158, 184);
  ctx.stroke();
}

// ------------------------------------------------------------ tombstone
export function tombstone(ctx) {
  // Ground
  ctx.fillStyle = "#1a2e1a";
  ctx.beginPath();
  ctx.ellipse(128, 214, 92, 20, 0, 0, TAU);
  ctx.fill();
  const g = ctx.createLinearGradient(0, 40, 0, 210);
  g.addColorStop(0, "#94a3b8");
  g.addColorStop(1, "#475569");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(72, 214);
  ctx.lineTo(72, 96);
  ctx.arc(128, 96, 56, Math.PI, 0);
  ctx.lineTo(184, 214);
  ctx.closePath();
  ctx.fill();
  // Inner panel
  ctx.strokeStyle = "rgba(15,23,42,0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(86, 206);
  ctx.lineTo(86, 100);
  ctx.arc(128, 100, 42, Math.PI, 0);
  ctx.lineTo(170, 206);
  ctx.stroke();
  // RIP
  ctx.fillStyle = "#1e293b";
  ctx.font = "bold 40px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("RIP", 128, 128);
  // Crack
  ctx.strokeStyle = "rgba(15,23,42,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 60);
  ctx.lineTo(144, 90);
  ctx.lineTo(154, 110);
  ctx.lineTo(146, 150);
  ctx.stroke();
  // Grass tufts
  ctx.strokeStyle = "#3f6212";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const bx of [70, 92, 170, 190]) {
    for (const d of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(bx, 216);
      ctx.lineTo(bx + d, 198);
      ctx.stroke();
    }
  }
}

// -------------------------------------------------------------- cauldron
export function cauldron(ctx) {
  glow(ctx, 128, 120, 96, "rgba(34,197,94,0.28)");
  // Brew glow surface
  ctx.fillStyle = "#1e1b2e";
  ctx.beginPath();
  ctx.ellipse(128, 112, 66, 20, 0, 0, TAU);
  ctx.fill();
  const brew = ctx.createRadialGradient(128, 110, 4, 128, 110, 60);
  brew.addColorStop(0, "#86efac");
  brew.addColorStop(1, "#15803d");
  ctx.fillStyle = brew;
  ctx.beginPath();
  ctx.ellipse(128, 110, 58, 15, 0, 0, TAU);
  ctx.fill();
  // Bubbles
  ctx.fillStyle = "rgba(187,247,208,0.9)";
  for (const [x, y, r] of [[108, 104, 7], [140, 100, 9], [126, 108, 5], [150, 108, 4]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  // Pot
  const g = ctx.createLinearGradient(0, 110, 0, 210);
  g.addColorStop(0, "#334155");
  g.addColorStop(1, "#0f172a");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(70, 112);
  ctx.quadraticCurveTo(58, 190, 128, 196);
  ctx.quadraticCurveTo(198, 190, 186, 112);
  ctx.closePath();
  ctx.fill();
  // Rim
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.ellipse(128, 112, 66, 14, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1e1b2e";
  ctx.beginPath();
  ctx.ellipse(128, 110, 58, 11, 0, 0, TAU);
  ctx.fill();
  // Legs
  ctx.fillStyle = "#0f172a";
  for (const x of [92, 164]) {
    roundRect(ctx, x - 8, 188, 16, 22, 6);
    ctx.fill();
  }
}

// ------------------------------------------------------------ candy corn
export function candyCorn(ctx) {
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(-0.1);
  const bands = [
    ["#fbbf24", 86, 64, 48],
    ["#fb923c", 52, 40, 30],
    ["#fef9c3", 20, 20, 0],
  ];
  for (const [color, yTop, halfTop, _] of bands) void _;
  // Draw as trapezoids stacked
  const tip = -86;
  const base = 86;
  const widthAt = (y) => 12 + ((y - tip) / (base - tip)) * 62;
  const segment = (y0, y1, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-widthAt(y0), y0);
    ctx.lineTo(widthAt(y0), y0);
    ctx.lineTo(widthAt(y1), y1);
    ctx.lineTo(-widthAt(y1), y1);
    ctx.closePath();
    ctx.fill();
  };
  // rounded base
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.moveTo(-widthAt(24), 24);
  ctx.lineTo(widthAt(24), 24);
  ctx.quadraticCurveTo(widthAt(86) + 6, 96, 0, 92);
  ctx.quadraticCurveTo(-widthAt(86) - 6, 96, -widthAt(24), 24);
  ctx.fill();
  segment(-30, 30, "#fb923c");
  // white tip (rounded)
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.moveTo(-widthAt(-30), -30);
  ctx.lineTo(widthAt(-30), -30);
  ctx.lineTo(6, -86);
  ctx.quadraticCurveTo(0, -92, -6, -86);
  ctx.closePath();
  ctx.fill();
  // sheen
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.beginPath();
  ctx.ellipse(-16, 0, 6, 54, 0.05, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// --------------------------------------------------------------- cobweb
export function cobweb(ctx) {
  ctx.strokeStyle = "rgba(203,213,225,0.5)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  const cx = 24;
  const cy = 24;
  const spokes = 7;
  const maxR = 230;
  for (let i = 0; i <= spokes; i++) {
    const a = (i / spokes) * (TAU / 4);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    ctx.stroke();
  }
  for (let ring = 1; ring <= 7; ring++) {
    const r = ring * 30;
    ctx.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * (TAU / 4);
      const sag = 10;
      const mid = i < spokes ? ((i + 0.5) / spokes) * (TAU / 4) : a;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else {
        const mx = cx + Math.cos(mid) * (r - sag);
        const my = cy + Math.sin(mid) * (r - sag);
        ctx.quadraticCurveTo(mx, my, x, y);
      }
    }
    ctx.stroke();
  }
  // Little spider
  ctx.strokeStyle = "rgba(226,232,240,0.6)";
  ctx.beginPath();
  ctx.moveTo(cx + 150, cy);
  ctx.lineTo(188, 150);
  ctx.stroke();
  ctx.fillStyle = "#1e1b2e";
  ctx.beginPath();
  ctx.arc(188, 158, 12, 0, TAU);
  ctx.arc(188, 146, 7, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#1e1b2e";
  ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    for (const oy of [-4, 2, 8]) {
      ctx.beginPath();
      ctx.moveTo(188, 158 + oy);
      ctx.lineTo(188 + s * 18, 150 + oy);
      ctx.lineTo(188 + s * 24, 162 + oy);
      ctx.stroke();
    }
  }
}

// --------------------------------------------------------- haunted house
export function hauntedHouse(ctx) {
  glow(ctx, 150, 70, 60, "rgba(253,224,71,0.3)");
  // Moon
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.arc(188, 66, 34, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#0a0a0d";
  ctx.beginPath();
  ctx.arc(200, 58, 30, 0, TAU);
  ctx.fill();
  // House body
  const g = ctx.createLinearGradient(0, 110, 0, 210);
  g.addColorStop(0, "#2a2140");
  g.addColorStop(1, "#140f22");
  ctx.fillStyle = g;
  ctx.fillRect(60, 120, 120, 90);
  // Roof
  ctx.fillStyle = "#1e1b2e";
  ctx.beginPath();
  ctx.moveTo(50, 122);
  ctx.lineTo(120, 74);
  ctx.lineTo(190, 122);
  ctx.closePath();
  ctx.fill();
  // Tower
  ctx.fillStyle = "#241d38";
  ctx.fillRect(150, 92, 34, 118);
  ctx.beginPath();
  ctx.moveTo(144, 94);
  ctx.lineTo(167, 64);
  ctx.lineTo(190, 94);
  ctx.closePath();
  ctx.fillStyle = "#1e1b2e";
  ctx.fill();
  // Windows (glowing)
  ctx.fillStyle = "#fbbf24";
  const win = (x, y, w, h) => {
    ctx.save();
    ctx.shadowColor = "rgba(251,191,36,0.8)";
    ctx.shadowBlur = 10;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.fillStyle = "#1e1b2e";
    ctx.fillRect(x + w / 2 - 1.5, y, 3, h);
    ctx.fillRect(x, y + h / 2 - 1.5, w, 3);
    ctx.fillStyle = "#fbbf24";
  };
  win(80, 140, 22, 26);
  win(120, 140, 22, 26);
  win(158, 112, 18, 22);
  // Door
  ctx.fillStyle = "#0a0a0d";
  ctx.beginPath();
  ctx.moveTo(96, 210);
  ctx.lineTo(96, 176);
  ctx.arc(110, 176, 14, Math.PI, 0);
  ctx.lineTo(124, 210);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(119, 192, 2.5, 0, TAU);
  ctx.fill();
  // Ground
  ctx.fillStyle = "#0a0a0d";
  ctx.beginPath();
  ctx.ellipse(128, 212, 110, 12, 0, 0, TAU);
  ctx.fill();
}

export const ART = { pumpkin, ghost, bat, skull, tombstone, cauldron, "candy-corn": candyCorn, cobweb, "haunted-house": hauntedHouse };
