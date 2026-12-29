/**
 * Builds public/models/yogini.glb, the 3D guide who demonstrates the poses.
 *
 *   node tools/character/build-yogini.mjs <makehuman-files-dir> [out.glb]
 *
 * Source: the MakeHuman "hm08" base mesh, default rig and female shape targets
 * (github.com/makehumancommunity/makehuman, released CC0 1.0 in 2020). The raw
 * files are not committed; see tools/character/README.md for the list.
 *
 * Everything after the raw body is ours: proportions, outfit, hair, eyes,
 * brows, skin painting and the simplified rig. Every bone is exported with an
 * identity rest rotation, so at runtime a bone's rotation is simply "how far it
 * has turned from the rest pose" — which is what the pose solver works in.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization, EXTTextureWebP } from "@gltf-transform/extensions";
import { reorder, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const LOW = process.argv.includes("--low");
const [src, out = LOW ? "public/models/yogini-lite.glb" : "public/models/yogini.glb"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!src) throw new Error("usage: build-yogini.mjs <makehuman-files-dir> [out.glb]");
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");

// ---------------------------------------------------------------- maths
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y = 0, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => {
  const i = [Math.floor(x), Math.floor(y), Math.floor(z)], f = [x - i[0], y - i[1], z - i[2]].map((t) => t * t * (3 - 2 * t));
  let r = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++)
    r += hash(i[0] + a, i[1] + b, i[2] + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]);
  return r;
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));

// ---------------------------------------------------------------- source mesh
const V = [], VT = [], groups = {};
{
  let g = "";
  for (const l of read("base.obj").split("\n")) {
    if (l.startsWith("v ")) V.push(l.split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith("vt ")) VT.push(l.split(/\s+/).slice(1, 3).map(Number));
    else if (l.startsWith("g ")) g = l.split(/\s+/)[1];
    else if (l.startsWith("f ")) (groups[g] ??= []).push(l.trim().split(/\s+/).slice(1).map((p) => p.split("/").map((n) => +n - 1)));
  }
}
const target = (file, w) => {
  for (const l of read(file).split("\n")) {
    if (!l || l[0] === "#") continue;
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number);
    V[i][0] += x * w; V[i][1] += y * w; V[i][2] += z * w;
  }
};
target("caucasian-female-young.target", 0.46);
target("asian-female-young.target", 0.5);
target("african-female-young.target", 0.04);
target("universal-female-young-averagemuscle-averageweight.target", 0.45);
target("universal-female-young-averagemuscle-minweight.target", 0.55);
target("female-young-averagemuscle-averageweight-idealproportions.target", 0.75);

const skel = JSON.parse(read("default.mhskel"));
const mean = (ix) => mul(ix.reduce((s, i) => add(s, V[i]), [0, 0, 0]), 1 / ix.length);
const joint = (n) => mean(skel.joints[n]);
const headOf = (b) => joint(skel.bones[b].head);

// To metres, feet on the floor.
{
  const body = new Set(groups.body.flat().map((p) => p[0]));
  let minY = Infinity;
  for (const i of body) minY = Math.min(minY, V[i][1]);
  for (const v of V) { v[1] -= minY; v[0] *= 0.1; v[1] *= 0.1; v[2] *= 0.1; }
}

// ---- Stylise: long slender limbs, a swan neck, a larger head with big calm eyes.
const isBody = new Uint8Array(V.length); for (const p of groups.body.flat()) isBody[p[0]] = 1;
/** Slim a limb evenly around the line between two joints. */
const slim = (from, to, k, k2 = k) => {
  const A = headOf(from), D = sub(headOf(to), A), L2 = dot(D, D), side = Math.sign(A[0]);
  return (v) => {
    if (Math.sign(v[0]) !== side && Math.abs(v[0]) > 0.01) return null;
    const t = dot(sub(v, A), D) / L2; if (t < -0.12 || t > 1.12) return null;
    const c = add(A, mul(D, t)), r = len(sub(v, c)); if (r > 0.13) return null;
    const w = smooth(-0.12, 0.1, t) * smooth(1.12, 0.94, t);
    return { c, s: 1 + (mix(k, k2, clamp(t)) - 1) * w };
  };
};
{
  const limbs = [];
  for (const q of [".L", ".R"]) limbs.push(slim("upperarm01" + q, "lowerarm01" + q, 0.86, 0.9), slim("lowerarm01" + q, "wrist" + q, 0.88, 0.92), slim("lowerleg01" + q, "foot" + q, 0.93, 0.95));
  // Legs first: they only move within their own half of the body.
  for (const q of ["L", "R"]) limbs.push(slim("upperleg01." + q, "lowerleg01." + q, 0.97, 0.95));
  const next = V.map((v) => { let o = v; for (const f of limbs) { const h = f(o); if (h) o = add(h.c, mul(sub(o, h.c), h.s)); } return o; });
  next.forEach((v, i) => (V[i] = v));

  const hip = headOf("upperleg01.L")[1], nape = headOf("neck01"), wa = mix(headOf("spine04")[1], headOf("spine03")[1], 0.5);
  for (const v of V) {
    const inTorso = smooth(0.2, 0.15, Math.abs(v[0]));
    // a narrower waist, easing back out to hips and ribs
    const w = Math.exp(-(((v[1] - wa) / 0.085) ** 2)) * inTorso; v[0] *= 1 - 0.13 * w; v[2] = nape[2] + 0.02 + (v[2] - nape[2] - 0.02) * (1 - 0.06 * w);
    // slimmer neck
    const n = smooth(nape[1] - 0.005, nape[1] + 0.03, v[1]) * smooth(headOf("head")[1] + 0.02, headOf("head")[1] - 0.045, v[1]) * smooth(0.1, 0.07, Math.abs(v[0]));
    v[0] *= 1 - 0.13 * n; v[2] = nape[2] + 0.02 + (v[2] - nape[2] - 0.02) * (1 - 0.1 * n);
  }
  // Lengthen: legs, then neck.
  const neckLift = 0.022;
  for (const v of V) { const y = v[1]; v[1] = y < hip ? y * 1.1 : y + hip * 0.1; v[1] += neckLift * smooth(nape[1] - 0.005, nape[1] + 0.09, y) * smooth(0.13, 0.1, Math.abs(v[0])); }

  // A smooth, doll-like surface: soften muscle and bone, leave face, hands and feet.
  const nb = V.map(() => new Set()); for (const f of groups.body) f.forEach(([i], k) => { nb[i].add(f[(k + 1) % f.length][0]).add(f[(k + f.length - 1) % f.length][0]); });
  const hd = headOf("head")[1] - 0.02, wr = headOf("wrist.L"), an = headOf("foot.L")[1];
  for (let k = 0; k < 9; k++) {
    const P = V.map((v, i) => { if (!isBody[i] || !nb[i].size) return v; const keep = Math.max(smooth(hd - 0.05, hd, v[1]), smooth(wr[1] + 0.03, wr[1] - 0.005, v[1]) * smooth(0.3, 0.34, Math.abs(v[0])), smooth(an + 0.06, an + 0.02, v[1])); let q = [0, 0, 0]; for (const j of nb[i]) q = add(q, V[j]); return mix3(v, mul(q, 1 / nb[i].size), 0.5 * (1 - keep)); });
    P.forEach((v, i) => (V[i] = v));
  }

  const pivot = headOf("head"), HEAD = 1.2;
  const chinY = pivot[1] - 0.045;
  for (const v of V) {
    const t = smooth(chinY - 0.035, chinY + 0.035, v[1]);
    if (t > 0 && Math.abs(v[0]) < 0.13) { const k = 1 + (HEAD - 1) * t; v[0] = pivot[0] + (v[0] - pivot[0]) * k; v[1] = pivot[1] - 0.02 + (v[1] - pivot[1] + 0.02) * k; v[2] = pivot[2] + (v[2] - pivot[2]) * k; }
  }
}

// The pose library is written for hips at 0.8855 m; keep to it whatever the styling.
{ const k = 0.8855 / headOf("upperleg01.L")[1]; for (const v of V) { v[0] *= k; v[1] *= k; v[2] *= k; } }

// ---------------------------------------------------------------- rig
/** Our bone → its parent and the MakeHuman bone whose head it sits on. */
const RIG = [
  ["root", null, "spine05"],
  ["spine1", "root", "spine05"], ["spine2", "spine1", "spine04"], ["spine3", "spine2", "spine03"],
  ["spine4", "spine3", "spine02"], ["spine5", "spine4", "spine01"],
  ["neck1", "spine5", "neck01"], ["neck2", "neck1", "neck02"], ["head", "neck2", "head"],
];
for (const s of ["L", "R"]) {
  RIG.push(
    ["eye" + s, "head", "eye." + s], ["lid" + s, "head", "eye." + s],
    ["clav" + s, "spine5", "clavicle." + s], ["delt" + s, "clav" + s, "upperarm01." + s],
    ["uarm" + s, "clav" + s, "upperarm01." + s], ["uarmT" + s, "uarm" + s, "upperarm02." + s],
    ["farm" + s, "uarmT" + s, "lowerarm01." + s], ["farmT" + s, "farm" + s, "lowerarm02." + s],
    ["hand" + s, "farmT" + s, "wrist." + s],
    ["glute" + s, "root", "upperleg01." + s],
    ["thigh" + s, "root", "upperleg01." + s], ["thighT" + s, "thigh" + s, "upperleg02." + s],
    ["shin" + s, "thighT" + s, "lowerleg01." + s], ["shinT" + s, "shin" + s, "lowerleg02." + s],
    ["foot" + s, "shinT" + s, "foot." + s], ["toe" + s, "foot" + s, "toe3-1." + s],
  );
  for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++)
    RIG.push([`f${f}${k}${s}`, k === 1 ? "hand" + s : `f${f}${k - 1}${s}`, `finger${f}-${k}.${s}`]);
}
const bones = RIG.map(([name, parent, mh]) => ({ name, parent, head: headOf(mh) }));
const B = Object.fromEntries(bones.map((b, i) => [b.name, i]));
const NB = bones.length;
/** Where the rebuilt eyes sit, and how big they are. */
const EYE = [0.0385, headOf("eye.L")[1] - 0.001, 0], EYE_R = 0.0182, MOUTH_Y = EYE[1] - 0.0615;
bones[B.root].head = [0, mean([headOf("upperleg01.L"), headOf("upperleg01.R")].map((_, i) => i) && skel.joints[skel.bones["upperleg01.L"].head].concat(skel.joints[skel.bones["upperleg01.R"].head]))[1], headOf("upperleg01.L")[2]];

for (const s of ["L", "R"]) for (const [t, a, b] of [["uarmT", "uarm", "farm"], ["farmT", "farm", "hand"], ["thighT", "thigh", "shin"], ["shinT", "shin", "foot"]]) {
  const A = bones[B[a + s]].head, D = sub(bones[B[b + s]].head, A), q = sub(bones[B[t + s]].head, A);
  bones[B[t + s]].head = add(A, mul(D, dot(q, D) / dot(D, D)));
}
const toOurs = (mh) => {
  const s = mh.endsWith(".L") ? "L" : mh.endsWith(".R") ? "R" : "";
  const n = mh.replace(/\.[LR]$/, "");
  const direct = {
    root: "root", spine05: "spine1", spine04: "spine2", spine03: "spine3", spine02: "spine4", spine01: "spine5",
    neck01: "neck1", neck02: "neck2", neck03: "neck2", head: "head", breast: "spine4",
    clavicle: "clav" + s, shoulder01: "delt" + s, upperarm01: "uarm" + s, upperarm02: "uarmT" + s,
    lowerarm01: "farm" + s, lowerarm02: "farmT" + s, wrist: "hand" + s, pelvis: "glute" + s,
    upperleg01: "thigh" + s, upperleg02: "thighT" + s, lowerleg01: "shin" + s, lowerleg02: "shinT" + s,
    foot: "foot" + s, orbicularis03: "lid" + s, eye: "eye" + s,
  }[n];
  if (direct) return direct;
  if (n.startsWith("toe")) return "toe" + s;
  if (n.startsWith("metacarpal")) return "hand" + s;
  const f = n.match(/^finger(\d)-(\d)$/);
  if (f) return `f${f[1]}${f[2]}${s}`;
  return "head"; // jaw, lips and the rest of the face stay with the skull
};
const W = V.map(() => new Float32Array(NB));
for (const [mh, list] of Object.entries(JSON.parse(read("default_weights.mhw")).weights)) {
  const b = B[toOurs(mh)];
  for (const [i, w] of list) W[i][b] += w;
}

// ---------------------------------------------------------------- mesh tools
/** A working mesh: vertices {p, w, uv, c} and triangles. */
const fromGroup = (g, withUv = false) => {
  const m = { v: [], t: [] }, map = new Map();
  for (const f of groups[g]) {
    const ids = f.map(([vi, ti]) => {
      const k = withUv ? vi + "/" + ti : vi;
      if (!map.has(k)) { map.set(k, m.v.length); m.v.push({ p: [...V[vi]], w: W[vi], uv: withUv ? VT[ti] : [0, 0], src: vi }); }
      return map.get(k);
    });
    m.t.push([ids[0], ids[1], ids[2]]);
    if (ids.length === 4) m.t.push([ids[0], ids[2], ids[3]]);
  }
  return m;
};
const lerpV = (a, b, t) => ({ p: mix3(a.p, b.p, t), w: a.w.map((x, i) => mix(x, b.w[i], t)), uv: [mix(a.uv[0], b.uv[0], t), mix(a.uv[1], b.uv[1], t)], arm: a.arm !== undefined ? mix(a.arm, b.arm, t) : undefined, n: a.n && b.n ? norm(mix3(a.n, b.n, t)) : undefined });

function normals(m) {
  // Weld by position so UV seams do not show as creases.
  const key = (p) => p.map((x) => Math.round(x * 2e5)).join();
  const acc = new Map();
  for (const [a, b, c] of m.t) {
    const [A, B_, C] = [m.v[a].p, m.v[b].p, m.v[c].p];
    const n = cross(sub(B_, A), sub(C, A));
    for (const [i, u, w] of [[a, B_, C], [b, C, A], [c, A, B_]]) {
      const e1 = norm(sub(u, m.v[i].p)), e2 = norm(sub(w, m.v[i].p));
      const ang = Math.acos(clamp(dot(e1, e2), -1, 1));
      const k = key(m.v[i].p);
      acc.set(k, add(acc.get(k) ?? [0, 0, 0], mul(norm(n), ang)));
    }
  }
  for (const v of m.v) v.n = norm(acc.get(key(v.p)) ?? [0, 1, 0]);
  return m;
}
function compact(m) {
  const map = new Map(), v = [];
  const t = m.t.map((tri) => tri.map((i) => { if (!map.has(i)) { map.set(i, v.length); v.push(m.v[i]); } return map.get(i); }));
  return { v, t, rim: m.rim?.map((e) => e.map((i) => map.get(i))) };
}
/** Keep the part of the mesh where f(p) >= 0, cutting triangles cleanly. */
function clip(m, f) {
  const d = m.v.map((v) => f(v.p, v)), o = { v: [...m.v], t: [], rim: [] }, cut = new Map();
  const at = (a, b) => {
    const k = a < b ? a + "_" + b : b + "_" + a;
    if (!cut.has(k)) { cut.set(k, o.v.length); const [i, j] = a < b ? [a, b] : [b, a]; o.v.push(lerpV(m.v[i], m.v[j], clamp(d[i] / (d[i] - d[j])))); }
    return cut.get(k);
  };
  for (const t of m.t) {
    const inn = t.filter((i) => d[i] >= 0).length;
    if (inn === 3) o.t.push(t);
    else if (inn > 0) {
      let r = 0;
      while (!(inn === 1 ? d[t[r]] >= 0 : d[t[r]] < 0)) r++;
      const [a, b, c] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]];
      const ab = at(a, b), ac = at(a, c);
      if (inn === 1) { o.t.push([a, ab, ac]); o.rim.push([ab, ac]); }
      else { o.t.push([ab, b, c], [ab, c, ac]); o.rim.push([ac, ab]); }
    }
  }
  return compact(o);
}
/** One round of Loop subdivision, carrying the skin weights along. */
function subdivide(m) {
  const edge = new Map(), ek = (a, b) => (a < b ? a + "_" + b : b + "_" + a);
  const nb = m.v.map(() => new Set());
  m.t.forEach(([a, b, c]) => {
    for (const [i, j, k] of [[a, b, c], [b, c, a], [c, a, b]]) {
      nb[i].add(j); nb[j].add(i);
      const e = ek(i, j); if (!edge.has(e)) edge.set(e, { i, j, o: [] }); edge.get(e).o.push(k);
    }
  });
  const bound = m.v.map(() => []);
  for (const e of edge.values()) if (e.o.length === 1) { bound[e.i].push(e.j); bound[e.j].push(e.i); }
  const comb = (list) => {
    const r = { p: [0, 0, 0], w: new Float32Array(NB), uv: [0, 0], ao: 0 };
    for (const [i, k] of list) { const v = m.v[i]; r.p = add(r.p, mul(v.p, k)); for (let q = 0; q < NB; q++) r.w[q] += v.w[q] * k; r.uv[0] += v.uv[0] * k; r.uv[1] += v.uv[1] * k; r.ao += (v.ao ?? 1) * k; }
    return r;
  };
  const v = m.v.map((_, i) => {
    if (bound[i].length >= 2) return comb([[i, 0.75], [bound[i][0], 0.125], [bound[i][1], 0.125]]);
    const n = nb[i].size, beta = n === 3 ? 3 / 16 : 3 / (8 * n);
    return comb([[i, 1 - n * beta], ...[...nb[i]].map((j) => [j, beta])]);
  });
  const id = new Map();
  for (const [k, e] of edge) { id.set(k, v.length); v.push(e.o.length === 2 ? comb([[e.i, 0.375], [e.j, 0.375], [e.o[0], 0.125], [e.o[1], 0.125]]) : comb([[e.i, 0.5], [e.j, 0.5]])); }
  const t = [];
  for (const [a, b, c] of m.t) { const x = id.get(ek(a, b)), y = id.get(ek(b, c)), z = id.get(ek(c, a)); t.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); }
  return { v, t };
}
function relax(m, rounds, k = 0.5) {
  const nb = m.v.map(() => new Set());
  for (const [a, b, c] of m.t) { nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  for (let r = 0; r < rounds; r++) {
    const P = m.v.map((v, i) => { let s = [0, 0, 0]; for (const j of nb[i]) s = add(s, m.v[j].p); return mix3(v.p, mul(s, 1 / nb[i].size), k); });
    m.v.forEach((v, i) => (v.p = P[i]));
  }
  return m;
}
/** Turn the cut edge under, so cloth reads as having thickness. */
function hem(m, depth) {
  const inner = new Map();
  const inn = (i) => { if (!inner.has(i)) { inner.set(i, m.v.length); const v = m.v[i]; m.v.push({ ...v, p: sub(v.p, mul(v.n, depth)), uv: [...v.uv] }); } return inner.get(i); };
  for (const [a, b] of m.rim ?? []) { const x = inn(a), y = inn(b); m.t.push([a, x, b], [b, x, y]); }
  return m;
}
const paint = (m, c) => { for (const v of m.v) v.c = typeof c === "function" ? c(v) : c; return m; };
const merge = (...ms) => { const o = { v: [], t: [] }; for (const m of ms) { const b = o.v.length; o.v.push(...m.v); o.t.push(...m.t.map((t) => t.map((i) => i + b))); } return o; };
const rigid = (name) => { const w = new Float32Array(NB); w[B[name]] = 1; return w; };

// ---------------------------------------------------------------- the head
// The face is sculpted from simple rounded forms, then the body mesh is drawn
// onto that surface. It keeps the mesh (so neck, ears and texture layout carry
// straight on) but gives the smooth, deliberate shapes of a designed character.
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return mix(b, a, h) - k * h * (1 - h); };
const ell = (p, c, q) => { const d = sub(p, c), k0 = Math.hypot(d[0] / q[0], d[1] / q[1], d[2] / q[2]), k1 = Math.hypot(d[0] / q[0] ** 2, d[1] / q[1] ** 2, d[2] / q[2] ** 2); return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...q); };
const cap3 = (p, a, b, r1, r2) => { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d)); return len(sub(p, add(a, mul(d, t)))) - mix(r1, r2, t); };
const FZ = 0.118; // the plane of the face, roughly
let eyeZ = 0.1;
function headSdf(q, detail = true) {
  const p = [Math.abs(q[0]), q[1], q[2]], ey = EYE[1], my = MOUTH_Y;
  let d = ell(p, [0, ey + 0.036, 0.034], [0.082, 0.099, 0.1]);
  d = smin(d, ell(p, [0, ey - 0.018, 0.053], [0.0705, 0.072, 0.07]), 0.03);
  d = smin(d, ell(p, [0.031, ey - 0.031, 0.079], [0.036, 0.034, 0.036]), 0.03); // cheeks
  d = smin(d, ell(p, [0, my - 0.0165, 0.088], [0.0235, 0.0195, 0.0245]), 0.03); // chin
  d = smin(d, ell(p, [0, my + 0.006, 0.0945], [0.025, 0.023, 0.0215]), 0.024); // mouth mound
  d = smin(d, cap3(p, [0, 1.37, -0.012], [0, my + 0.006, 0.022], 0.0475, 0.043), 0.03); // neck
  if (!detail) return d;
  // eyes: a shallow socket with the lid rising softly over the ball
  d = -smin(-d, ell(p, [EYE[0], ey + 0.001, FZ + 0.012], [0.026, 0.015, 0.0135]), 0.013);
  d = smin(d, len(sub(p, [EYE[0], EYE[1], eyeZ])) - EYE_R * 1.085, 0.0065);
  // nose: a soft bridge into a small round tip
  d = smin(d, cap3(p, [0, ey - 0.004, FZ - 0.0035], [0, ey - 0.0335, FZ + 0.0085], 0.0048, 0.0068), 0.013);
  d = smin(d, ell(p, [0, ey - 0.0355, FZ + 0.0098], [0.0082, 0.0074, 0.0078]), 0.006);
  d = smin(d, ell(p, [0.0074, ey - 0.0378, FZ + 0.0035], [0.0052, 0.005, 0.0062]), 0.005);
  // lips: a bow above, a fuller curve below, corners turned up
  const lipW = 0.0185, lift = 11.4 * p[0] * p[0], mz = FZ - 0.0012 - 7 * p[0] * p[0], tx = clamp(p[0] / lipW), th = Math.sqrt(Math.max(0, 1 - tx * tx));
  if (p[0] < lipW + 0.01) {
    d = smin(d, Math.hypot(Math.max(0, p[0] - lipW * 0.86), p[1] - my - lift - 0.0027, p[2] - mz) - 0.0036 * (0.35 + 0.65 * th), 0.0032);
    d = smin(d, Math.hypot(Math.max(0, p[0] - lipW * 0.74), p[1] - my - lift + 0.0036, p[2] - mz + 0.0004) - 0.0046 * (0.3 + 0.7 * th), 0.0036);
  }
  return d;
}
const grad = (f, p, h = 4e-4) => norm([f([p[0] + h, p[1], p[2]]) - f([p[0] - h, p[1], p[2]]), f([p[0], p[1] + h, p[2]]) - f([p[0], p[1] - h, p[2]]), f([p[0], p[1], p[2] + h]) - f([p[0], p[1], p[2] - h])]);
const onto = (p, f = headSdf, n = 7) => { let q = p; for (let i = 0; i < n; i++) { const d = f(q); if (Math.abs(d) < 1e-5) break; q = sub(q, mul(grad(f, q), d * 0.92)); } return q; };
// Seat the eyeballs so they just break the surface of the socket.
{ let z = 0.2; while (headSdf([EYE[0], EYE[1], z], false) > 0) z -= 0.0003; eyeZ = z - EYE_R + 0.0012; }
EYE[2] = eyeZ;
for (const q of ["L", "R"]) for (const n of ["eye", "lid"]) bones[B[n + q]].head = [q === "L" ? EYE[0] : -EYE[0], EYE[1], EYE[2]];
/** Positive outside the eye opening: a soft almond, lifted at the outer corner. */
const eyeEdge = (p) => {
  if (p[2] < EYE[2] - 0.004) return 1;
  const x = (Math.abs(p[0]) - EYE[0]) / 0.0188, y = p[1] - EYE[1] - 0.0016 * x, h = Math.max(0.0001, 1 - Math.abs(x) ** 2.3) ** 0.72;
  return Math.max(Math.abs(x) - 1, y > 0 ? y / 0.0122 - h : -y / 0.0092 - h) * 0.01;
};
function sculptHead(m) {
  const weld = new Map(), key = (p) => p.map((x) => Math.round(x * 2e5)).join(), id = m.v.map((v) => { const k = key(v.p); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
  let n = weld.size; const P = Array(n), raw = Array(n);
  m.v.forEach((v, i) => { P[id[i]] = v.p; raw[id[i]] = v.p; });
  // Drop what lies inside the head: sockets, mouth and nostrils.
  const old = ["eye.L", "eye.R"].map(headOf), O = [0, EYE[1] - 0.01, 0.02], bins = new Map(), bin = (d) => Math.round(Math.atan2(d[0], d[2]) * 14) + "," + Math.round(Math.asin(clamp(d[1], -1, 1)) * 14);
  for (const p of raw) if (p[1] > MOUTH_Y - 0.06 && Math.abs(p[0]) < 0.086) { const d = sub(p, O), l = len(d), b = bin(mul(d, 1 / l)); bins.set(b, Math.max(bins.get(b) ?? 0, l)); }
  const hidden = raw.map((p) => { if (p[1] < MOUTH_Y - 0.05 || p[2] < 0.03 || Math.abs(p[0]) > 0.07) return false; const d = sub(p, O), l = len(d); return l < (bins.get(bin(mul(d, 1 / l))) ?? 0) - 0.0135; });
  m.t = m.t.filter((t) => !t.some((i) => hidden[id[i]]));
  { // Close every hole that leaves (eyes, nostrils, mouth) with two rings and a centre.
    const edges = new Map(); for (const t of m.t) for (let k = 0; k < 3; k++) edges.set(id[t[k]] + "_" + id[t[(k + 1) % 3]], [t[k], t[(k + 1) % 3]]);
    const next = new Map(); for (const [k, [a, b]] of edges) { const [x, y] = k.split("_"); if (!edges.has(y + "_" + x)) next.set(id[b], [id[a], b, a]); }
    const add1 = (p, uv, w) => { const i = m.v.push({ p, uv, w }) - 1; id.push(n); P[n] = p; raw[n] = p; hidden[n] = false; n++; return i; };
    while (next.size) {
      const start = next.keys().next().value, loop = []; let at = start;
      while (next.has(at)) { const [to, vi] = next.get(at); next.delete(at); loop.push(vi); at = to; }
      const c = mul(loop.reduce((q, i) => add(q, m.v[i].p), [0, 0, 0]), 1 / loop.length);
      if (loop.length < 3 || loop.length > 90 || c[1] < MOUTH_Y - 0.05 || Math.abs(c[0]) > 0.075) continue;
      const w0 = m.v[loop[0]].w, L = loop.length, uv = loop.map((i) => m.v[i].uv); let ring = loop;
      for (const f of [0.36, 0.7]) { const nx = loop.map((i, k) => add1(mix3(m.v[i].p, c, f), uv[k], w0)); for (let k = 0; k < L; k++) { const a = ring[k], b = ring[(k + 1) % L], x = nx[k], y = nx[(k + 1) % L]; m.t.push([a, b, x], [b, y, x]); } ring = nx; }
      const mid = add1(c, uv[0], w0); for (let k = 0; k < L; k++) { const i = m.v.push({ p: c, uv: uv[k], w: w0 }) - 1; id.push(id[mid]); m.t.push([ring[k], ring[(k + 1) % L], i]); }
    }
  }
  const nb = Array.from({ length: n }, () => new Set());
  for (const t of m.t) for (let k = 0; k < 3; k++) nb[id[t[k]]].add(id[t[(k + 1) % 3]]).add(id[t[(k + 2) % 3]]);
  // How much each point belongs to the new face. Ears and neck stay as they are.
  const own = raw.map((p) => clamp(smooth(0.076, 0.068, Math.abs(p[0])) + smooth(0.052, 0.07, p[2])) * smooth(MOUTH_Y - 0.085, MOUTH_Y - 0.05, p[1]));
  // Shift features to where the sculpt wants them before settling onto it.
  for (let i = 0; i < n; i++) if (own[i] > 0) for (const e of old) { const w = own[i] * Math.exp(-((len(sub(raw[i], e)) / 0.026) ** 2)); P[i] = add(P[i], [Math.sign(e[0]) * (EYE[0] - Math.abs(e[0])) * w, (EYE[1] - e[1]) * w, 0]); }
  const soft = (p) => headSdf(p, false);
  for (let k = 0; k < 46; k++) {
    const Q = P.map((p, i) => { if (own[i] <= 0.001) return p; let c = [0, 0, 0], w = 0; for (const j of nb[i]) if (!hidden[j]) { c = add(c, P[j]); w++; } return w ? mix3(p, mul(c, 1 / w), 0.55 * own[i]) : p; });
    for (let i = 0; i < n; i++) if (own[i] > 0.001) P[i] = mix3(Q[i], onto(Q[i], k < 30 ? soft : headSdf, 4), own[i]);
  }
  // Ease the join under the jaw and round the neck.
  const join = raw.map((p) => smooth(MOUTH_Y - 0.135, MOUTH_Y - 0.09, p[1]) * smooth(MOUTH_Y - 0.04, MOUTH_Y - 0.062, p[1]) * smooth(0.095, 0.08, Math.abs(p[0])));
  const jb = raw.map((p) => smooth(EYE[1] - 0.01, EYE[1] - 0.05, p[1]) * smooth(0.04, 0.0, p[2]) * smooth(0.085, 0.065, Math.abs(p[0])) * smooth(MOUTH_Y - 0.135, MOUTH_Y - 0.09, p[1]));
  for (let k = 0; k < 34; k++) { const Q = P.map((p, i) => { const j = Math.max(join[i], jb[i]); if (j <= 0) return p; let c = [0, 0, 0]; for (const q of nb[i]) c = add(c, P[q]); return mix3(p, mul(c, 1 / nb[i].size), 0.55 * j); }); Q.forEach((q, i) => (P[i] = q)); }
  m.v.forEach((v, i) => { v.p = P[id[i]]; if (own[id[i]] > 0.5) { const w = new Float32Array(NB), up = smooth(MOUTH_Y - 0.05, MOUTH_Y - 0.02, v.p[1]); for (let b = 0; b < NB; b++) w[b] = v.w[b] * (1 - up); w[B.head] += up; v.w = w; } });
}

// ---------------------------------------------------------------- landmarks
const H = (n) => bones[B[n]].head;
const eyeL = H("eyeL"), shoulder = H("uarmL");
const waistY = mix(H("spine2")[1], H("spine3")[1], 0.35);
const bandY = waistY - 0.042;
const skinMesh = fromGroup("body", true);
sculptHead(skinMesh);
const headVerts = skinMesh.v.filter((v) => v.w[B.head] > 0.9 && v.p[1] > eyeL[1] - 0.02);
const top = Math.max(...headVerts.map((v) => v.p[1]));
const C = [0, mix(eyeL[1], top, 0.38), (Math.max(...headVerts.map((v) => v.p[2])) + Math.min(...headVerts.map((v) => v.p[2]))) / 2 - 0.004];
const earV = headVerts.reduce((a, b) => (b.p[0] > a.p[0] ? b : a)).p;
console.log("height", top.toFixed(3), "eye", eyeL.map((x) => +x.toFixed(3)), "headCentre", C.map((x) => +x.toFixed(3)), "ear", earV.map((x) => +x.toFixed(3)), "waist", waistY.toFixed(3), "shoulder", shoulder.map((x) => +x.toFixed(3)));

// ---------------------------------------------------------------- outfit
// A white one-piece look: a V-neck camisole on fine straps, leggings to mid-calf.
const calfY = mix(H("footL")[1], H("shinL")[1], 0.36);
const armBones = bones.map((b, i) => (/^(uarm|farm|hand|f\d)/.test(b.name) ? i : -1)).filter((i) => i >= 0);
const armW = (v) => armBones.reduce((s, b) => s + v.w[b], 0) / (v.w.reduce((s, x) => s + x, 0) || 1);
const delt = [B.deltL, B.deltR];
const strapX = 0.067, underarm = shoulder[1] - 0.083;
/** The top edge of the bodice at a given distance from the centre line. */
const edgeY = (x, front) => {
  const vee = shoulder[1] - (front ? 0.112 : 0.135), peak = shoulder[1] - (front ? 0.04 : 0.062);
  return x < strapX ? mix(vee, peak, (x / strapX) ** (front ? 1.05 : 1.7)) : mix(peak, underarm, clamp((x - strapX) / 0.082) ** 0.72);
};
const fSuit = (p, v) => {
  const x = Math.abs(p[0]), f = smooth(-0.02, 0.03, p[2] - H("neck1")[2]);
  const top = mix(edgeY(x, false), edgeY(x, true), f) - p[1], arm = v.arm ?? armW(v);
  return Math.min(p[1] - calfY, top * 0.75, (0.62 - arm) * 0.13);
};
const suit = () => {
  const raw = fromGroup("helper-tights"), y0 = H("thighL")[1];
  { // Cloth spans hollows rather than following every contour beneath it.
    const q = raw.v.map((v) => smooth(0.16, 0.05, Math.abs(v.p[1] - y0 + 0.04)) * smooth(0.12, 0.06, Math.abs(v.p[0])));
    for (let k = 0; k < 14; k++) { const b4 = raw.v.map((v) => v.p); relax(raw, 1, 0.6); raw.v.forEach((v, i) => (v.p = mix3(b4[i], v.p, Math.max(q[i], k < 3 ? 0.6 : 0)))); }
    normals(raw); raw.v.forEach((v, i) => { v.p = add(v.p, mul(v.n, 0.006 * q[i])); });
  }
  const m = normals(subdivide(raw)), nb = m.v.map(() => []);
  for (const [a, b, c] of m.t) { nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b); }
  // Even out the shoulder field so the seam is cut as one clean curve.
  for (const v of m.v) v.arm = armW(v) + 0.62 * (v.w[delt[0]] + v.w[delt[1]]);
  for (let k = 0; k < 14; k++) { const q = m.v.map((v, i) => (v.arm + nb[i].reduce((s, j) => s + m.v[j].arm, 0) / nb[i].length) / 2); m.v.forEach((v, i) => (v.arm = q[i])); }
  return m;
};
const garment = (f, lift, c, depth = 0.004) => {
  // Shading normals come from the uncut suit, so cut edges stay smooth.
  const m = clip(LOW ? suit() : normals(subdivide(suit())), f);
  for (const v of m.v) v.p = add(v.p, mul(v.n, lift));
  for (const v of m.v) v.w = nearSkin(v.p) ?? v.w;
  hem(m, depth);
  for (const v of m.v) v.uv = [Math.atan2(v.p[0] - Math.sign(v.p[0]) * (v.p[1] < bandY - 0.1 ? 0.09 : 0), v.p[2]) * 1.2, v.p[1] * 6];
  return paint(m, c);
};
/** Cloth moves exactly as the skin beneath it. */
const nearSkin = (() => {
  const cell = 0.02, G = new Map(), k = (p) => p.map((x) => Math.floor(x / cell)).join();
  for (const v of skinMesh.v) (G.get(k(v.p)) ?? G.set(k(v.p), []).get(k(v.p))).push(v);
  return (p) => {
    const c = p.map((x) => Math.floor(x / cell)), near = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) for (const v of G.get([c[0] + a, c[1] + b, c[2] + d].join()) ?? []) near.push([len(sub(v.p, p)), v]);
    near.sort((a, b) => a[0] - b[0]); if (!near.length) return null;
    const w = new Float32Array(NB); let sum = 0;
    for (const [d, v] of near.slice(0, 6)) { const q = 1 / (d + 0.002) ** 2; sum += q; for (let b = 0; b < NB; b++) w[b] += v.w[b] * q; }
    for (let b = 0; b < NB; b++) w[b] /= sum; return w;
  };
})();
const GOLD = lin(hex("#c9a961")), WHITE = lin(hex("#f6f1ea")), PIPE = lin(hex("#fffaf2"));
const base = garment(fSuit, 0.0024, WHITE);
// Fine straps, laid over the shoulder along the skin.
const straps = [1, -1].map((q) => {
  const torso = skinMesh.t.map((t) => t.map((i) => skinMesh.v[i].p)).filter((T) => T.some((p) => p[0] * q > 0.03 && Math.abs(p[0]) < 0.13 && p[1] > shoulder[1] - 0.18 && p[1] < shoulder[1] + 0.12));
  const O = [0, shoulder[1] - 0.062, H("uarmL")[2] - 0.004], hit = (o, d) => { let best = 0; for (const [P, Q, R] of torso) { const a = sub(Q, P), b = sub(R, P), h = cross(d, b), det = dot(a, h); if (Math.abs(det) < 1e-13) continue; const e = sub(o, P), u = dot(e, h) / det; if (u < 0 || u > 1) continue; const k = cross(e, a), v = dot(d, k) / det; if (v < 0 || u + v > 1) continue; best = Math.max(best, dot(b, k) / det); } return best; };
  const N = 40, pts = []; for (let i = 0; i <= N; i++) { const t = i / N, an = mix(-0.02, Math.PI + 0.12, t), o = [q * (strapX - 0.004 * Math.sin(Math.PI * t)), O[1], O[2]], d = [0, Math.sin(an), Math.cos(an)], h = hit(o, d); pts.push(h ? add(o, mul(d, h + 0.0016)) : null); }
  for (let k = 0; k < 6; k++) for (let i = 0; i <= N; i++) if (!pts[i]) pts[i] = pts[i - 1] ?? pts[i + 1]; for (let k = 0; k < 4; k++) for (let i = 1; i < N; i++) pts[i] = mix3(pts[i], mul(add(pts[i - 1], pts[i + 1]), 0.5), 0.5);
  for (let i = 0; i <= N; i++) { const o = [pts[i][0], O[1], O[2]], d = sub(pts[i], o), l = len(d), h = hit(o, mul(d, 1 / l)); pts[i] = add(o, mul(d, Math.max(l, h + 0.0034) / l)); }
  const m = { v: [], t: [] }, HW = 0.0052, prof = [[-1, 0], [-0.8, 0.9], [0, 1.15], [0.8, 0.9], [1, 0], [0.8, -0.9], [-0.8, -0.9]], K = prof.length;
  for (let i = 0; i <= N; i++) { const tan = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), nrm = norm(sub(pts[i], [q * strapX, O[1], O[2]])), side = norm(cross(tan, nrm)); for (let k = 0; k <= K; k++) { const [a, b] = prof[k % K]; const p = add(pts[i], add(mul(side, a * HW), mul(nrm, b * 0.0011))); m.v.push({ p, w: nearSkin(p) ?? rigid("spine5"), uv: [k * 0.1, i * 0.2] }); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + K + 1; m.t.push([a, a + 1, b], [a + 1, b + 1, b]); }
  normals(m); const c = m.v[(K + 1) * (N >> 1) + 2]; if (dot(c.n, sub(c.p, [q * strapX, O[1], O[2]])) < 0) { m.t = m.t.map(([a, b, d]) => [a, d, b]); normals(m); } return paint(m, PIPE);
});
const cloth = merge(base, ...straps);

// Skin hidden well under cloth is removed: fewer triangles and no poke-through.
skinMesh.t = skinMesh.t.filter((t) => !t.every((i) => armW(skinMesh.v[i]) < 0.5 && fSuit(skinMesh.v[i].p, skinMesh.v[i]) > 0.012));
/** Loop subdivision that respects UV seams, by smoothing a welded copy. */
function refine(m) {
  const key = new Map(), w = { v: [], t: [] };
  const id = m.v.map((v) => { const k = v.p.map((x) => Math.round(x * 2e5)).join(); if (!key.has(k)) { key.set(k, w.v.length); w.v.push(v); } return key.get(k); });
  w.t = m.t.map((t) => t.map((i) => id[i]));
  const fine = subdivide(w), o = { v: [], t: [] }, map = new Map();
  // Triangle n of the coarse mesh becomes 4n…4n+3, in a fixed corner order.
  m.t.forEach((t, n) => {
    const uv = t.map((i) => m.v[i].uv), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], U = [uv[0], uv[1], uv[2], mid(uv[0], uv[1]), mid(uv[1], uv[2]), mid(uv[2], uv[0])];
    const order = [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]];
    for (let q = 0; q < 4; q++) o.t.push(fine.t[4 * n + q].map((fi, c) => { const u = U[order[q][c]], k = fi + "/" + u[0].toFixed(6) + "/" + u[1].toFixed(6); if (!map.has(k)) { map.set(k, o.v.length); o.v.push({ ...fine.v[fi], uv: u }); } return map.get(k); }));
  });
  return o;
}
let skin = normals(clip(compact(skinMesh), eyeEdge));
{ // turn the rim of each eye inwards, then add the moving upper lid
  const inner = new Map(), back = (i) => { if (!inner.has(i)) { const v = skin.v[i], c = [Math.sign(v.p[0]) * EYE[0], EYE[1], EYE[2]]; inner.set(i, skin.v.push({ ...v, p: add(c, mul(norm(sub(v.p, c)), EYE_R * 1.004)), uv: v.uv }) - 1); } return inner.get(i); };
  for (const [a, b] of skin.rim) { const x = back(a), y = back(b); skin.t.push([a, x, b], [b, x, y]); }
  const at = [EYE[0], EYE[1] + 0.0175, FZ], spot = skin.v.reduce((a, b) => (len(sub(b.p, at)) < len(sub(a.p, at)) ? b : a)).uv;
  for (const q of [1, -1]) {
    const base = skin.v.length, NX = 26, NY = 16, c = [q * EYE[0], EYE[1], EYE[2]], w = rigid(q > 0 ? "lidL" : "lidR");
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const yaw = ((i / NX) * 2 - 1) * 1.45, el = 0.4 + (j / NY) * 1.5, d = [Math.sin(yaw), Math.cos(yaw) * Math.sin(el), Math.cos(yaw) * Math.cos(el)];
      skin.v.push({ p: add(c, mul(d, EYE_R * (1.052 + 0.012 * smooth(0, 0.25, j / NY)))), n: d, w, uv: spot });
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = base + j * (NX + 1) + i, b = a + NX + 1; skin.t.push([a, a + 1, b], [a + 1, b + 1, b]); }
  }
  normals(skin);
}

// ---------------------------------------------------------------- hair
const bunDir = norm([0, 0.93, -0.42]);
const HAIR = lin(hex("#24140f")), HAIR_HI = lin(hex("#5a3524"));
const hairF = (p) => {
  const zF = C[2] + 0.095, yF = eyeL[1] + 0.07, zN = C[2] - 0.085, yN = eyeL[1] - 0.062;
  const x = Math.abs(p[0]);
  const line = yF + ((yF - yN) / (zF - zN)) * (p[2] - zF) - 0.10 * x + 0.9 * x * x * 6 * smooth(0.02, 0.1, p[2] - C[2]) * 0.6;
  // Keep clear of the ears, with a soft wisp of hair in front of them.
  const ear = (Math.hypot((x - earV[0]) / 1.4, (p[1] - earV[1] + 0.012) / 1.25, p[2] - earV[2] + 0.002) - 0.024);
  return Math.min(p[1] - line, x > earV[0] * 0.8 ? ear : 1);
};
// The scalp is a polar grid around the bun, shrink-wrapped to the skull. Hair is
// combed along its meridians, so the strands and the hairline both come out clean.
const NU = LOW ? 96 : 200, NVV = LOW ? 26 : 48;
const capGrid = (() => {
  const headT = skinMesh.t.filter((t) => t.every((i) => skinMesh.v[i].w[B.head] > 0.3)).map((t) => t.map((i) => skinMesh.v[i].p));
  const e1 = [1, 0, 0], e2 = norm(cross(bunDir, e1));
  const dir = (u, th) => add(mul(bunDir, Math.cos(th)), mul(add(mul(e1, Math.cos(u)), mul(e2, Math.sin(u))), Math.sin(th)));
  const skull = (d) => { // outermost hit, ignoring the ears
    let r = 0;
    for (const [P, Q, R] of headT) {
      const a = sub(Q, P), b = sub(R, P), h = cross(d, b), det = dot(a, h); if (Math.abs(det) < 1e-13) continue;
      const s = sub(C, P), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, a), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
      const t = dot(b, q) / det; if (t > r && Math.abs(C[0] + d[0] * t) < earV[0] * 0.86) r = t;
    }
    return r;
  };
  const TH = 2.35, rows = [];
  for (let j = 0; j <= NVV * 2; j++) rows.push(Array.from({ length: NU }, (_, i) => skull(dir((i / NU) * Math.PI * 2, Math.max(0.001, (j / (NVV * 2)) * TH)))));
  for (let k = 0; k < 40; k++) for (const row of rows) for (let i = 0; i < NU; i++) if (!row[i]) row[i] = (row[(i + 1) % NU] || row[(i + NU - 1) % NU]) * 0.999;
  for (let k = 0; k < 3; k++) for (let j = 1; j < rows.length - 1; j++) for (let i = 0; i < NU; i++) rows[j][i] = (rows[j][i] * 2 + rows[j - 1][i] + rows[j + 1][i] + rows[j][(i + 1) % NU] + rows[j][(i + NU - 1) % NU]) / 6;
  const rad = (i, th) => { const f = clamp(th / TH) * NVV * 2, j = Math.min(rows.length - 2, Math.floor(f)); return mix(rows[j][i % NU], rows[j + 1][i % NU], f - j); };
  let end = Array.from({ length: NU }, (_, i) => { for (let th = 0.5; th < TH; th += 0.01) if (hairF(add(C, mul(dir((i / NU) * Math.PI * 2, th), rad(i, th)))) < 0) return th; return TH; });
  for (let k = 0; k < 4; k++) end = end.map((x, i) => (x * 2 + end[(i + 1) % NU] + end[(i + NU - 1) % NU]) / 4);
  return { dir, rad, end };
})();
const cap = { v: [], t: [] };
for (let j = 0; j <= NVV + 2; j++) for (let i = 0; i <= NU; i++) {
  const a = (i / NU) * Math.PI * 2, end = capGrid.end[i % NU], s = Math.min(1, j / NVV), th = Math.max(0.02, end * s), d = capGrid.dir(a, th);
  const lock = Math.sin(a * 17 + Math.sin(s * 4 + a * 3) * 0.7) * 0.55 + Math.sin(a * 41 + 1.3) * 0.25 + Math.sin(a * 5 + 0.6) * 0.5;
  const body = smooth(0, 0.3, 1 - s), under = j > NVV ? (j - NVV) * 0.0042 : 0;
  const crown = 0.006 * smooth(0.25, 0.7, s) * smooth(1, 0.7, s);
  cap.v.push({ p: add(C, mul(d, capGrid.rad(i, th) + 0.0042 + 0.0105 * body + crown + 0.0017 * lock * smooth(0, 0.12, 1 - s + 0.03) - under)), w: rigid("head"), uv: [(i / NU) * 9, s] });
}
for (let j = 0; j < NVV + 2; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; cap.t.push([a, b, a + 1], [a + 1, b, b + 1]); }
normals(cap);
{ const k = cap.v[(NU + 1) * 12 + 5]; if (dot(k.n, sub(k.p, C)) < 0) { cap.t = cap.t.map(([a, b, c]) => [a, c, b]); normals(cap); } }
/** A tapered tube along a path, for the bun, brows and loose strands. */
const tube = (pathFn, rFn, n, sides, bone, flat = 1, upHint = [0, 1, 0]) => {
  const m = { v: [], t: [] };
  for (let i = 0; i <= n; i++) {
    const s = i / n, p = pathFn(s), tan = norm(sub(pathFn(Math.min(1, s + 1e-3)), pathFn(Math.max(0, s - 1e-3))));
    const e1 = norm(cross(tan, upHint)), e2 = cross(e1, tan), r = rFn(s);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      m.v.push({ p: add(p, add(mul(e1, Math.cos(a) * r * flat), mul(e2, Math.sin(a) * r))), w: rigid(bone), uv: [(k / sides) * 2, s * 2] });
    }
  }
  const q = sides + 1;
  for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const a = i * q + k; m.t.push([a, a + 1, a + q], [a + 1, a + q + 1, a + q]); }
  // Make sure the surface faces outwards whichever way the path runs.
  normals(m);
  const mid = m.v[Math.floor(n / 2) * q], c = pathFn(Math.floor(n / 2) / n);
  if (dot(mid.n, sub(mid.p, c)) < 0) { m.t = m.t.map(([a, b, c2]) => [a, c2, b]); normals(m); }
  return m;
};
const bunC = (() => { // sit the bun on the hair surface
  let best = 0; for (const v of cap.v) { const q = sub(v.p, C), d = dot(q, bunDir); if (len(sub(q, mul(bunDir, d))) < 0.02) best = Math.max(best, d); }
  return add(C, mul(bunDir, best));
})();
const bx = [1, 0, 0], by = norm(cross(bunDir, bx));
// The bun: hair wound round and round into a full, slightly tall knot.
const bun = (() => {
  const m = { v: [], t: [] }, M = LOW ? 40 : 72, N = LOW ? 44 : 84, R = 0.049, mid = add(bunC, mul(bunDir, 0.04));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) {
    const ph = 0.03 + (j / N) * (Math.PI - 0.06), th = (i / M) * Math.PI * 2;
    const g = (ph / Math.PI) * 5.6 + th / (Math.PI * 2) + 0.12 * Math.sin(th * 2 + ph * 3), f = g - Math.floor(g), ridge = 1 - Math.abs(2 * f - 1) ** 3.2;
    const rr = R * (0.93 + 0.075 * ridge) * (1 + 0.012 * Math.sin(th * 3 + ph * 5));
    const d = add(mul(bunDir, -Math.cos(ph) * 0.98), add(mul(bx, Math.sin(ph) * Math.cos(th)), mul(by, Math.sin(ph) * Math.sin(th))));
    m.v.push({ p: add(mid, mul(d, rr)), w: rigid("head"), uv: [g * 1.5, 0.35] });
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; m.t.push([a, a + 1, b], [a + 1, b + 1, b]); }
  normals(m); const k = m.v[(M + 1) * (N >> 1) + 3]; if (dot(k.n, sub(k.p, mid)) < 0) { m.t = m.t.map(([a, b, c]) => [a, c, b]); normals(m); }
  return m;
})();
const tie = tube((s) => { const a = s * Math.PI * 2; return add(bunC, add(mul(bunDir, 0.0035), add(mul(bx, Math.cos(a) * 0.0285), mul(by, Math.sin(a) * 0.0285)))); }, () => 0.0036, 48, 10, "head", 1, bunDir);
const wisps = [];
if (!LOW) {
  // Loose hairs: at the temples, the nape and round the bun.
  let q = 9; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
    const st = [s * (earV[0] - 0.012 - rnd() * 0.004), earV[1] + 0.03 + rnd() * 0.012, earV[2] + 0.02 + rnd() * 0.016], l = 0.03 + rnd() * 0.045, cx = rnd() * 0.008, cz = rnd() * 0.02 - 0.004;
    wisps.push(tube((t) => add(st, [s * (cx * Math.sin(t * 2.6) - 0.004 * t), -l * t, cz * Math.sin(t * 2)]), (t) => 0.00055 * (1 - t * 0.9), 10, 4, "head"));
  }
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.283, e = rnd(), c0 = add(bunC, mul(bunDir, 0.04)), d = norm(add(mul(bunDir, 0.2 + e), add(mul(bx, Math.cos(a)), mul(by, Math.sin(a))))), t0 = norm(cross(d, bunDir)), l = 0.018 + rnd() * 0.02;
    wisps.push(tube((t) => add(c0, add(mul(norm(add(d, mul(t0, t * 0.6))), 0.047 + 0.007 * Math.sin(t * 3.1)), mul(bunDir, l * 0.1 * t))), (t) => 0.0004 * (1 - 0.8 * t), 8, 4, "head"));
  }
  for (const w of wisps) for (const v of w.v) v.uv = [v.uv[0], 0.5];
}
const hairTone = (v) => { const n = hash(Math.round(v.uv[0] * 14)); return mix3(HAIR, HAIR_HI, 0.12 + 0.3 * n * n); };
const hair = normals(paint(merge(cap, bun, ...wisps), hairTone));

// ---------------------------------------------------------------- face details
const frontHit = (x, y) => { // where the face surface is, looking from the front
  let z = -Infinity;
  for (const [a, b, c] of skin.t) {
    const [p, q, r] = [skin.v[a].p, skin.v[b].p, skin.v[c].p];
    const d = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(d) < 1e-12) continue;
    const u = ((x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / d, v = ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) z = Math.max(z, p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]));
  }
  return z;
};
const brows = [];
for (const s of [1, -1]) {
  const pts = [[-0.0175, 0.0285], [-0.007, 0.0325], [0.007, 0.0345], [0.02, 0.0315], [0.03, 0.0255]].map(([x, y]) => { const X = s * (eyeL[0] + x), Y = eyeL[1] + y; return [X, Y, frontHit(X, Y) + 0.0004]; });
  const at = (t) => { const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - k, g = (i) => pts[clamp(i, 0, pts.length - 1)];
    const [a, b, c, d] = [g(k - 1), g(k), g(k + 1), g(k + 2)]; return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3)); };
  brows.push(tube(at, (t) => 0.0027 * (0.6 + 0.4 * smooth(0, 0.15, t)) * (1 - 0.8 * smooth(0.45, 1, t)), 24, 8, "head", 0.42, [0, 1, 0]));
}
const lashes = [1, -1].flatMap((q) => {
  const c = [q * EYE[0], EYE[1], EYE[2]], w = rigid(q > 0 ? "lidL" : "lidR"), out = [];
  const edge = (yaw, lift = 0, k = 1.07) => add(c, mul([Math.sin(yaw), Math.cos(yaw) * Math.sin(0.385 + lift), Math.cos(yaw) * Math.cos(0.385 + lift)], EYE_R * k));
  const at = (t) => edge(q * mix(-1.02, 1.12, t), 0.02 * t); // inner to outer corner
  out.push(tube(at, (t) => 0.00105 * (0.3 + 0.7 * smooth(0, 0.55, t)) * (1 - 0.35 * smooth(0.85, 1, t)), 40, 8, "head", 1));
  const n = LOW ? 7 : 13;
  for (let i = 0; i < n; i++) {
    const t = 0.34 + (0.66 * i) / (n - 1), o = at(t), d = norm(add(sub(o, c), [q * 0.012 * t, -0.002, 0.006])), l = 0.0028 + 0.0052 * t ** 2;
    out.push(tube((k) => add(o, add(mul(d, l * k), [q * 0.0014 * t * k * k, 0.0022 * k * k, 0])), (k) => 0.00046 * (1 - 0.88 * k), 7, 5, "head"));
  }
  for (const m of out) for (const v of m.v) v.w = w;
  return out;
});
const onFace = (x, y) => { let z = 0.17; while (z > 0.05 && headSdf([x, y, z]) > 0) z -= 0.0002; return [x, y, z]; };
const smile = (x) => MOUTH_Y + 11.4 * x * x;
const lips = (() => {
  const m = { v: [], t: [] }, NX = 56, NY = 22, W = 0.0186;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const t = clamp((i / NX) * 2 - 1, -0.9995, 0.9995), a = Math.abs(t), x = t * W, up = 0.0061 * Math.sqrt(1 - t * t) * (1 - 0.3 * Math.exp(-((a / 0.17) ** 2)) + 0.12 * Math.exp(-(((a - 0.3) / 0.16) ** 2))), lo = 0.0082 * Math.sqrt(1 - a ** 2.2), q = j / NY, y = smile(x) + mix(-lo, up, q);
    const p = onFace(x, y), n = grad(headSdf, p), edge = smooth(0, 0.12, q) * smooth(1, 0.88, q) * smooth(1, 0.93, a), seam = Math.exp(-(((y - smile(x)) / 0.0008) ** 2));
    const line = 0.94 + 0.06 * Math.sin(x * 2600 + noise(x * 300, y * 300, 0) * 3);
    m.v.push({ p: add(p, mul(n, mix(-0.0002, 0.0005, edge) - 0.0007 * seam)), w: rigid("head"), uv: [i / NX, q], c: lin(mix3(mul(mix3(hex("#f0a08a"), hex("#ec6a52"), edge * (1 - 0.35 * a)), line), hex("#7a2219"), 0.8 * seam)) });
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; m.t.push([a, a + 1, b], [a + 1, b + 1, b]); }
  return normals(m);
})();
const dark = normals(paint(merge(...brows.map((m) => paint(m, lin(hex("#2c1812")))), ...lashes.map((m) => paint(m, lin(hex("#150c09"))))), (v) => v.c));

const eyeMesh = (s) => {
  const c = H("eye" + s), R = EYE_R;
  const m = { v: [], t: [] }, N = 20, M = 28;
  for (let i = 0; i <= N; i++) for (let k = 0; k <= M; k++) {
    const th = (i / N) * Math.PI * 0.62, a = (k / M) * Math.PI * 2, st = Math.sin(th);
    const bulge = 1 + 0.035 * Math.exp(-((th / 0.42) ** 2));
    m.v.push({ p: add(c, mul([st * Math.cos(a), st * Math.sin(a), Math.cos(th)], R * bulge)), w: rigid("eye" + s), uv: [0.5 + 0.5 * (th / (Math.PI * 0.62)) * Math.cos(a), 0.5 - 0.5 * (th / (Math.PI * 0.62)) * Math.sin(a)], c: [1, 1, 1] });
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k; m.t.push([a, a + M + 1, a + 1], [a + 1, a + M + 1, a + M + 2]); }
  return normals(m);
};
const eyes = merge(eyeMesh("L"), eyeMesh("R"));
const goldBits = normals(paint(merge(tie), GOLD));

// ---------------------------------------------------------------- fine occlusion
// Short-range only (creases of the face, ears, fingers): it stays true in any pose.
function occlude(m, blockers, dist, rays = 40) {
  const cell = 0.02, grid = new Map(), tris = [];
  for (const b of blockers) for (const t of b.t) {
    const P = t.map((i) => b.v[i].p), id = tris.push(P) - 1;
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(...P.map((p) => p[k])) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(...P.map((p) => p[k])) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x + "," + y + "," + z; (grid.get(k) ?? grid.set(k, []).get(k)).push(id); }
  }
  const dirs = Array.from({ length: rays }, (_, i) => { const y = 1 - (i + 0.5) / rays, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const hit = (o, d, P) => { const e1 = sub(P[1], P[0]), e2 = sub(P[2], P[0]), h = cross(d, e2), a = dot(e1, h); if (Math.abs(a) < 1e-14) return Infinity; const f = 1 / a, s = sub(o, P[0]), u = f * dot(s, h); if (u < 0 || u > 1) return Infinity; const q = cross(s, e1), v = f * dot(d, q); if (v < 0 || u + v > 1) return Infinity; const t = f * dot(e2, q); return t > 1e-5 ? t : Infinity; };
  for (const v of m.v) {
    const t = norm(Math.abs(v.n[1]) < 0.9 ? cross(v.n, [0, 1, 0]) : cross(v.n, [1, 0, 0])), b = cross(v.n, t), o = add(v.p, mul(v.n, 0.0006));
    let occ = 0, sum = 0;
    for (const q of dirs) {
      const d = add(add(mul(t, q[0]), mul(v.n, q[1])), mul(b, q[2])); let near = Infinity; const seen = new Set();
      for (let s = 0; s <= dist; s += cell * 0.5) { const p = add(o, mul(d, s)), ids = grid.get(p.map((x) => Math.floor(x / cell)).join()); if (ids) for (const i of ids) if (!seen.has(i)) { seen.add(i); near = Math.min(near, hit(o, d, tris[i])); } if (near < s) break; }
      sum += q[1]; if (near < dist) occ += q[1] * (1 - near / dist);
    }
    v.ao = 1 - occ / sum;
  }
  return m;
}
const headOnly = { v: skin.v, t: skin.t };
occlude(skin, [headOnly, hair, eyes], 0.035);
occlude(eyes, [headOnly, dark], 0.02);
for (const m of [cloth, hair, dark, goldBits, lips]) for (const v of m.v) v.ao ??= 1;
if (!LOW) skin = refine(skin);
normals(skin);

// ---------------------------------------------------------------- skin painting
const TEX = LOW ? 1024 : 2048;
const SKIN = hex("#e9b897"), SKIN_L = hex("#f4cfb3"), WARM = hex("#e08a6c"), DEEP = hex("#c98a6b");
const mouth = [0, MOUTH_Y, frontHit(0, MOUTH_Y)];
console.log("mouth", mouth.map((x) => +x.toFixed(4)));
const skinColour = (p, n, ao) => {
  // Three scales of tone: broad warmth, mottling, and a trace of fine grain.
  let c = mix3(SKIN, SKIN_L, clamp(0.55 * noise(p[0] * 14, p[1] * 14, p[2] * 14) + 0.3 * noise(p[0] * 60 + 9, p[1] * 60, p[2] * 60) + 0.1));
  const g = noise(p[0] * 420, p[1] * 420, p[2] * 420) - 0.5; c = c.map((q) => q * (1 + 0.022 * g));
  const ax = [Math.abs(p[0]), p[1], p[2]], near = (q, r) => Math.exp(-((len(sub(ax, q)) / r) ** 2));
  c = mix3(c, WARM, 0.5 * near([eyeL[0] + 0.012, eyeL[1] - 0.034, eyeL[2] + 0.014], 0.024)); // cheeks
  c = mix3(c, WARM, 0.42 * near([0, eyeL[1] - 0.034, mouth[2] + 0.014], 0.015)); // nose
  c = mix3(c, WARM, 0.5 * near(earV, 0.026)); c = mix3(c, WARM, 0.14 * near([0, mouth[1] - 0.032, mouth[2] - 0.004], 0.014));
  c = mix3(c, SKIN_L, 0.5 * near([0, eyeL[1] + 0.05, eyeL[2] + 0.02], 0.03)); // brow light
  c = mix3(c, DEEP, 0.2 * near([eyeL[0] + 0.004, eyeL[1] + 0.012, eyeL[2] + 0.022], 0.0135)); // lid
  c = mix3(c, hex("#7a4433"), 0.0 * Math.exp(-(((p[1] - eyeL[1] - 0.0145) / 0.0016) ** 2)) * near([eyeL[0], eyeL[1] + 0.014, eyeL[2] + 0.02], 0.02)); // lid crease
  for (let f = 1; f <= 5; f++) { for (const k of [2, 3]) c = mix3(c, WARM, 0.3 * near(H(`f${f}${k}L`), 0.009)); const T = H(`f${f}3L`), D = norm(sub(T, H(`f${f}2L`))); c = mix3(c, WARM, 0.36 * near(add(T, mul(D, 0.014)), 0.012)); }
  c = mix3(c, WARM, 0.3 * near(H("farmL"), 0.03)); c = mix3(c, WARM, 0.22 * near(add(H("toeL"), [0, 0, 0.02]), 0.04)); c = mix3(c, WARM, 0.2 * near(add(H("footL"), [0, -0.04, -0.03]), 0.035));
  // Under the lips themselves, a soft flush so their edge never looks cut out, fine vertical lines, a soft edge.
  const shade = mix3([0.7, 0.44, 0.36], [1, 1, 1], clamp(ao * 1.08)); // occlusion in skin is warm
  return c.map((q, i) => q * shade[i]);
};
const png = Buffer.alloc(TEX * TEX * 3), filled = new Uint8Array(TEX * TEX);
for (const [a, b, c] of skin.t) {
  const [A, B2, C2] = [skin.v[a], skin.v[b], skin.v[c]], P = [A, B2, C2].map((v) => [v.uv[0] * TEX, (1 - v.uv[1]) * TEX]);
  const d = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (!d) continue;
  for (let y = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1])) - 1)); y <= Math.min(TEX - 1, Math.ceil(Math.max(...P.map((p) => p[1])) + 1)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...P.map((p) => p[0])) - 1)); x <= Math.min(TEX - 1, Math.ceil(Math.max(...P.map((p) => p[0])) + 1)); x++) {
      const px = x + 0.5, py = y + 0.5;
      let u = ((px - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (py - P[0][1])) / d, v = ((P[1][0] - P[0][0]) * (py - P[0][1]) - (px - P[0][0]) * (P[1][1] - P[0][1])) / d;
      const inside = u >= -0.001 && v >= -0.001 && u + v <= 1.001; const id = y * TEX + x;
      if (!inside && (filled[id] || u < -0.6 || v < -0.6 || u + v > 1.6)) continue;
      const w = 1 - u - v, mixp = (k) => add(add(mul(A[k], w), mul(B2[k], u)), mul(C2[k], v));
      const col = skinColour(mixp("p"), mixp("n"), clamp(A.ao * w + B2.ao * u + C2.ao * v));
      if (inside) filled[id] = 1;
      for (let k = 0; k < 3; k++) png[id * 3 + k] = Math.round(clamp(col[k]) * 255);
    }
}
for (let i = 0; i < TEX * TEX; i++) if (!png[i * 3] && !png[i * 3 + 1]) { png[i * 3] = SKIN[0] * 255; png[i * 3 + 1] = SKIN[1] * 255; png[i * 3 + 2] = SKIN[2] * 255; }
const skinTex = await sharp(png, { raw: { width: TEX, height: TEX, channels: 3 } }).webp({ quality: 88 }).toBuffer();

const ES = 512, ebuf = Buffer.alloc(ES * ES * 3);
for (let y = 0; y < ES; y++) for (let x = 0; x < ES; x++) {
  const dx = (x + 0.5) / ES - 0.5, dy = (y + 0.5) / ES - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx);
  const IR = 0.36, PU = 0.16;
  let c = mix3(hex("#f3ece2"), hex("#d9b9a4"), smooth(0.45, 1, r));
  const fib = 0.5 + 0.5 * Math.sin(a * 34 + Math.sin(a * 9) * 2) * 0.5 + 0.25 * noise(a * 8, r * 12, 1);
  let iris = mix3(hex("#46250f"), hex("#9a602e"), smooth(PU, IR, r) * 0.55 + 0.35 * fib * smooth(IR, PU, r));
  iris = mix3(iris, hex("#a86b33"), 0.4 * smooth(0.08, 0.24, r) * smooth(-0.1, 0.25, dy)); // light pooling low in the iris
  iris = mix3(iris, hex("#1c0d07"), smooth(IR - 0.06, IR, r));
  c = mix3(iris, c, smooth(IR - 0.012, IR + 0.012, r));
  c = mix3(hex("#0b0605"), c, smooth(PU - 0.01, PU + 0.012, r));
  c = mix3(c, [1, 1, 1], 0.95 * smooth(0.042, 0.03, Math.hypot(dx - 0.05, dy + 0.06)) + 0.35 * smooth(0.026, 0.014, Math.hypot(dx + 0.05, dy - 0.055)));
  for (let k = 0; k < 3; k++) ebuf[(y * ES + x) * 3 + k] = Math.round(clamp(c[k]) * 255);
}
const eyeTex = await sharp(ebuf, { raw: { width: ES, height: ES, channels: 3 } }).webp({ quality: 90 }).toBuffer();

// ---------------------------------------------------------------- export
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene("yogini");
doc.getRoot().getAsset().copyright = "Base body: MakeHuman hm08 (CC0). Styling, outfit, hair and rig: Shilpa Yoga Space.";
const nodes = bones.map((b) => doc.createNode(b.name));
bones.forEach((b, i) => { const p = b.parent ? bones[B[b.parent]].head : [0, 0, 0]; nodes[i].setTranslation(sub(b.head, p)); if (b.parent) nodes[B[b.parent]].addChild(nodes[i]); });
const ibm = new Float32Array(NB * 16);
bones.forEach((b, i) => { ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.head[0], -b.head[1], -b.head[2], 1], i * 16); });
const skinNode = doc.createSkin("rig").setSkeleton(nodes[B.root]).setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(ibm).setBuffer(buf));
nodes.forEach((n) => skinNode.addJoint(n));
scene.addChild(nodes[B.root]);
const tex = (name, img) => doc.createTexture(name).setImage(new Uint8Array(img)).setMimeType("image/webp");
const mats = {
  skin: doc.createMaterial("skin").setRoughnessFactor(0.52).setMetallicFactor(0).setBaseColorTexture(tex("skin", skinTex)),
  cloth: doc.createMaterial("cloth").setRoughnessFactor(0.78).setMetallicFactor(0),
  hair: doc.createMaterial("hair").setRoughnessFactor(0.45).setMetallicFactor(0),
  eyes: doc.createMaterial("eyes").setRoughnessFactor(0.08).setMetallicFactor(0).setBaseColorTexture(tex("eye", eyeTex)),
  lips: doc.createMaterial("lips").setRoughnessFactor(0.34).setMetallicFactor(0),
  dark: doc.createMaterial("dark").setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true),
  gold: doc.createMaterial("gold").setRoughnessFactor(0.28).setMetallicFactor(1),
};
let tris = 0;
for (const v of skin.v) {
  const x = Math.abs(v.p[0]), near = (q, r) => Math.exp(-((len(sub([x, v.p[1], v.p[2]], q)) / r) ** 2)); let thin = 0.12;
  thin = Math.max(thin, near(add(earV, [0, 0, -0.004]), 0.034), 0.7 * near([0, eyeL[1] - 0.036, mouth[2] + 0.014], 0.014)); for (let f = 1; f <= 5; f++) thin = Math.max(thin, 0.85 * near(H(`f${f}3L`), 0.022), 0.6 * near(H(`f${f}2L`), 0.02)); v.thin = clamp(thin);
  v.c = [clamp(v.ao), v.thin, 1]; v.ao = 1;
}
const emit = (name, m, { colour = true, uv = true } = {}) => {
  const n = m.v.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uvs = new Float32Array(n * 2), col = new Float32Array(n * 3), J = new Uint8Array(n * 4), WT = new Float32Array(n * 4);
  m.v.forEach((v, i) => {
    pos.set(v.p, i * 3); nor.set(v.n, i * 3); uvs.set(name === "skin" ? [v.uv[0], 1 - v.uv[1]] : v.uv, i * 2);
    if (colour) col.set(mul(v.c, v.ao ?? 1), i * 3);
    const best = [...v.w].map((w, b) => [w, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = best.reduce((q, x) => q + x[0], 0) || 1;
    best.forEach(([w, b], k) => { J[i * 4 + k] = w > 0 ? b : 0; WT[i * 4 + k] = w / s; });
  });
  const A = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const prim = doc.createPrimitive().setMaterial(mats[name]).setIndices(A("SCALAR", new Uint32Array(m.t.flat())))
    .setAttribute("POSITION", A("VEC3", pos)).setAttribute("NORMAL", A("VEC3", nor)).setAttribute("JOINTS_0", A("VEC4", J)).setAttribute("WEIGHTS_0", A("VEC4", WT));
  if (uv) prim.setAttribute("TEXCOORD_0", A("VEC2", uvs));
  if (colour) prim.setAttribute("COLOR_0", A("VEC3", col));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skinNode));
  tris += m.t.length; console.log(name.padEnd(6), n, "verts", m.t.length, "tris");
};
emit("skin", skin); emit("cloth", cloth); emit("hair", hair); emit("eyes", eyes); emit("lips", lips, { uv: false }); emit("dark", dark, { uv: false }); emit("gold", goldBits, { uv: false });
await MeshoptEncoder.ready;
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
doc.createExtension(EXTTextureWebP).setRequired(true);
fs.mkdirSync(path.dirname(out), { recursive: true });
await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, EXTTextureWebP]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).write(out, doc);
for (const n of ["root","spine5","neck1","head","uarmL","farmL","handL","f31L","f33L","f21L","f51L","f11L","thighL","shinL","footL","toeL"]) console.log(n, H(n).map((x) => +x.toFixed(4)).join(" "));
console.log("total", tris, "tris ·", (fs.statSync(out).size / 1024).toFixed(0), "KB →", out, "· bones", NB);
