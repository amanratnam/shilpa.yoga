import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, ExtrudeGeometry, Group,
  InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Points, RepeatWrapping,
  RingGeometry, ShaderChunk, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, Vector3, type IUniform, type Texture,
} from "three";

/**
 * The practice space: a teak deck on a lily pond, half-circled by plastered
 * arches with linen moving in them, wooded hills beyond.
 *
 * Wood, plaster and plants are photographed or scanned (Poly Haven, CC0; see
 * tools/scene). Water, sky, hills, cloth and air are computed, so they can move
 * and can follow the time of day.
 */

/** The arcade, shared by the geometry and the light-shaft shader. */
export const ARCH = { radius: 4.4, from: 2.49, step: 0.46, count: 7, half: 0.8, spring: 2.15, rise: 1.25, top: 4.05, depth: 0.36 };

export type Uniforms = Record<string, IUniform>;
/** Uniforms every piece of the world reads, so light and mist move as one. */
export const makeShared = () => ({
  uTime: { value: 0 },
  uZenith: { value: new Color() },
  uHorizon: { value: new Color() },
  uGlow: { value: new Color() },
  uRidge: { value: new Color() },
  uSunCol: { value: new Color() },
  uSunDir: { value: new Vector3(0, 1, 0) },
  uNight: { value: 0 },
  uMirror: { value: null as Texture | null },
  uMirrorMatrix: { value: new Matrix4() },
  uBreath: { value: 0 },
  uRipple: { value: 0 },
});
export type Shared = ReturnType<typeof makeShared>;

const NOISE = /* glsl */ `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }`;

/** Deterministic pseudo-random, so every visit builds the same place. */
export const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// ------------------------------------------------------------------ sky
function sky(u: Shared) {
  const m = new Mesh(new SphereGeometry(60, 48, 32), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: u as unknown as Uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec3 uZenith, uHorizon, uGlow, uSunDir, uSunCol; uniform float uNight, uTime; ${NOISE}
      float cover(vec2 p){ return smoothstep(0.44, 0.78, fbm(p + 0.35 * fbm(p * 1.7 + uTime * 0.004))); }
      void main(){
        vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 3.6));
        vec3 s = normalize(vec3(uSunDir.x, 0.15, uSunDir.z)); float a = max(dot(d, s), 0.0);
        c += uGlow * (0.30 * pow(a, 5.0) + 0.5 * pow(a, 42.0)) * (1.0 - 0.5 * h);
        // Clouds on a flat layer overhead, thinner and paler towards the horizon.
        vec2 q = d.xz / (h + 0.16) * 0.85 + vec2(uTime * 0.0035, uTime * 0.0012); float n = cover(q), lit = clamp(0.55 + 1.5 * (n - cover(q + normalize(uSunDir.xz) * 0.16)), 0.0, 1.0);
        vec3 shade = mix(uZenith * 0.85 + uHorizon * 0.12, uHorizon, 0.45), top = uHorizon * 1.05 + uSunCol * 0.2 + uGlow * 0.35 * pow(a, 3.0);
        c = mix(c, mix(shade, top, lit), n * smoothstep(0.015, 0.16, h) * 0.85 * (1.0 - 0.5 * uNight));
        c += uSunCol * (1.6 * smoothstep(0.99925, 0.9996, a)) * (1.0 - n * 0.7);
        vec2 g = vec2(atan(d.x, d.z) * 46.0, d.y * 60.0), id = floor(g), f = fract(g) - 0.5; float r = h21(id);
        c += vec3(1.0, 0.96, 0.86) * smoothstep(0.07, 0.0, length(f + (vec2(r, h21(id + 7.0)) - 0.5) * 0.6)) * step(0.82, r) * (0.6 + 0.4 * sin(uTime * (1.0 + r * 2.0) + r * 40.0)) * uNight * uNight * smoothstep(0.1, 0.35, h) * (1.0 - n);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/** Wooded hills in receding layers: tree-lines, slopes that catch the sun, mist in the valleys. */
function hills(u: Shared) {
  const g = new Group(), r = rng(41);
  const oct = Array.from({ length: 9 }, (_, i) => ({ f: 2 + Math.round(1.9 ** i), p: r() * 6.28, a: 0.62 ** i }));
  for (let i = 0; i < 5; i++) {
    const n = 1400, R = 17 + i * 8.5, base = [0.55, 1.5, 3.0, 5.0, 7.6][i], amp = [0.75, 1.3, 2.1, 3.1, 4.4][i], pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx: number[] = [];
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2; let y = 0; for (const o of oct) y += o.a * Math.sin(a * o.f + o.p + i * 2.7); y = base + amp * (0.5 * y / 1.6 + 0.12);
      // A ragged canopy on the nearer ridges.
      y += (0.16 - i * 0.03) * Math.abs(Math.sin(a * (260 + i * 40) + Math.sin(a * 37) * 4)) * (0.5 + 0.5 * Math.sin(a * 71 + i)) + 0.05 * r();
      pos.set([Math.sin(a) * R, -1.2, Math.cos(a) * R, Math.sin(a) * R, y, Math.cos(a) * R], k * 6); uv.set([k / n, 0, k / n, y], k * 4);
      if (k < n) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    }
    const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(idx);
    const m = new Mesh(geo, new ShaderMaterial({
      side: DoubleSide, fog: false, uniforms: { ...(u as unknown as Uniforms), uFar: { value: i / 4 } },
      vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vP; uniform vec3 uRidge, uHorizon, uGlow, uSunDir, uSunCol; uniform float uFar, uTime, uNight; ${NOISE}
        void main(){
          vec2 q = vec2(vUv.x * (150.0 + uFar * 60.0), vP.y * (2.6 - uFar)); float slope = fbm(q * vec2(0.22, 0.5) + uFar * 7.0), slope2 = fbm(q * vec2(0.22, 0.5) + vec2(0.35, 0.22) + uFar * 7.0);
          float trees = fbm(q * vec2(2.2, 2.6)) * 0.65 + vnoise(q * vec2(7.0, 8.0)) * 0.35;
          float lit = clamp(0.5 + (slope - slope2) * 5.5 + (trees - 0.5) * 0.7, 0.0, 1.0);
          vec3 c = uRidge * mix(0.45, 1.25, lit) + uSunCol * uRidge * lit * 0.5 * (1.0 - uNight * 0.7);
          float a = max(dot(normalize(vec3(vP.x, 0.0, vP.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
          c = mix(c, uHorizon, 0.14 + uFar * 0.66); c += uGlow * 0.12 * pow(a, 4.0);
          float mist = smoothstep(1.6 + uFar * 3.2, -0.3, vP.y - 0.9 * fbm(vec2(vUv.x * 30.0 + uTime * 0.012, vP.y * 0.5 + uFar * 8.0)));
          gl_FragColor = vec4(mix(c, uHorizon, mist * 0.82), 1.0);
        }`,
    }));
    m.renderOrder = -5 - i; m.frustumCulled = false; g.add(m);
  }
  return g;
}

// ------------------------------------------------------------------ surfaces
const loader = new TextureLoader();
const surface = (name: string, srgb = false) => { const t = loader.load(`/models/surfaces/${name}.webp`); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = SRGBColorSpace; return t; };
const worldVarying = (s: { vertexShader: string }) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <fog_vertex>", "#include <fog_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;"); };

function deck(u: Shared) {
  const g = new Group(), top = new CircleGeometry(3.3, 128), uv = top.attributes.uv, p = top.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.75 + 0.13, p.getY(i) / 1.75);
  const mat = new MeshStandardMaterial({ map: surface("deck-diff", true), normalMap: surface("deck-nor"), roughnessMap: surface("deck-orm"), roughness: 0.82, color: "#d8b896" });
  mat.normalScale.set(0.8, 0.8);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); worldVarying(s);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uRipple; float brass; ${NOISE}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        // Slow variation across the boards, so the photograph never visibly repeats.
        diffuseColor.rgb *= 0.78 + 0.5 * fbm(vW.xz * 0.9 + 4.0);
        // A brass ring let into the boards marks the practice circle.
        float rr = length(vW.xz), aa = fwidth(rr); brass = max(1.0 - smoothstep(0.009, 0.011 + aa, abs(rr - 1.62)), 1.0 - smoothstep(0.003, 0.0045 + aa, abs(rr - 1.70)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.42, 0.16), brass);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, brass);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.9, brass);")
      .replace("#include <opaque_fragment>", `
        vec3 eye = normalize(cameraPosition - vW); vec3 wn = inverseTransformDirection(normal, viewMatrix);
        vec4 mp = uMirrorMatrix * vec4(vW, 1.0); vec2 muv = mp.xy / mp.w + wn.xz * vec2(0.045, 0.06);
        // Rougher grain scatters the reflection; oiled boards keep it.
        float lod = 1.1 + 4.4 * roughnessFactor * roughnessFactor; vec3 refl = textureLod(uMirror, muv, lod).rgb * 0.6 + textureLod(uMirror, muv + wn.zx * 0.01, lod + 1.2).rgb * 0.4;
        float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(eye, wn), 0.0, 1.0), 5.0), polish = clamp(fres * (1.45 - roughnessFactor) * 1.15 + 0.035, 0.0, 0.7);
        outgoingLight = outgoingLight * (1.0 - polish * 0.7) + refl * polish;
        // The breath spreads across the floor as a ring of light.
        outgoingLight += vec3(0.95, 0.72, 0.36) * (smoothstep(0.05, 0.0, abs(rr - (0.55 + uRipple * 1.5))) * (1.0 - uRipple) * step(0.001, uRipple) * 0.6);
        #include <opaque_fragment>`);
  };
  const t = new Mesh(top, mat); t.rotation.x = -Math.PI / 2; t.receiveShadow = true;
  const side = new MeshStandardMaterial({ map: surface("deck-diff", true), normalMap: surface("deck-nor"), roughness: 0.8, color: "#a98763" }); side.map!.repeat.set(9, 0.09); side.normalMap!.repeat.set(9, 0.09);
  const edge = new Mesh(new CylinderGeometry(3.3, 3.26, 0.16, 128, 1, true), side); edge.position.y = -0.08; edge.receiveShadow = true;
  g.add(t, edge);
  return { group: g, top: t };
}

function water(u: Shared) {
  const m = new Mesh(new RingGeometry(3.1, 62, 128, 1), new ShaderMaterial({
    uniforms: u as unknown as Uniforms, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uTime, uNight; uniform vec3 uHorizon, uZenith, uRidge, uGlow, uSunDir, uSunCol; ${NOISE}
      float wave(vec2 q){ float t = uTime; float r = length(q);
        return 0.50 * vnoise(q * vec2(1.1, 1.6) + vec2(t * 0.16, -t * 0.1)) + 0.27 * vnoise(q * 3.1 - t * 0.22) + 0.14 * vnoise(q * 7.3 + vec2(-t, t) * 0.35) + 0.07 * vnoise(q * 17.0 + t * 0.5) + 0.05 * sin(r * 8.0 - t * 1.3) * smoothstep(5.5, 3.3, r); }
      void main(){
        vec3 V = cameraPosition - vW; float dist = length(V); vec3 e = V / dist; vec2 q = vW.xz; float d = 0.018 + dist * 0.0022, k = 0.62 / (1.0 + dist * 0.055);
        float h0 = wave(q); vec3 n = normalize(vec3(-(wave(q + vec2(d, 0.0)) - h0) / d * k * 0.16, 1.0, -(wave(q + vec2(0.0, d)) - h0) / d * k * 0.16));
        vec4 mp = uMirrorMatrix * vec4(vW.x, 0.0, vW.z, 1.0); vec2 uv = mp.xy / mp.w + n.xz * vec2(0.16, 0.3) * smoothstep(50.0, 2.0, dist);
        vec3 refl = textureLod(uMirror, uv, 0.4 + dist * 0.02).rgb;
        float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(e, n), 0.0, 1.0), 5.0);
        // Clear shallows at the deck, deep green further out.
        vec3 body = mix(vec3(0.10, 0.23, 0.18), vec3(0.018, 0.075, 0.062), smoothstep(3.2, 8.0, length(q))) * (0.35 + 0.9 * dot(uHorizon, vec3(0.333))) + uSunCol * vec3(0.01, 0.035, 0.022) * (1.0 - uNight);
        vec3 c = mix(body, refl, clamp(f * 1.12 + 0.07, 0.0, 1.0));
        vec3 hv = normalize(e + normalize(vec3(uSunDir.x, max(uSunDir.y * 0.6, 0.12), uSunDir.z))); c += uSunCol * (pow(max(dot(n, hv), 0.0), 620.0) * 2.6 + pow(max(dot(n, hv), 0.0), 90.0) * 0.07);
        gl_FragColor = vec4(mix(c, uHorizon, smoothstep(10.0, 46.0, dist) * 0.78), 1.0);
      }`,
  }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.13;
  return m;
}

/** Lily pads and lotus flowers, rocking on the water. */
function lilies(u: Shared) {
  const g = new Group(), r = rng(19), bob = (mat: MeshStandardMaterial, extra = "") => { mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 3.0 + instanceMatrix[3].z * 2.0; transformed.y += 0.006 * sin(uTime * 0.9 + ph) + position.x * 0.02 * sin(uTime * 0.7 + ph);\n#endif`); s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n" + extra); }; return mat; };
  const pad = new CircleGeometry(1, 56, 0.16, Math.PI * 2 - 0.32); pad.rotateX(-Math.PI / 2); { const p = pad.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, 0.05 * q ** 6 + 0.012 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7) * q); } pad.computeVertexNormals(); }
  const pm = bob(new MeshStandardMaterial({ color: "#ffffff", roughness: 0.38, side: DoubleSide }), `vec2 pc = (vMapUvL - 0.5) * 2.0; float pr = length(pc), pa = atan(pc.y, pc.x); float vein = smoothstep(0.90, 1.0, abs(cos(pa * 9.0))) * (1.0 - pr * 0.5); diffuseColor.rgb *= 0.82 + 0.35 * vein + 0.25 * pr; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.16, 0.08), smoothstep(0.93, 1.0, pr) * 0.6);`);
  const was = pm.onBeforeCompile; pm.onBeforeCompile = (s, q) => { was.call(pm, s, q); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vMapUvL;").replace("#include <begin_vertex>", "vMapUvL = uv;\n#include <begin_vertex>"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vMapUvL;"); };
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 90 && spots.length < 34; i++) { const cl = [3.55, 4.05, 2.6, 4.75, 0.9, 5.6][i % 6], a = cl + (r() - 0.5) * 0.62, R = 3.75 + r() * 3.4, x = Math.sin(a) * R, z = Math.cos(a) * R, s = 0.13 + r() * 0.2; if (spots.every(([X, Z, S]) => Math.hypot(X - x, Z - z) > (S + s) * 0.92)) spots.push([x, z, s]); }
  const pads = new InstancedMesh(pad, pm, spots.length), o = new Object3D(), c = new Color(); pads.receiveShadow = true;
  spots.forEach(([x, z, s], i) => { o.position.set(x, -0.122, z); o.rotation.set(0, r() * 6.28, 0); o.scale.set(s, s * 0.6, s); o.updateMatrix(); pads.setMatrixAt(i, o.matrix); pads.setColorAt(i, c.set("#3f8a56").lerp(new Color("#8fae4e"), r() * 0.55)); });
  // Lotus: three whorls of cupped petals around a gold heart.
  const petal = new PlaneGeometry(0.1, 0.24, 6, 12); { const p = petal.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.24 + 0.5, x = p.getX(i), w = Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)) ** 0.7; p.setXYZ(i, x * w, v * 0.24, x * x * 9 * w + 0.05 * v * v); } petal.computeVertexNormals(); }
  const blooms = [[3.5, 4.35], [4.12, 4.0], [4.7, 4.55], [2.75, 4.2], [0.98, 4.3]], n = blooms.length * 21, pt = new InstancedMesh(petal, bob(new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.55, side: DoubleSide, sheen: 0.4, sheenColor: new Color("#ffe2d2") })), n); let k = 0; pt.castShadow = true;
  for (const [a, R] of blooms) { const bx = Math.sin(a) * R, bz = Math.cos(a) * R; for (let w = 0; w < 3; w++) for (let i = 0; i < 7; i++) { o.position.set(bx, -0.1 + w * 0.012, bz); o.rotation.set(1.12 - w * 0.4 + r() * 0.08, ((i + w * 0.5) / 7) * 6.283, 0, "YXZ"); const s = 0.95 - w * 0.14; o.scale.set(s, s, s); o.updateMatrix(); pt.setMatrixAt(k, o.matrix); pt.setColorAt(k++, c.set("#fff6ee").lerp(new Color("#f3b6a4"), 0.18 + w * 0.2 + r() * 0.12)); }
    const h = new Mesh(new SphereGeometry(0.028, 20, 14), new MeshStandardMaterial({ color: "#d9a93f", roughness: 0.7 })); h.scale.y = 0.8; h.position.set(bx, -0.06, bz); g.add(h); }
  g.add(pads, pt);
  return g;
}

// ------------------------------------------------------------------ arcade
function arcade() {
  const { radius, from, step, count, half, spring, top, depth } = ARCH, W = step * radius, s = new Shape();
  s.moveTo(-W / 2, 0); s.lineTo(-W / 2, top); s.lineTo(W / 2, top); s.lineTo(W / 2, 0); s.lineTo(half, 0);
  for (let y = 0.3; y < spring; y += 0.3) s.lineTo(half, y);
  // An ogee head: round shoulders drawing up to a soft point.
  const N = 44; for (let i = 0; i <= N * 2; i++) { const x = half * Math.cos((i / (N * 2)) * Math.PI); s.lineTo(x, spring + archHead(x)); }
  for (let y = spring - 0.05; y > 0; y -= 0.3) s.lineTo(-half, y); s.lineTo(-half, 0);
  const geo = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 12 }), p = geo.attributes.position, uv = new Float32Array(p.count * 2), g = new Group();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = x / radius, r = radius + z; uv.set([(x + z * 0.9) / 1.6, y / 1.6], i * 2); p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r); }
  geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const mat = new MeshStandardMaterial({ color: "#efe7d8", normalMap: surface("wall-nor"), roughnessMap: surface("wall-orm"), roughness: 1 }); mat.normalScale.set(0.9, 0.9);
  mat.onBeforeCompile = (q) => {
    worldVarying(q);
    q.fragmentShader = q.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; ${NOISE}`).replace("#include <map_fragment>", `#include <map_fragment>
      vec2 w2 = vec2(atan(vW.x, vW.z) * 4.4, vW.y); float n = fbm(w2 * 1.4), m = fbm(w2 * vec2(5.0, 1.2) + 9.0);
      diffuseColor.rgb *= 0.86 + 0.26 * n; // limewash, brushed on unevenly
      float damp = smoothstep(0.95, 0.0, vW.y + 0.7 * (m - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.62, 0.48), damp * 0.75);`);
  };
  for (let i = 0; i < count; i++) {
    const h = new Group(); h.rotation.y = from + (i + 0.5) * step;
    const m = new Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
    const cap = new Mesh(new BoxGeometry(W + 0.03, 0.1, depth + 0.2), mat); cap.position.set(0, top + 0.05, radius + depth / 2); cap.castShadow = cap.receiveShadow = true;
    h.add(m, cap); g.add(h);
  }
  return g;
}
export const archHead = (x: number) => {
  const k = Math.min(1, Math.abs(x) / ARCH.half);
  return ARCH.rise * (0.8 * Math.sqrt(1 - k * k) + 0.2 * (1 - k) ** 1.6);
};
/** The same opening, for the light-shaft shader. */
export const ARCH_GLSL = /* glsl */ `
  float shaft(vec3 p, vec3 s){
    float b = dot(p.xz, s.xz), a = dot(s.xz, s.xz), c = dot(p.xz, p.xz) - ${(ARCH.radius ** 2).toFixed(4)};
    float t = (-b + sqrt(max(b*b - a*c, 0.0))) / a; vec3 q = p + s * t;
    float az = atan(q.x, q.z); if (az < 0.0) az += 6.2831853;
    float k = (az - ${ARCH.from.toFixed(4)}) / ${ARCH.step.toFixed(4)};
    if (k < 0.0 || k > ${ARCH.count.toFixed(1)}) return 0.0;
    float x = abs(fract(k) - 0.5) * ${(ARCH.step * ARCH.radius).toFixed(4)};
    float e = clamp(x / ${ARCH.half.toFixed(3)}, 0.0, 1.0);
    float head = ${ARCH.spring.toFixed(3)} + ${ARCH.rise.toFixed(3)} * (0.8 * sqrt(1.0 - e*e) + 0.2 * pow(1.0 - e, 1.6));
    float in1 = smoothstep(${(ARCH.half + 0.03).toFixed(3)}, ${(ARCH.half - 0.07).toFixed(3)}, x) * smoothstep(head + 0.03, head - 0.07, q.y);
    return max(in1, smoothstep(${ARCH.top.toFixed(2)}, ${(ARCH.top + 0.15).toFixed(2)}, q.y) * 0.5);
  }`;

/** Sheer linen, tied back at the pillars and stirring in the breeze. */
function drapes(u: Shared) {
  const g = new Group(), geo = new PlaneGeometry(1, 1, 26, 60), mat = new MeshPhysicalMaterial({ color: "#fbf6ea", roughness: 0.85, side: DoubleSide, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new Color("#fff3dc") });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uTime; varying float vFold;
      vec3 hang(vec2 q){ float v = 0.5 - q.y, tie = exp(-pow((v - 0.62) / 0.15, 2.0)), w = mix(0.62, 0.13, tie) * (1.0 - 0.25 * smoothstep(0.62, 0.3, v)) + 0.16 * smoothstep(0.7, 1.0, v);
        float ph = modelMatrix[3].x * 2.0 + modelMatrix[3].z, sway = sin(uTime * 0.8 + ph + v * 2.4) * 0.5 + sin(uTime * 1.7 + ph * 1.7 + v * 5.0) * 0.22, f = q.x * 40.0 + v * 1.4 + ph;
        return vec3(q.x * w + sway * 0.05 * v * v * (1.0 - tie * 0.8) - 0.12 * tie, -v * 3.7, (sin(f) * 0.035 + sin(f * 0.43 + 1.0) * 0.022) * (1.0 - tie * 0.55) + sway * 0.13 * v * v * (1.0 - tie * 0.8)); }`)
      .replace("#include <beginnormal_vertex>", `vec2 q0 = position.xy; vec3 h0 = hang(q0), hx = hang(q0 + vec2(0.004, 0.0)) - h0, hy = hang(q0 + vec2(0.0, 0.004)) - h0; vec3 objectNormal = normalize(cross(hx, hy)); vFold = h0.z;`)
      .replace("#include <begin_vertex>", "vec3 transformed = h0;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFold; uniform vec3 uSunCol, uSunDir;")
      .replace("#include <opaque_fragment>", "vec3 sl = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); outgoingLight += diffuseColor.rgb * uSunCol * (0.10 + 0.34 * max(dot(-normal, sl), 0.0)); outgoingLight *= 0.92 + 1.7 * vFold;\n#include <opaque_fragment>");
  };
  for (const [a, side] of [[3.41, 1], [3.87, 1], [4.33, -1], [4.79, -1]] as const) { const m = new Mesh(geo, mat); m.position.set(Math.sin(a) * 4.32, 3.72, Math.cos(a) * 4.32); m.rotation.y = a + Math.PI + side * 0.1; m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}

// ------------------------------------------------------------------ plants
/** Leaves let light through and never hang quite still. */
export function leafy(mat: MeshStandardMaterial, u: Shared, sway = 0.02) {
  mat.side = DoubleSide; mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        #ifdef USE_INSTANCING
        wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #endif
        float k = ${sway.toFixed(3)} * clamp(position.y * 1.6, 0.0, 1.6); transformed.x += k * (sin(uTime * 1.1 + wp.x * 2.0 + wp.z) + 0.4 * sin(uTime * 2.7 + wp.y * 6.0)); transformed.z += k * 0.7 * sin(uTime * 0.9 + wp.z * 2.3 + 1.0); }`);
    s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_begin>", ShaderChunk.lights_fragment_begin.replaceAll("RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
      "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); reflectedLight.directDiffuse += max(dot(-geometryNormal, directLight.direction) * 0.8 + 0.2, 0.0) * directLight.color * material.diffuseColor * vec3(0.95, 1.15, 0.45) * RECIPROCAL_PI * 0.85;"));
  };
  return mat;
}
/** Dresses the space with the scanned plants once they have loaded. */
export function planting(garden: Object3D, u: Shared, rich: boolean) {
  const g = new Group(), find = (n: string) => { const o = garden.getObjectByName(n) as Mesh | undefined; if (!o) throw new Error("missing plant " + n); return o; }, done = new Set<unknown>();
  garden.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m && !done.has(m)) { done.add(m); m.envMapIntensity = 1; m.metalness = 0; if (!/bark/.test(m.name)) leafy(m, u, /pachira/.test(m.name) ? 0.012 : 0.02); } });
  const put = (names: string[], x: number, y: number, z: number, s: number, ry: number, rx = 0) => { const h = new Group(); for (const n of names) { const a = find(n), m = new Mesh(a.geometry, a.material); m.position.copy(a.position); m.quaternion.copy(a.quaternion); m.scale.copy(a.scale); m.castShadow = m.receiveShadow = true; h.add(m); } h.position.set(x, y, z); h.rotation.set(rx, ry, 0, "YXZ"); h.scale.setScalar(s); g.add(h); return h; };
  const pot = (x: number, z: number, s: number, tone: string) => { const m = lathe([[0.001, 0], [0.125, 0], [0.14, 0.012], [0.178, 0.17], [0.186, 0.27], [0.18, 0.3], [0.188, 0.31], [0.188, 0.325], [0.168, 0.325], [0.164, 0.29], [0.001, 0.285]], new MeshPhysicalMaterial({ color: tone, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 72); m.position.set(x, 0, z); m.scale.setScalar(s); const e = new Mesh(new CircleGeometry(0.165, 32), new MeshStandardMaterial({ color: "#2b1d13", roughness: 1 })); e.rotation.x = -Math.PI / 2; e.position.y = 0.288; m.add(e); g.add(m); };
  const tree = ["pachira_aquatica_01_bark_d", "pachira_aquatica_01_leaves_d"], tree2 = ["pachira_aquatica_01_bark_c", "pachira_aquatica_01_leaves_c"], cal = ["calathea_orbifolia_01_a"], cal2 = ["calathea_orbifolia_01_c"], ant = ["anthurium_botany_01_a"], ant2 = ["anthurium_botany_04_d"], f1 = ["fern_02_b"], f2 = ["fern_02_c"];
  pot(-2.35, -0.62, 1.35, "#f1ebdf"); put(tree, -2.35, 0.38, -0.62, 1, 0.6);
  pot(-2.02, -1.5, 1.05, "#b9794f"); put(cal, -2.02, 0.3, -1.5, 1, 2.1);
  pot(0.8, -2.5, 1.2, "#f1ebdf"); put(ant, 0.8, 0.34, -2.5, 1, 0.3);
  pot(-2.62, 0.55, 0.85, "#2f5d49"); put(ant2, -2.62, 0.24, 0.55, 1, 1.2);
  pot(-0.62, -2.72, 0.9, "#b9794f"); put(cal2, -0.62, 0.25, -2.72, 1, 4);
  if (rich) { put(f1, -2.9, -0.02, -1.15, 1, 1); put(f2, 0.2, -0.02, -3.05, 1, 3); }
  // Beyond the arches, a planted bank on either side.
  for (const [a, R, s, n] of [[3.62, 6.4, 1.9, tree], [4.08, 7.4, 2.3, tree2], [4.62, 6.6, 1.9, tree2], [3.12, 7.6, 2.4, tree]] as const) put([...n], Math.sin(a) * R, -0.1, Math.cos(a) * R, s, a * 5);
  if (rich) for (const [a, R, s, n] of [[3.5, 5.9, 1.6, cal], [3.78, 6.1, 1.5, ant], [4.5, 6.0, 1.6, ant2], [4.75, 6.2, 1.5, cal]] as const) put([...n], Math.sin(a) * R, -0.06, Math.cos(a) * R, s, a * 3);
  // Ferns spilling over the parapet.
  for (let i = 0; i < (rich ? 9 : 5); i++) { const a = 3.0 + i * (rich ? 0.26 : 0.46), h = put(i % 2 ? f1 : f2, Math.sin(a) * 4.42, ARCH.top + 0.06, Math.cos(a) * 4.42, 1.35, a + Math.PI, 0.5); h.traverse((o) => (o.castShadow = false)); }
  return g;
}
/** Low green banks with grass, for the planting to stand on. */
function banks(u: Shared, blades: number) {
  const g = new Group(), r = rng(7), earth = new MeshStandardMaterial({ color: "#3c5a34", roughness: 1 }), at: [number, number, number][] = [[3.66, 6.7, 1.25], [4.12, 7.4, 1.35], [4.66, 6.8, 1.3], [3.14, 7.7, 1.4]];
  for (const [a, R, s] of at) { const m = new Mesh(new SphereGeometry(1, 40, 16, 0, 6.2832, 0, 1.4), earth); m.scale.set(s, 0.2, s); m.position.set(Math.sin(a) * R, -0.2, Math.cos(a) * R); m.receiveShadow = true; g.add(m); }
  const blade = new PlaneGeometry(0.014, 0.3, 1, 5); { const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.3 + 0.5; p.setXYZ(i, p.getX(i) * (1 - v * 0.9), v * 0.3, 0.09 * v * v); } blade.computeVertexNormals(); }
  const m = new InstancedMesh(blade, leafy(new MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }), u, 0.09), blades), o = new Object3D(), c = new Color(); m.receiveShadow = true;
  for (let i = 0; i < blades; i++) { const [a, R, s] = at[i % at.length], q = Math.sqrt(r()) * s * 0.98, t = r() * 6.283; o.position.set(Math.sin(a) * R + Math.cos(t) * q, -0.2 + 0.2 * Math.sqrt(Math.max(0, 1 - (q / s) ** 2)) - 0.01, Math.cos(a) * R + Math.sin(t) * q); o.rotation.set((r() - 0.5) * 0.5, r() * 6.283, 0, "YXZ"); const k = 0.6 + r() * 1.1; o.scale.set(1 + r(), k, k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set("#4f8a3f").lerp(new Color("#b8bd62"), r() ** 2 * 0.8)); }
  g.add(m); return g;
}

// ------------------------------------------------------------------ props
/** Natural rubber with a fine woven grip. */
function matCloth() {
  const m = new MeshStandardMaterial({ color: "#5f9c86", roughness: 0.88, side: DoubleSide });
  m.onBeforeCompile = (s) => { worldVarying(s); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; ${NOISE}`).replace("#include <map_fragment>", "#include <map_fragment>\n{ vec2 q = vW.xz * 150.0, f = abs(fract(q) - 0.5); float aa = clamp(1.0 - fwidth(q.x) * 1.2, 0.0, 1.0); diffuseColor.rgb *= (0.92 + 0.12 * vnoise(vW.xz * 5.0)) * (1.0 - 0.22 * aa * step(0.33, max(f.x, f.y))); float b = abs(vW.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.80, 0.66), smoothstep(0.003, 0.001, abs(b - 0.305)) * step(-0.2, vW.y)); }"); };
  return m;
}
const MAT_L = 1.86, MAT_W = 0.68, MAT_T = 0.006, MAT_N = 110;
/** A mat that rolls out: `set(1)` is flat, `set(0)` is a tight roll. */
function yogaMat() {
  const geo = new BoxGeometry(MAT_W, MAT_T, MAT_L, 1, 1, MAT_N), base = (geo.attributes.position.array as Float32Array).slice();
  const m = new Mesh(geo, matCloth());
  m.castShadow = m.receiveShadow = true;
  let last = -1;
  const set = (u: number) => {
    if (Math.abs(u - last) < 1e-4) return; last = u;
    const p = geo.attributes.position, flat = MAT_L * u, left = MAT_L - flat;
    // An Archimedean roll whose length is whatever has not been laid down yet.
    const g = 0.0082, r0 = 0.018, turns = (-r0 + Math.sqrt(r0 * r0 + (g * left) / Math.PI)) / g, R = r0 + g * turns;
    for (let i = 0; i < p.count; i++) {
      const s = base[i * 3 + 2] + MAT_L / 2, y = base[i * 3 + 1] + MAT_T / 2;
      if (s <= flat || left < 0.01) { p.setXYZ(i, base[i * 3], y, s - MAT_L / 2); continue; }
      // Walk back along the spiral from where it touches the floor.
      const d = s - flat, rr = Math.sqrt(Math.max(r0 * r0, R * R - (g * d) / Math.PI)), a = (R - rr) / g * Math.PI * 2, r = rr - y;
      p.setXYZ(i, base[i * 3], R - Math.cos(a) * r, flat - MAT_L / 2 + Math.sin(a) * r);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  set(1);
  return { mesh: m, set };
}
function lathe(points: [number, number][], mat: MeshStandardMaterial, seg = 64) {
  const m = new Mesh(new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), seg), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function laptop() {
  const g = new Group(), shell = new MeshStandardMaterial({ color: "#cfc8b8", roughness: 0.35, metalness: 0.7 });
  const base = new Mesh(new BoxGeometry(0.34, 0.014, 0.235), shell); base.position.y = 0.007;
  const lid = new Group(), back = new Mesh(new BoxGeometry(0.34, 0.225, 0.008), shell); back.position.y = 0.1125;
  const glow = new Mesh(new PlaneGeometry(0.318, 0.2), new MeshBasicMaterial({ color: new Color("#f2dfae").multiplyScalar(1.25) })); glow.position.set(0, 0.114, 0.0046);
  // Small faces of the class on screen.
  const dot = new MeshBasicMaterial({ color: "#2b5a43" });
  for (let i = 0; i < 6; i++) { const f = new Mesh(new PlaneGeometry(0.094, 0.084), new MeshBasicMaterial({ color: i === 1 ? "#c9a961" : "#dccba0" })); f.position.set(-0.102 + (i % 3) * 0.102, 0.16 - Math.floor(i / 3) * 0.092, 0.0052); const h = new Mesh(new CircleGeometry(0.014, 20), dot); h.position.set(f.position.x, f.position.y + 0.012, 0.0056); const b = new Mesh(new CircleGeometry(0.026, 20, 0, Math.PI), dot); b.position.set(f.position.x, f.position.y - 0.034, 0.0056); lid.add(f, h, b); }
  lid.add(back, glow); lid.position.set(0, 0.012, -0.115); lid.rotation.x = -0.32; g.add(base, lid);
  g.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
  return g;
}

// ------------------------------------------------------------------ air
/** Petals adrift, and butterflies about the flowers. */
function drift(u: Shared, n: number) {
  const r = rng(77), geo = new PlaneGeometry(0.044, 0.03, 6, 4), p = geo.attributes.position, g = new Group();
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) / 0.044; p.setY(i, p.getY(i) * Math.cos(k * 2.7)); p.setZ(i, -k * k * 0.024 + p.getY(i) ** 2 * 14); } geo.computeVertexNormals();
  const m = new InstancedMesh(geo, new ShaderMaterial({
    side: DoubleSide, uniforms: u as unknown as Uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; varying float vS; varying vec3 vN;
      mat3 rot(vec3 a){ vec3 s = sin(a), c = cos(a); return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
      void main(){ float t = uTime * (0.04 + 0.03 * aSeed.w) + aSeed.x * 7.0, f = fract(t); vS = aSeed.z;
        vec3 c = vec3((aSeed.x - 0.5) * 7.0 + sin(t * 9.0 + aSeed.y * 6.0) * 0.5 + f * 1.4, 3.6 - f * 3.8, (aSeed.y - 0.5) * 6.0 + cos(t * 7.0) * 0.5);
        mat3 R = rot(vec3(t * 13.0 + aSeed.y * 6.0, t * 9.0, sin(t * 11.0))); vN = R * normal; vec3 q = R * (position * (0.7 + 0.8 * aSeed.w)) * smoothstep(0.0, 0.08, f) * smoothstep(1.0, 0.94, f);
        gl_Position = projectionMatrix * viewMatrix * vec4(c + q, 1.0); }`,
    fragmentShader: `varying float vS; varying vec3 vN; uniform vec3 uHorizon, uSunCol, uSunDir; void main(){ vec3 c = mix(vec3(0.95, 0.72, 0.62), vec3(0.98, 0.90, 0.80), step(0.55, vS)); float l = abs(dot(normalize(vN), uSunDir)); gl_FragColor = vec4(c * (uHorizon * 0.42 + uSunCol * 0.26 * l), 1.0); }`,
  }), n);
  const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = r(); geo.setAttribute("aSeed", new InstancedBufferAttribute(s, 4)); m.frustumCulled = false; g.add(m);
  const wing = new CircleGeometry(0.03, 20); wing.scale(0.8, 1, 1); wing.translate(0.026, 0.006, 0); const low = new CircleGeometry(0.02, 16); low.translate(0.019, -0.022, 0.0005);
  const bm = (geom: BufferGeometry, side: number) => { const k = 5, im = new InstancedMesh(geom, new ShaderMaterial({ side: DoubleSide, uniforms: { ...(u as unknown as Uniforms), uSide: { value: side } },
    vertexShader: /* glsl */ `attribute float aId; uniform float uTime, uSide; varying vec2 vP; void main(){ float t = uTime * 0.32 + aId * 2.4, fl = (0.55 + 0.75 * sin(uTime * (10.0 + aId) + aId * 3.0)) * uSide; vP = position.xy;
      vec3 q = vec3(position.x * uSide * cos(fl), position.y, position.x * sin(abs(fl)) ); float h = t * 1.3 + aId; q = vec3(q.x, q.z * 0.8 + q.y * 0.3, -q.y); q.xz = mat2(cos(h), sin(h), -sin(h), cos(h)) * q.xz;
      vec3 c = vec3(-1.9 + 1.1 * sin(t + aId) + aId * 0.35, 1.05 + 0.4 * sin(t * 2.1 + aId * 2.0), -1.3 + 1.2 * cos(t * 0.8 + aId * 1.7)); gl_Position = projectionMatrix * viewMatrix * vec4(c + q, 1.0); }`,
    fragmentShader: `varying vec2 vP; uniform vec3 uHorizon, uSunCol; uniform float uNight; void main(){ if (uNight > 0.6) discard; float e = smoothstep(0.034, 0.05, length(vP)); vec3 c = mix(vec3(1.0, 0.78, 0.34), vec3(0.16, 0.09, 0.05), e); gl_FragColor = vec4(c * (uHorizon * 0.55 + uSunCol * 0.2), 1.0); }` }), k); const id = new Float32Array(k); for (let i = 0; i < k; i++) id[i] = i; geom.setAttribute("aId", new InstancedBufferAttribute(id, 1)); im.frustumCulled = false; return im; };
  g.add(bm(wing, 1), bm(wing.clone(), -1), bm(low, 1), bm(low.clone(), -1));
  // Dust, only where the sun finds it.
  const d = 130, dp = new Float32Array(d * 3); for (let i = 0; i < d; i++) dp.set([(r() - 0.62) * 6, r() * 2.8, (r() - 0.5) * 5], i * 3);
  const dg = new BufferGeometry(); dg.setAttribute("position", new BufferAttribute(dp, 3));
  const dust = new Points(dg, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: u as unknown as Uniforms,
    vertexShader: `uniform float uTime; varying float vA; uniform vec3 uSunDir; ${ARCH_GLSL} void main(){ vec3 p = position + vec3(sin(uTime * 0.13 + position.y * 5.0), sin(uTime * 0.1 + position.x * 4.0) * 0.6, cos(uTime * 0.11 + position.z * 3.0)) * 0.22; vA = shaft(p, uSunDir) * (0.5 + 0.5 * sin(uTime * 0.7 + position.x * 20.0)); vec4 v = viewMatrix * vec4(p, 1.0); gl_PointSize = 16.0 / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying float vA; uniform vec3 uSunCol; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uSunCol * 0.5, smoothstep(0.5, 0.0, r) * vA * 0.55); }` }));
  dust.frustumCulled = false; g.add(dust);
  return g;
}

/** Fine tiling normal maps for cloth weave and combed hair, drawn in code. */
export function weave(kind: "cloth" | "hair") {
  const n = 128, h = new Float32Array(n * n), r = rng(5);
  const strand = Array.from({ length: n }, () => r());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    h[y * n + x] = kind === "cloth" ? 0.5 + 0.5 * Math.sin((x / n) * Math.PI * 2 * 32) * Math.sin((y / n) * Math.PI * 2 * 32 + (Math.floor((x / n) * 32) % 2) * Math.PI) : strand[(x + Math.round(2 * Math.sin((y / n) * Math.PI * 2))+ n) % n] * 0.6 + strand[(x * 3 + 11) % n] * 0.4;
  const d = new Uint8Array(n * n * 4), at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)], k = kind === "cloth" ? 0.7 : 1.1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = new Vector3((at(x - 1, y) - at(x + 1, y)) * k, (at(x, y - 1) - at(x, y + 1)) * k, 1).normalize();
    d.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 255], (y * n + x) * 4);
  }
  const t = new DataTexture(d, n, n); t.wrapS = t.wrapT = RepeatWrapping; t.generateMipmaps = true; t.minFilter = 1008; t.magFilter = 1006; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** The linen board beside the mat that the contact form is written on. */
export const BOARD = { at: [-1.5, 1.17, 1.02] as const, turn: 0.72, w: 1.52, h: 1.74 };
function board() {
  const g = new Group(), wood = new MeshPhysicalMaterial({ map: surface("deck-diff", true), normalMap: surface("deck-nor"), color: "#c79f78", roughness: 0.55, clearcoat: 0.2 }), { w, h } = BOARD, y = BOARD.at[1];
  wood.map!.repeat.set(0.12, 1); wood.normalMap!.repeat.set(0.12, 1);
  const bar = (len: number, r: number, x: number, Y: number, flat = false) => { const m = new Mesh(new CylinderGeometry(r, r, len, 28), wood); m.position.set(x, Y, 0); if (flat) m.rotation.z = Math.PI / 2; m.castShadow = m.receiveShadow = true; g.add(m); };
  for (const s of [-1, 1]) { bar(y + h / 2 + 0.14, 0.021, s * (w / 2 + 0.05), (y + h / 2 + 0.14) / 2 - y); const f = new Mesh(new BoxGeometry(0.07, 0.035, 0.46), wood); f.position.set(s * (w / 2 + 0.05), 0.0175 - y, 0); f.castShadow = true; g.add(f); }
  bar(w + 0.26, 0.018, 0, h / 2 + 0.07, true); bar(w + 0.1, 0.012, 0, -h / 2 - 0.02, true);
  const cloth = new PlaneGeometry(w, h, 40, 40), p = cloth.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.004 - 0.005 * Math.sin(p.getX(i) * 9) * Math.sin(p.getY(i) * 3 + 1)); cloth.computeVertexNormals();
  const linen = weave("cloth"); linen.repeat.set(26, 30); const lm = new MeshPhysicalMaterial({ color: "#f7f1e4", roughness: 0.9, normalMap: linen, side: DoubleSide, sheen: 0.3, emissive: "#f6ead2", emissiveIntensity: 0.3 }); lm.normalScale.set(0.3, 0.3);
  const c = new Mesh(cloth, lm); c.castShadow = c.receiveShadow = true; g.add(c);
  for (let i = 0; i < 5; i++) { const t = new Mesh(new CylinderGeometry(0.006, 0.006, 0.075, 10), new MeshStandardMaterial({ color: "#c79a45", roughness: 0.4, metalness: 0.8 })); t.position.set((i / 4 - 0.5) * (w - 0.12), h / 2 + 0.03, 0); g.add(t); }
  g.position.set(...BOARD.at); g.rotation.y = BOARD.turn; return g;
}
export type PropName = "block" | "bowl" | "laptop" | "lamps" | "bolster" | "scroll";

export function buildWorld(u: Shared, leaves: number, blades: number) {
  const group = new Group(), d = deck(u), w = water(u), mat = yogaMat();
  const brass = new MeshStandardMaterial({ color: "#c79a45", roughness: 0.22, metalness: 1 });
  const props: Record<PropName, Group> = { block: new Group(), bowl: new Group(), laptop: laptop(), lamps: new Group(), bolster: new Group(), scroll: board() };
  // A cork block, exactly under her lower hand in triangle.
  const cork = new MeshStandardMaterial({ color: "#b88a58", roughness: 0.95 }); cork.onBeforeCompile = (s) => { worldVarying(s); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; ${NOISE}`).replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= 0.55 + 0.75 * vnoise(vW.xy * 210.0 + vW.z * 170.0);"); };
  const block = new Mesh(new BoxGeometry(0.15, 0.228, 0.1, 2, 2, 2), cork); block.position.y = 0.114; block.castShadow = block.receiveShadow = true; props.block.add(block); props.block.position.set(0.08, 0, 0.46);
  props.laptop.position.set(-0.74, 0, 0.42); props.laptop.rotation.y = 1.25; // beside the mat, screen towards her
  props.bowl.add(lathe([[0.001, 0.004], [0.05, 0.004], [0.072, 0.02], [0.09, 0.05], [0.099, 0.085], [0.1035, 0.089], [0.1, 0.092], [0.0945, 0.088], [0.084, 0.05], [0.066, 0.024], [0.046, 0.012], [0.001, 0.012]], brass, 96));
  const cushion = new Mesh(new TorusGeometry(0.075, 0.022, 20, 64), new MeshPhysicalMaterial({ color: "#1f4a35", roughness: 0.9, sheen: 0.7, sheenColor: new Color("#7fbf98") })); cushion.rotation.x = Math.PI / 2; cushion.position.y = 0.004; cushion.receiveShadow = true; props.bowl.add(cushion); props.bowl.position.set(0.62, 0, 0.62);
  const bol = new Mesh(new CylinderGeometry(0.1, 0.1, 0.62, 48, 1), new MeshPhysicalMaterial({ color: "#efe3c8", roughness: 0.95, sheen: 0.5 })); bol.rotation.z = Math.PI / 2; bol.position.y = 0.1; bol.castShadow = true; props.bolster.add(bol);
  // Clay lamps for the evening, their flames wavering.
  const clay = new MeshStandardMaterial({ color: "#a8683c", roughness: 0.8 }), f = new SphereGeometry(0.013, 16, 16); f.scale(1, 2.3, 1); f.translate(0, 0.034, 0);
  const flame = new ShaderMaterial({ uniforms: u as unknown as Uniforms, vertexShader: `uniform float uTime; varying float vY; void main(){ vY = (position.y - 0.006) / 0.058; float ph = modelMatrix[3].x * 9.0; vec3 p = position; p.x += vY * vY * 0.006 * sin(uTime * 7.0 + ph); p.z += vY * vY * 0.004 * sin(uTime * 9.0 + ph); p.y *= 1.0 + 0.09 * sin(uTime * 11.0 + ph); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: `varying float vY; void main(){ gl_FragColor = vec4(mix(vec3(5.0, 2.9, 1.1), vec3(3.4, 1.2, 0.25), smoothstep(0.35, 1.0, vY)), 1.0); }` });
  for (let i = 0; i < 9; i++) { const a = 1.15 + i * 0.52, l = lathe([[0.001, 0], [0.03, 0], [0.047, 0.014], [0.056, 0.027], [0.051, 0.029], [0.04, 0.016], [0.001, 0.012]], clay, 36); l.position.set(Math.sin(a) * 2.25, 0, Math.cos(a) * 2.25); l.add(new Mesh(f, flame)); props.lamps.add(l); }
  group.add(sky(u), hills(u), w, lilies(u), banks(u, blades), d.group, arcade(), drapes(u), mat.mesh, drift(u, leaves), ...Object.values(props));
  return { group, mat, props, mirrors: [d.top, w] as Mesh[] };
}
