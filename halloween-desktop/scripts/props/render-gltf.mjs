// Tiny software renderer: bakes a low-poly GLTF (single texture-atlas material) to a
// transparent PNG at a fixed isometric angle. No GPU/native deps — just math + @napi-rs/canvas.
// These models are flat-shaded with a tiny palette atlas, so per-triangle flat fill looks right.
import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NUMC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const view = gltf.bufferViews[acc.bufferView];
  const comp = COMPONENT[acc.componentType];
  const n = NUMC[acc.type];
  const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float32Array(acc.count * n);
  const stride = view.byteStride || comp.BYTES_PER_ELEMENT * n;
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const getter = {
    5120: (o) => dv.getInt8(o),
    5121: (o) => dv.getUint8(o),
    5122: (o) => dv.getInt16(o, true),
    5123: (o) => dv.getUint16(o, true),
    5125: (o) => dv.getUint32(o, true),
    5126: (o) => dv.getFloat32(o, true),
  }[acc.componentType];
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < n; c++) out[i * n + c] = getter(base + i * stride + c * comp.BYTES_PER_ELEMENT);
  }
  return { data: out, n };
}

// Column-major 4x4 helpers (glTF convention).
function identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function fromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  const [sx, sy, sz] = s;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ];
}
function nodeMatrix(node) {
  if (node.matrix) return node.matrix.slice();
  return fromTRS(node.translation, node.rotation, node.scale);
}
function apply(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

async function loadAtlas(dir, gltf) {
  const img = gltf.images && gltf.images[0];
  if (!img || !img.uri) return null;
  const image = await loadImage(path.join(dir, decodeURIComponent(img.uri)));
  const c = createCanvas(image.width, image.height);
  const g = c.getContext("2d");
  g.drawImage(image, 0, 0);
  return { data: g.getImageData(0, 0, image.width, image.height).data, w: image.width, h: image.height };
}

/** Gather world-space triangles (positions + centroid UV) by walking the scene nodes. */
function collectTriangles(gltf, bin) {
  const tris = [];
  const walk = (nodeIndex, parent) => {
    const node = gltf.nodes[nodeIndex];
    const world = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      for (const prim of gltf.meshes[node.mesh].primitives) {
        const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
        const uv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(gltf, bin, prim.attributes.TEXCOORD_0) : null;
        const idx = readAccessor(gltf, bin, prim.indices).data;
        for (let i = 0; i < idx.length; i += 3) {
          const vs = [idx[i], idx[i + 1], idx[i + 2]].map((vi) => apply(world, pos.data[vi * 3], pos.data[vi * 3 + 1], pos.data[vi * 3 + 2]));
          let u = 0.5, v = 0.5;
          if (uv) {
            const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
            u = (uv.data[a * 2] + uv.data[b * 2] + uv.data[c * 2]) / 3;
            v = (uv.data[a * 2 + 1] + uv.data[b * 2 + 1] + uv.data[c * 2 + 1]) / 3;
          }
          tris.push({ vs, u, v });
        }
      }
    }
    for (const child of node.children || []) walk(child, world);
  };
  const scene = gltf.scenes[gltf.scene || 0];
  for (const n of scene.nodes) walk(n, identity());
  return tris;
}

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Render a GLTF file to a transparent PNG Buffer. */
export async function renderGltf(gltfPath, { size = 256, yawDeg = 35, pitchDeg = 30, pad = 0.12 } = {}) {
  const dir = path.dirname(gltfPath);
  const gltf = JSON.parse(fs.readFileSync(gltfPath, "utf8"));
  const bin = fs.readFileSync(path.join(dir, decodeURIComponent(gltf.buffers[0].uri)));
  const atlas = await loadAtlas(dir, gltf);
  const tris = collectTriangles(gltf, bin);

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const view = ([x, y, z]) => {
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    return [x1, y2, z2]; // screen x, screen y(up), depth(+ = nearer)
  };
  const light = norm([-0.4, 1.0, 0.55]);

  // Project and find bounds.
  const projected = tris.map((t) => {
    const p = t.vs.map(view);
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const n = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    const depth = (p[0][2] + p[1][2] + p[2][2]) / 3;
    const shade = 0.4 + 0.6 * Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
    return { p, depth, shade, u: t.u, v: t.v };
  });
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of projected) for (const v of t.p) {
    minX = Math.min(minX, v[0]); maxX = Math.max(maxX, v[0]);
    minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size * (1 - pad * 2)) / span;
  const cx = size / 2 - ((minX + maxX) / 2) * scale;
  const ccy = size / 2 + ((minY + maxY) / 2) * scale; // note: y is flipped below

  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.lineJoin = "round";

  const sample = (u, v) => {
    if (!atlas) return [200, 120, 40];
    const px = Math.max(0, Math.min(atlas.w - 1, Math.floor(u * atlas.w)));
    const py = Math.max(0, Math.min(atlas.h - 1, Math.floor(v * atlas.h)));
    const o = (py * atlas.w + px) * 4;
    return [atlas.data[o], atlas.data[o + 1], atlas.data[o + 2]];
  };

  projected.sort((a, b) => a.depth - b.depth); // far first (painter's)
  for (const t of projected) {
    const [r, g, b] = sample(t.u, t.v);
    const col = `rgb(${Math.round(r * t.shade)},${Math.round(g * t.shade)},${Math.round(b * t.shade)})`;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const sx = cx + t.p[i][0] * scale;
      const syy = ccy - t.p[i][1] * scale;
      i === 0 ? ctx.moveTo(sx, syy) : ctx.lineTo(sx, syy);
    }
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.strokeStyle = col; // hide hairline seams between adjacent flat triangles
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
  }
  return canvas.toBuffer("image/png");
}
