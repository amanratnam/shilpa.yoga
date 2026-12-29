/**
 * Turns the Poly Haven source files (CC0) into what the site ships:
 *   public/models/garden.glb          simplified plants, 512 px textures
 *   public/models/surfaces/*.webp     deck and plaster
 *   public/models/skies/*.webp        four skies as tiny light probes
 *
 *   node tools/scene/build-scene.mjs <polyhaven-dir>
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, mergeDocuments, prune, quantize, reorder, simplify, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const src = process.argv[2], out = "public/models";
for (const d of ["", "surfaces", "skies"]) fs.mkdirSync(path.join(out, d), { recursive: true });
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const size = (f) => (fs.statSync(f).size / 1024).toFixed(0) + " KB";

// ---- Surfaces: colour, normal, and roughness/occlusion packed together.
for (const [id, name, px] of [["wood_floor_deck", "deck", 1024], ["beige_wall_001", "wall", 768]]) {
  const t = (k) => path.join(src, id, "textures", `${id}_${k}_1k.jpg`);
  const orm = fs.existsSync(t("arm")) ? t("arm") : t("rough");
  for (const [k, f, q] of [["diff", t("diff"), 80], ["nor", t("nor_gl"), 84], ["orm", orm, 74]]) { const o = `${out}/surfaces/${name}-${k}.webp`; await sharp(f).resize(px, px).webp({ quality: q, smartSubsample: k === "nor" }).toFile(o); console.log(o, size(o)); }
}

// ---- Skies: Radiance .hdr → small square-root encoded image, sun clipped out
// (the scene has its own sun, and clipping keeps the soft light soft).
function readHdr(file) {
  const b = fs.readFileSync(file); let i = 0; const line = () => { const s = i; while (b[i] !== 10) i++; return b.toString("latin1", s, i++); };
  let l; do l = line(); while (l !== ""); const [, h, , w] = line().split(" ").map((x, k) => (k % 2 ? +x : x)); const px = new Float32Array(w * h * 3), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[i] !== 2 || b[i + 1] !== 2) throw new Error("unexpected HDR encoding"); i += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w; ) { let n = b[i++]; if (n > 128) { n -= 128; const v = b[i++]; while (n--) row[c * w + x++] = v; } else while (n--) row[c * w + x++] = b[i++]; }
    for (let x = 0; x < w; x++) { const e = row[3 * w + x], f = e ? 2 ** (e - 136) : 0; for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = row[c * w + x] * f; }
  }
  return { w, h, px };
}
for (const [id, name] of [["qwantani_dawn_puresky", "dawn"], ["kloofendal_48d_partly_cloudy_puresky", "day"], ["belfast_sunset_puresky", "dusk"], ["qwantani_night_puresky", "night"]]) {
  const { w, h, px } = readHdr(path.join(src, id, id + ".hdr")), W = 256, H = 128, sx = w / W, sy = h / H, o = new Float32Array(W * H * 3); let mean = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let j = Math.floor(y * sy); j < (y + 1) * sy; j++) for (let k = Math.floor(x * sx); k < (x + 1) * sx; k++) { s += px[(j * w + k) * 3 + c]; n++; } o[(y * W + x) * 3 + c] = s / n; }
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) mean += (o[(y * W + x) * 3] + o[(y * W + x) * 3 + 1] + o[(y * W + x) * 3 + 2]) / 3; mean /= (W * H) / 2;
  // Every sky is normalised to the same average, so exposure stays ours to set.
  const buf = Buffer.alloc(W * H * 3); for (let i = 0; i < o.length; i++) buf[i] = Math.round(255 * Math.sqrt(Math.min(1, o[i] / mean / 8)));
  const f = `${out}/skies/${name}.webp`; await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toFile(f); console.log(f, size(f), "mean", mean.toFixed(3));
}

// ---- Plants: pick one good specimen of each, simplify, share one file.
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = new Document(); doc.createBuffer(); const scene = doc.createScene("garden");
for (const [id, keep, ratio] of [["calathea_orbifolia_01", ["_a", "_c"], 0.75], ["anthurium_botany_01", ["_01_a", "_04_d"], 0.36], ["fern_02", ["_b", "_c"], 1], ["pachira_aquatica_01", ["bark_c", "leaves_c", "bark_d", "leaves_d"], 0.42]]) {
  const d = await io.read(path.join(src, id, id + ".gltf"));
  for (const n of d.getRoot().listNodes()) if (!keep.some((k) => n.getName().endsWith(k))) n.dispose(); else n.setTranslation([0, 0, 0]);
  for (const m of d.getRoot().listMaterials()) m.setAlphaMode("OPAQUE").setDoubleSided(true);
  await d.transform(prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }));
  for (const t of d.getRoot().listTextures()) { const nor = /nor/.test(t.getURI()), arm = /arm/.test(t.getURI()); t.setImage(new Uint8Array(await sharp(t.getImage()).resize(arm ? 256 : 512, arm ? 256 : 512).webp({ quality: nor ? 82 : arm ? 68 : 80 }).toBuffer())).setMimeType("image/webp").setURI(""); }
  const names = d.getRoot().listNodes().map((n) => n.getName() + ":" + n.getMesh().listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0)); console.log(names.join("  "));
  mergeDocuments(doc, d);
}
const buffers = doc.getRoot().listBuffers(); for (const a of doc.getRoot().listAccessors()) a.setBuffer(buffers[0]); buffers.slice(1).forEach((b) => b.dispose());
for (const s of doc.getRoot().listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
doc.getRoot().setDefaultScene(scene); doc.getRoot().getAsset().copyright = "Plants: Poly Haven (CC0), simplified.";
await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 12 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); doc.createExtension(EXTTextureWebP).setRequired(true);
await io.write(`${out}/garden.glb`, doc); console.log(`${out}/garden.glb`, size(`${out}/garden.glb`));
