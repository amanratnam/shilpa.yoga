import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DepthTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  FogExp2,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  ShaderChunk,
  NearestFilter,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderer,
  WebGLRenderTarget,
  type SkinnedMesh,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { YogaRig, type Solved } from "./rig";
import { ARCH_GLSL, BOARD, buildWorld, makeShared, planting, weave, type PropName } from "./world";

/** Everything the choreography can ask of the stage on a given frame. */
export type Shot = {
  /** Degrees round from +Z towards +X, and up from the horizon. */
  az: number;
  el: number;
  /** Metres from the target on a landscape screen; portrait backs away to fit. */
  dist: number;
  target: [number, number, number];
  /** Where she sits in the frame: −1 left/bottom … 1 right/top. */
  shift: [number, number];
  /** Time of day, 0 dawn · 1 morning · 2 dusk · 3 night. */
  sky: number;
  /** How far the mat has rolled out. */
  mat: number;
  /** Strength of the gold alignment lines. */
  lines: number;
  props: Partial<Record<PropName, number>>;
};
export type Quality = "high" | "mid" | "low";

const Q = {
  high: { dpr: 2, pixels: 3.4e6, msaa: 4, shadow: 3072, mirror: 0.6, steps: 16, ao: 12, leaves: 26, blades: 5200, model: "yogini", physical: true },
  mid: { dpr: 2, pixels: 1.6e6, msaa: 4, shadow: 1536, mirror: 0.42, steps: 9, ao: 7, leaves: 16, blades: 1600, model: "yogini-lite", physical: true },
  low: { dpr: 1.25, pixels: 0.7e6, msaa: 0, shadow: 1024, mirror: 0.25, steps: 6, ao: 4, leaves: 10, blades: 500, model: "yogini-lite", physical: false },
} as const;

/**
 * Four moments of the day. Soft light comes from photographs of real skies
 * (`probe`); these set the sun, the visible sky and how bright it all is.
 * White balance is neutral on purpose: warmth comes from the sun alone.
 */
const SKIES = [
  { zenith: "#5b9d9c", horizon: "#f3e6d3", glow: "#f0b987", ridge: "#38705a", sun: "#ffd3a1", sunI: 3.9, env: 0.62, bounce: "#e8c9a2", bounceI: 0.38, el: 20, az: 286, turn: 0.4, night: 0, haze: 0.85, exposure: 1.0 },
  { zenith: "#6fb4bb", horizon: "#eef3ee", glow: "#fff0d2", ridge: "#4c8663", sun: "#fff1de", sunI: 4.3, env: 0.78, bounce: "#efe0c4", bounceI: 0.42, el: 27, az: 289, turn: 1.1, night: 0, haze: 0.42, exposure: 0.96 },
  { zenith: "#4d8791", horizon: "#f6c999", glow: "#ff9d55", ridge: "#34604f", sun: "#ffad66", sunI: 3.8, env: 0.5, bounce: "#e3a673", bounceI: 0.34, el: 16, az: 287, turn: 2.2, night: 0.12, haze: 0.95, exposure: 1.02 },
  { zenith: "#0e3138", horizon: "#3d7c79", glow: "#6fb3a6", ridge: "#143a34", sun: "#cfe6e4", sunI: 1.25, env: 0.3, bounce: "#ffb066", bounceI: 0.5, el: 27, az: 288, turn: 0, night: 1, haze: 0.8, exposure: 1.12 },
].map((k) => ({ ...k, zenith: new Color(k.zenith), horizon: new Color(k.horizon), glow: new Color(k.glow), ridge: new Color(k.ridge), sun: new Color(k.sun), bounce: new Color(k.bounce) }));
const PROBES = ["dawn", "day", "dusk", "night"];

const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH_GLSL = /* glsl */ `
  uniform sampler2D tDepth; uniform mat4 uInvProj, uInvView; uniform vec2 uRes;
  // Snapped to depth texels, or flat floors pick up false creases.
  vec3 viewPos(vec2 uv){ uv = (floor(uv * uRes) + 0.5) / uRes; float d = texture2D(tDepth, uv).x; vec4 p = uInvProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

/** Bones joined up to show how a pose is stacked. */
const LINES: [string, string][] = [
  ["head", "neck1"], ["neck1", "spine3"], ["spine3", "root"], ["uarmL", "uarmR"], ["uarmL", "farmL"], ["farmL", "handL"], ["uarmR", "farmR"], ["farmR", "handR"],
  ["thighL", "thighR"], ["thighL", "shinL"], ["shinL", "footL"], ["thighR", "shinR"], ["shinR", "footR"],
];
const JOINTS = ["neck1", "spine3", "root", "uarmL", "uarmR", "farmL", "farmR", "handL", "handR", "thighL", "thighR", "shinL", "shinR", "footL", "footR"];

export class YogaStage {
  readonly canvas = document.createElement("canvas");
  readonly rig!: YogaRig;
  readonly ready: Promise<void>;
  quality: Quality;
  private r: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(30, 1, 0.1, 130);
  private mcam = new PerspectiveCamera(30, 1, 0.1, 130);
  private shared = makeShared();
  private world: ReturnType<typeof buildWorld>;
  private sun = new DirectionalLight(0xffffff, 1);
  private fill = new DirectionalLight(0xffffff, 1);
  private main!: WebGLRenderTarget;
  private fx!: WebGLRenderTarget;
  private mirror!: WebGLRenderTarget;
  private quad = new Mesh(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)).setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)));
  private quadScene = new Scene();
  private ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private fxMat: ShaderMaterial;
  private outMat: ShaderMaterial;
  private guide = new Group();
  private guideMat = new MeshBasicMaterial({ color: new Color(2.6, 1.75, 0.6), transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  private size = new Vector2(1, 1);
  private scale = 1;
  private slow = 0;
  private quick = 0;
  private frame = 0;
  private figure: Group | null = null;
  private nod = new Vector3();

  constructor(quality: Quality) {
    this.quality = quality;
    const q = Q[quality];
    const r = (this.r = new WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = NoToneMapping; r.info.autoReset = true;
    const u = this.shared;
    this.world = buildWorld(u, q.leaves, q.blades);
    this.scene.add(this.world.group, this.sun, this.sun.target, this.fill, this.guide);
    this.scene.fog = new FogExp2(0xffffff, 0.02);

    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(q.shadow, q.shadow); s.shadow.radius = 4.5; s.shadow.bias = -0.0003; s.shadow.normalBias = 0.012;
    Object.assign(s.shadow.camera, { left: -3.4, right: 3.4, top: 3.6, bottom: -3.4, near: 1, far: 22 });

    for (let i = 0; i < LINES.length; i++) { const m = new Mesh(new CylinderGeometry(0.0042, 0.0042, 1, 8), this.guideMat); m.renderOrder = 20; this.guide.add(m); }
    for (let i = 0; i < JOINTS.length; i++) { const m = new Mesh(new SphereGeometry(0.0145, 16, 12), this.guideMat); m.renderOrder = 21; this.guide.add(m); }
    this.guide.visible = false;

    // One half-size pass finds both the light shafts and the ambient occlusion.
    this.fxMat = new ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tDepth: { value: null }, uInvProj: { value: new Matrix4() }, uInvView: { value: new Matrix4() }, uProj: { value: new Matrix4() }, uRes: { value: new Vector2(1, 1) }, uTexel: { value: new Vector2() }, uSun: u.uSunDir, uTime: u.uTime, uHaze: { value: 0.5 } },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; ${DEPTH_GLSL} uniform mat4 uProj; uniform vec2 uTexel; uniform vec3 uSun; uniform float uTime, uHaze; ${ARCH_GLSL}
        float h3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
        // Leaves beyond the arches break the light into separate beams.
        float dapple(vec3 p){ vec3 a = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), b = cross(a, uSun); vec2 q = vec2(dot(p, a), dot(p, b));
          float n = n3(vec3(q * vec2(2.7, 1.7), uTime * 0.045)) * 0.65 + n3(vec3(q * vec2(7.5, 4.0) + 5.0, uTime * 0.07)) * 0.35; return smoothstep(0.36, 0.66, n) * 1.9 + 0.08; }
        void main(){
          vec2 uv = vUv + uTexel * 0.25; // safely inside one depth texel
          vec3 P = viewPos(uv); vec2 g4 = mod(gl_FragCoord.xy, 4.0); // a 4×4 pattern the composite averages away exactly
          float jit = fract((g4.x * 4.0 + g4.y * 7.0 + mod(g4.x + g4.y * 2.0, 4.0) * 2.0) / 16.0 + 0.03125);
          vec3 ro = uInvView[3].xyz, wp = (uInvView * vec4(P, 1.0)).xyz, rd = wp - ro; float L = length(rd); rd /= L;
          // --- light shafts: march through the haze inside the arcade
          float b = dot(ro.xz, rd.xz), a = max(dot(rd.xz, rd.xz), 1e-4), c = dot(ro.xz, ro.xz) - 18.0, disc = b*b - a*c, light = 0.0;
          if (disc > 0.0) {
            float t0 = max((-b - sqrt(disc)) / a, 0.0), t1 = min((-b + sqrt(disc)) / a, L);
            if (t1 > t0) {
              float dt = (t1 - t0) / float(STEPS);
              for (int i = 0; i < STEPS; i++) {
                vec3 p = ro + rd * (t0 + dt * (float(i) + jit));
                float dens = exp(-max(p.y, 0.0) * 0.42) * (0.62 + 0.76 * n3(p * vec3(1.1, 1.5, 1.1) + vec3(uTime * 0.05, -uTime * 0.03, 0.0)));
                light += shaft(p, uSun) * dapple(p) * dens * dt * smoothstep(-0.05, 0.1, p.y);
              }
              float mu = dot(rd, uSun); light *= 0.075 * uHaze * (0.55 + 1.5 * pow(max(mu, 0.0), 5.0) + 0.35 * mu * mu);
            }
          }
          // --- ambient occlusion from the depth buffer
          float occ = 0.0;
          if (L < 14.0) {
            vec3 dx1 = viewPos(uv + vec2(uTexel.x, 0.0)) - P, dx2 = P - viewPos(uv - vec2(uTexel.x, 0.0)), dy1 = viewPos(uv + vec2(0.0, uTexel.y)) - P, dy2 = P - viewPos(uv - vec2(0.0, uTexel.y));
            vec3 N = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
            float R = 0.3, px = R * uProj[1][1] * 0.5 / -P.z;
            for (int i = 0; i < AO; i++) {
              float k = (float(i) + 0.5 + jit * 0.5) / float(AO), an = float(i) * 2.399963 + jit * 6.2831853;
              vec2 o = vec2(cos(an) * uProj[0][0] / uProj[1][1], sin(an)) * px * (0.12 + 0.88 * k);
              vec3 v = viewPos(uv + o) - P; float d2 = dot(v, v);
              occ += max(dot(v, N) - 0.010 + P.z * 0.0022, 0.0) / (d2 + 0.0009) * R * smoothstep(R * R * 1.8, 0.0, d2);
            }
            occ = clamp(occ * 2.1 / float(AO), 0.0, 1.0) * smoothstep(14.0, 9.0, L);
          }
          gl_FragColor = vec4(light, 1.0 - occ, -P.z, 1.0);
        }`,
    });
    this.outMat = new ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tFx: { value: null }, tDepth: { value: null }, uInvProj: this.fxMat.uniforms.uInvProj, uInvView: this.fxMat.uniforms.uInvView, uRes: this.fxMat.uniforms.uRes, uFx: { value: new Vector2() }, uSunCol: { value: new Color() }, uExposure: { value: 1 }, uFrame: { value: 0 }, uAspect: { value: 1 } },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; ${DEPTH_GLSL} uniform sampler2D tColor, tFx; uniform vec2 uFx; uniform vec3 uSunCol; uniform float uExposure, uFrame, uAspect;
        // Khronos PBR Neutral keeps the brand colours true; only highlights roll off.
        vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25*x*x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c;
          float d = 0.24, n = 1.0 - d*d / (p + d - 0.76); c *= n / p; float g = 1.0 - 1.0 / (0.15 * (p - n) + 1.0); return mix(c, vec3(n), g); }
        void main(){
          vec3 col = texture2D(tColor, vUv).rgb; float z = -viewPos(vUv).z, w = 0.0; vec2 fx = vec2(0.0);
          for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
            vec4 s = texture2D(tFx, vUv + (vec2(x, y) - 0.5) * uFx); float k = 1.0 / (0.02 + abs(s.z - z) / max(z, 0.1) * 8.0); fx += s.xy * k; w += k;
          }
          fx /= w;
          // Occlusion warms as it deepens, the way bounced light does.
          col *= mix(vec3(0.12, 0.09, 0.08), vec3(1.0), pow(clamp(fx.y, 0.0, 1.0), 1.35));
          col = col * (1.0 - min(fx.x * 0.25, 0.3)) + uSunCol * fx.x;
          // A soft bloom from what is already very bright.
          float gn = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588, vec2(0.06711056, 0.00583715)))); vec3 bl = vec3(0.0);
          // Spun and spread per pixel, so a small flame glows instead of printing copies of itself.
          for (int i = 0; i < 12; i++) { float a = (float(i) + gn) * 2.399963, r = 0.022 * sqrt((float(i) + gn) / 12.0); bl += clamp(texture2D(tColor, vUv + vec2(cos(a) / uAspect, sin(a)) * r).rgb - 1.0, 0.0, 1.5) * (1.0 - r / 0.026); }
          col += bl * 0.03;
          vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.4), 1.0); col *= 1.0 - 0.2 * smoothstep(0.4, 1.0, length(q));
          col = neutral(max(col * uExposure, 0.0)); col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588, vec2(0.06711056, 0.00583715))));
          gl_FragColor = vec4(col + (n - 0.5) * (1.6 / 255.0), 1.0);
        }`,
    });
    this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    this.buffers();
    this.ready = this.load();
  }

  /** Real skies, filtered for lighting, that dissolve into each other. */
  private async skies() {
    const pm = new PMREMGenerator(this.r);
    this.probes = await Promise.all(PROBES.map(async (n) => {
      const im = new Image(); im.src = `/models/skies/${n}.webp`; await im.decode();
      const c = document.createElement("canvas"), W = (c.width = im.width), H = (c.height = im.height), x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0);
      const b = x.getImageData(0, 0, W, H).data, f = new Float32Array(W * H * 4), night = n === "night";
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
        const q = (y * W + i) * 4, o = ((H - 1 - y) * W + i) * 4, down = Math.min(1, Math.max(0, (y / H - 0.5) * 9));
        // The photographs stop at the horizon: below it is our own deck and water.
        // Skies are bluer and pinker than the light they give a white wall; ease them towards neutral.
        const lin = [0, 1, 2].map((k) => (b[q + k] / 255) ** 2 * 8), grey = lin[0] * 0.3 + lin[1] * 0.55 + lin[2] * 0.15, white = [1.035, 1, 0.94];
        for (let k = 0; k < 3; k++) { const v = (grey * white[k]) * 0.58 + lin[k] * 0.42; f[o + k] = v * (1 - down) + (night ? [0.1, 0.13, 0.12] : [0.36, 0.29, 0.21])[k] * down; } f[o + 3] = 1;
      }
      const t = new DataTexture(f, W, H, RGBAFormat, FloatType); t.mapping = EquirectangularReflectionMapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
      const rt = pm.fromEquirectangular(t); t.dispose(); return rt;
    }));
    pm.dispose();
    // One more of the same shape, to dissolve between two of them in.
    const size = this.probes[0].width, like = this.probes[0].texture; this.env = new WebGLCubeRenderTarget(size, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, colorSpace: LinearSRGBColorSpace, depthBuffer: false });
    like.mipmaps?.forEach((_, l) => this.env.texture.mipmaps!.push({ width: size >> l, height: size >> l } as never));
    (this.env.texture as { mapping: number }).mapping = like.mapping; this.env.texture.isPMREMTexture = true; this.scene.environment = this.env.texture; this.envAt = -1;
  }
  private probes: WebGLRenderTarget[] = [];
  private env!: WebGLCubeRenderTarget;
  private envAt = -1;
  private envMat = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, t: { value: 0 }, face: { value: 0 }, lod: { value: 0 } }, vertexShader: FS_VERT, fragmentShader: `varying vec2 vUv; uniform samplerCube a, b; uniform float t, lod; uniform int face;
    void main(){ vec2 q = vUv * 2.0 - 1.0; vec3 d = face == 0 ? vec3(1.0, -q.y, -q.x) : face == 1 ? vec3(-1.0, -q.y, q.x) : face == 2 ? vec3(q.x, 1.0, q.y) : face == 3 ? vec3(q.x, -1.0, -q.y) : face == 4 ? vec3(q.x, -q.y, 1.0) : vec3(-q.x, -q.y, -1.0);
      gl_FragColor = mix(textureLod(a, d, lod), textureLod(b, d, lod), t); }` });

  private async load() {
    const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), q = Q[this.quality];
    const [g, garden] = await Promise.all([gl.loadAsync(`/models/${q.model}.glb`), gl.loadAsync("/models/garden.glb"), this.skies()]);
    this.scene.add(planting(garden.scene, this.shared, this.quality !== "low"));
    const cloth = weave("cloth"); cloth.repeat.set(9, 4.4);
    g.scene.traverse((o) => {
      const m = o as SkinnedMesh; if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      const was = m.material as MeshStandardMaterial, P = q.physical ? MeshPhysicalMaterial : MeshStandardMaterial, phys = (o: ConstructorParameters<typeof MeshPhysicalMaterial>[0]) => new P(q.physical ? o : { color: o!.color, map: o!.map, roughness: o!.roughness, metalness: o!.metalness, normalMap: o!.normalMap, vertexColors: o!.vertexColors });
      if (was.name === "skin") { was.map!.anisotropy = 8; m.material = this.skin(phys({ map: was.map, vertexColors: true, roughness: 0.5, sheen: 0.22, sheenRoughness: 0.42, sheenColor: new Color("#ffd9c4"), specularIntensity: 0.62 })); }
      else if (was.name === "cloth") { const c = phys({ vertexColors: true, roughness: 0.82, normalMap: cloth, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new Color("#fff6ea"), specularIntensity: 0.4 }); c.normalScale.set(0.16, 0.16); m.material = this.fabric(c); }
      else if (was.name === "hair") m.material = this.strands(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: 2, envMapIntensity: 0.55 }));
      else if (was.name === "lips") m.material = phys({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.22 });
      else if (was.name === "eyes") { m.castShadow = false; m.material = phys({ map: was.map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }); }
    });
    this.figure = new Group(); this.figure.add(g.scene); this.scene.add(this.figure);
    (this as { rig: YogaRig }).rig = new YogaRig(g.scene.getObjectByName("root")!);
    this.light(1);
    // Compile every shader before the first visible frame.
    await this.r.compileAsync(this.scene, this.cam);
  }
  /** Adds a term for every light, right where three adds its own. */
  private perLight(frag: string, fn: string, call: string) {
    const direct = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
    return frag.replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${fn}`).replace("#include <lights_fragment_begin>", ShaderChunk.lights_fragment_begin.replaceAll(direct, `${direct} ${call}`));
  }
  /**
   * Skin. Light that enters does not stop at the surface: it wraps past the
   * shadow edge, reddest last, and glows through ears and fingertips.
   * The mesh carries occlusion in red and thinness in green.
   */
  private skin<T extends MeshStandardMaterial>(mat: T) {
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = this.perLight(s.fragmentShader, `
        void scatter(vec3 L, vec3 col, vec3 N, vec3 V, vec3 albedo, float thin, inout ReflectedLight o){
          float nl = dot(N, L); vec3 w = vec3(0.46, 0.21, 0.13) * (0.75 + 0.5 * thin), d = clamp((nl + w) / (1.0 + w), 0.0, 1.0); d = d * d * (3.0 - 2.0 * d) * 0.45 + d * 0.55;
          vec3 through = pow(clamp(dot(V, -normalize(L + N * 0.4)), 0.0, 1.0), 2.5) * thin * vec3(1.0, 0.33, 0.2) * 1.5;
          o.directDiffuse += (max(d - max(nl, 0.0), 0.0) * 0.9 + through) * col * albedo * RECIPROCAL_PI; }`,
        "scatter(directLight.direction, directLight.color, geometryNormal, geometryViewDir, diffuseColor.rgb, vColor.g, reflectedLight);")
        .replace("#include <color_fragment>", "")
        .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness;
          { // finest relief: breaks the highlight up without reading as texture
            vec2 q = vMapUv * 900.0; vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); float n = mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + vec2(1, 1)), f.x), f.y);
            roughnessFactor *= 0.92 + 0.2 * n * clamp(1.4 - fwidth(q.x), 0.0, 1.0); }`)
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>
          reflectedLight.indirectDiffuse *= mix(vec3(vColor.r * 0.8 + 0.2), vec3(1.0), vec3(0.45, 0.12, 0.05)); reflectedLight.indirectSpecular *= vColor.r * vColor.r;`);
    };
    return mat;
  }
  /** Knit cotton: broad soft folds over a fine weave. */
  private fabric<T extends MeshStandardMaterial>(mat: T) {
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRest;
        float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y), mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float fold(vec3 p){ vec3 q = p * vec3(15.0, 7.0, 15.0) + 1.4 * vn(p * 6.0); float n = vn(q) * 0.65 + vn(q * 2.1 + 4.0) * 0.35; return n * n; }`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float h = fold(vRest), hx = dFdx(h), hy = dFdy(h); vec3 R1 = cross(dy, normal), R2 = cross(normal, dx); float det = dot(dx, R1); normal = normalize(abs(det) * normal - 0.0026 * sign(det) * (hx * R1 + hy * R2)); }`);
    };
    return mat;
  }
  /**
   * Hair. Each strand is a tiny cylinder, so light glances off along its length
   * in two bands: one clear, one tinted and shifted towards the tip. Strands
   * come from the texture coordinate, so they stay sharp at any distance.
   */
  private strands(mat: MeshStandardMaterial) {
    mat.defines = { ...mat.defines, USE_UV: "" }; if (Q[this.quality].msaa) mat.alphaToCoverage = true;
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = this.perLight(s.fragmentShader, `
        vec3 hairT; float hairN;
        void glance(vec3 L, vec3 col, vec3 N, vec3 V, vec3 albedo, inout ReflectedLight o){
          vec3 H = normalize(L + V); float wrap = clamp(dot(N, L) * 0.75 + 0.25, 0.0, 1.0);
          vec3 t1 = normalize(hairT + N * (0.10 + 0.16 * (hairN - 0.5))), t2 = normalize(hairT - N * (0.12 - 0.22 * (hairN - 0.5)));
          float a = dot(t1, H), b = dot(t2, H), s1 = pow(max(1.0 - a * a, 0.0), 62.0), s2 = pow(max(1.0 - b * b, 0.0), 15.0);
          o.directSpecular += col * wrap * (vec3(0.085, 0.075, 0.066) * s1 * (0.4 + 1.1 * hairN) + (albedo * 2.6 + vec3(0.02, 0.008, 0.003)) * s2 * 0.5); }`,
        "glance(directLight.direction, directLight.color, geometryNormal, geometryViewDir, diffuseColor.rgb, reflectedLight);")
        .replace("#include <common>", `#include <common>
          float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
          float strand(vec2 uv){ float w = fwidth(uv.x), k = uv.y * 3.0; return 0.5 + (n1(uv.x * 26.0 + 0.4 * sin(k)) - 0.5) * 0.7 * clamp(1.5 - w * 26.0, 0.0, 1.0) + (n1(uv.x * 85.0 + sin(k * 1.7)) - 0.5) * 0.6 * clamp(1.5 - w * 85.0, 0.0, 1.0) + (n1(uv.x * 210.0) - 0.5) * 0.45 * clamp(1.4 - w * 210.0, 0.0, 1.0); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          hairN = strand(vUv); diffuseColor.rgb *= 0.5 + 0.95 * hairN;
          // The hairline thins out into single hairs instead of ending in an edge.
          float edge = smoothstep(0.93, 1.0, vUv.y); diffuseColor.a = clamp((n1(vUv.x * 60.0) * 0.6 + n1(vUv.x * 170.0) * 0.4 - edge * 1.15 + 0.35) * 4.0, 0.0, 1.0); if (diffuseColor.a < 0.35) discard;`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float ux = dFdx(vUv.x), uy = dFdy(vUv.x); vec3 T = px * uy - py * ux; hairT = length(T) > 1e-9 ? normalize(T - normal * dot(T, normal)) : vec3(0.0, 1.0, 0.0);
            float e = 0.004; normal = normalize(normal + cross(normal, hairT) * (strand(vUv + vec2(e, 0.0)) - strand(vUv - vec2(e, 0.0))) * 0.55); }`);
    };
    return mat;
  }

  private buffers() {
    const q = Q[this.quality];
    this.main?.dispose(); this.fx?.dispose(); this.mirror?.dispose();
    this.main = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: q.msaa, minFilter: LinearFilter, magFilter: LinearFilter });
    this.main.depthTexture = new DepthTexture(4, 4, FloatType);
    this.fx = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    this.fxMat.defines = { STEPS: q.steps, AO: q.ao }; this.fxMat.needsUpdate = true;
  }
  /** Match the canvas to its box, within the tier's pixel budget. */
  resize(w: number, h: number) {
    if (!w || !h) return;
    this.size.set(w, h);
    const q = Q[this.quality];
    const pr = Math.min(window.devicePixelRatio || 1, q.dpr, Math.sqrt(q.pixels / (w * h))) * this.scale;
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    this.main.setSize(W, H); this.fx.setSize(W >> 1, H >> 1); this.mirror.setSize(Math.max(2, Math.floor(W * q.mirror)), Math.max(2, Math.floor(H * q.mirror)));
    this.fxMat.uniforms.uTexel.value.set(1 / W, 1 / H); this.fxMat.uniforms.uRes.value.set(W, H); this.outMat.uniforms.uFx.value.set(2 / W, 2 / H); this.outMat.uniforms.uAspect.value = w / h;
    this.cam.aspect = w / h;
  }
  /** Trade resolution for smoothness on slower devices, and back again. */
  private pace(dt: number) {
    if (dt > 0.2) return;
    if (dt > 0.0245) { this.slow++; this.quick = 0; } else { this.quick++; this.slow = Math.max(0, this.slow - 1); }
    if (this.slow > 26 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale * 0.84); this.slow = 0; this.resize(this.size.x, this.size.y); }
  }

  private place(c: PerspectiveCamera, shot: Shot, flip: boolean) {
    const asp = this.size.x / this.size.y, tall = asp < 0.9;
    // Keep the same breadth of the scene in view on narrow screens.
    const d = shot.dist * (tall ? Math.min(1.75, 0.86 / Math.max(asp, 0.4)) : asp < 1.4 ? 1.12 : 1);
    const a = MathUtils.degToRad(shot.az), e = MathUtils.degToRad(shot.el), [tx, ty, tz] = shot.target, s = flip ? -1 : 1;
    c.fov = 28; c.aspect = asp;
    c.position.set(tx + Math.sin(a) * Math.cos(e) * d, s * (ty + Math.sin(e) * d), tz + Math.cos(a) * Math.cos(e) * d);
    c.up.set(0, s, 0); c.lookAt(tx, s * ty, tz);
    const [sx, sy] = shot.shift, fw = this.size.x, fh = this.size.y;
    // Slide the picture sideways to leave room for the words.
    c.setViewOffset(fw, fh, (tall ? 0 : -sx * fw * 0.5) * (flip ? -1 : 1), (tall ? sy * 0.6 - 0.2 : sy) * fh * 0.5, fw, fh);
    c.updateMatrixWorld();
  }
  private light(sky: number) {
    const i = Math.min(SKIES.length - 2, Math.max(0, Math.floor(sky))), t = MathUtils.clamp(sky - i, 0, 1), A = SKIES[i], B = SKIES[i + 1], u = this.shared;
    const L = (k: "sunI" | "env" | "bounceI" | "el" | "az" | "turn" | "night" | "haze" | "exposure") => A[k] + (B[k] - A[k]) * t;
    u.uZenith.value.lerpColors(A.zenith, B.zenith, t); u.uHorizon.value.lerpColors(A.horizon, B.horizon, t); u.uGlow.value.lerpColors(A.glow, B.glow, t); u.uRidge.value.lerpColors(A.ridge, B.ridge, t); u.uNight.value = L("night");
    const a = MathUtils.degToRad(L("az")), e = MathUtils.degToRad(L("el"));
    u.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    this.sun.position.copy(u.uSunDir.value).multiplyScalar(11); this.sun.color.lerpColors(A.sun, B.sun, t); this.sun.intensity = L("sunI"); u.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / 4);
    // Sunlight returned by the deck; after dark, the glow of the lamps.
    this.fill.position.set(2.6, 0.9 + (1 - L("night")) * 0.9, 3.4); this.fill.color.lerpColors(A.bounce, B.bounce, t); this.fill.intensity = L("bounceI");
    this.scene.environmentIntensity = L("env"); this.scene.environmentRotation.y = L("turn");
    if (this.probes.length && Math.abs(sky - this.envAt) > 0.02) {
      this.envAt = sky; const m = this.envMat.uniforms; m.a.value = this.probes[i].texture; m.b.value = this.probes[i + 1].texture; m.t.value = t;
      const was = this.r.getRenderTarget(), n = this.env.texture.mipmaps!.length; this.quad.material = this.envMat;
      for (let l = 0; l < n; l++) { const w = this.env.width >> l; m.lod.value = l; this.env.viewport.set(0, 0, w, w); for (let f = 0; f < 6; f++) { m.face.value = f; this.envMat.uniformsNeedUpdate = true; this.r.setRenderTarget(this.env, f, l); this.r.render(this.quadScene, this.ortho); } }
      this.r.setRenderTarget(was);
    }
    (this.scene.fog as FogExp2).color.copy(u.uHorizon.value); (this.scene.fog as FogExp2).density = 0.013;
    this.fxMat.uniforms.uHaze.value = L("haze");
    this.outMat.uniforms.uSunCol.value.copy(this.sun.color).multiplyScalar(0.62 - 0.34 * L("night")); this.outMat.uniforms.uExposure.value = L("exposure");
  }
  private guides(k: number) {
    this.guide.visible = k > 0.01; if (!this.guide.visible) return;
    this.guideMat.opacity = k * 0.92;
    const P = this.rig.pos, up = new Vector3(0, 1, 0), d = new Vector3(), q = new Quaternion();
    LINES.forEach(([a, b], i) => {
      const m = this.guide.children[i], A = P[a], B = P[b]; d.subVectors(B, A); const n = d.length();
      // Lines draw themselves outwards from the spine.
      const g = MathUtils.clamp(k * 2.2 - i * 0.09, 0.001, 1);
      m.position.copy(A).addScaledVector(d, g / 2); m.quaternion.copy(q.setFromUnitVectors(up, d.divideScalar(n || 1))); m.scale.set(1, n * g, 1);
    });
    JOINTS.forEach((j, i) => { const m = this.guide.children[LINES.length + i]; m.position.copy(P[j]); m.scale.setScalar(MathUtils.clamp(k * 2.4 - i * 0.08, 0.001, 1)); });
  }

  /** Draw one frame. */
  render(pose: Solved, shot: Shot, opts: { time: number; dt: number; breath: number; ripple: number; look?: { x: number; y: number }; awake?: number; still?: boolean }) {
    if (!this.rig) return;
    if (!opts.still) this.pace(opts.dt);
    const u = this.shared; u.uTime.value = opts.time; u.uBreath.value = opts.breath; u.uRipple.value = opts.ripple;
    this.light(shot.sky);
    if (opts.look) { this.nod.copy(pose.neck); pose.neck.x += opts.look.y * 5; pose.neck.z += opts.look.x * 11; }
    const lids = pose.lids; pose.lids *= 1 - (opts.awake ?? 0) * 0.86;
    this.rig.solve(pose, opts.breath, opts.look); pose.lids = lids;
    if (opts.look) pose.neck.copy(this.nod);
    this.world.mat.set(MathUtils.clamp(shot.mat, 0, 1));
    for (const [k, g] of Object.entries(this.world.props)) { const v = shot.props[k as PropName] ?? 0; g.visible = v > 0.01; if (g.visible) g.scale.setScalar(v); }
    if (this.figure) this.figure.position.y = 0.006;
    this.guides(shot.lines); this.guide.position.y = 0.006;

    // The reflection: the scene again, seen from beneath the floor.
    const vis = this.world.mirrors.map((m) => m.visible); this.place(this.mcam, shot, true);
    this.world.mirrors.forEach((m) => (m.visible = false)); const lines = this.guide.visible; this.guide.visible = false;
    this.r.setRenderTarget(this.mirror); this.r.clear(); this.r.render(this.scene, this.mcam);
    this.world.mirrors.forEach((m, i) => (m.visible = vis[i])); this.guide.visible = lines;
    u.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.mcam.projectionMatrix).multiply(this.mcam.matrixWorldInverse);
    u.uMirror.value = this.mirror.texture;

    this.r.shadowMap.autoUpdate = false;
    this.place(this.cam, shot, false);
    this.r.setRenderTarget(this.main); this.r.clear(); this.r.render(this.scene, this.cam);
    this.r.shadowMap.autoUpdate = true;

    const f = this.fxMat.uniforms, o = this.outMat.uniforms;
    f.tDepth.value = o.tDepth.value = this.main.depthTexture; f.uInvProj.value.copy(this.cam.projectionMatrixInverse); f.uInvView.value.copy(this.cam.matrixWorld); f.uProj.value.copy(this.cam.projectionMatrix);
    this.quad.material = this.fxMat; this.r.setRenderTarget(this.fx); this.r.render(this.quadScene, this.ortho);
    o.tColor.value = this.main.texture; o.tFx.value = this.fx.texture; o.uFrame.value = opts.still ? 0 : this.frame++ % 64;
    this.quad.material = this.outMat; this.r.setRenderTarget(null); this.r.render(this.quadScene, this.ortho);
  }

  /** CSS transform that lays a w×h pixel element exactly over the linen board. */
  boardMatrix(w: number, h: number): string {
    const m = new Matrix4().makeRotationY(BOARD.turn).setPosition(...BOARD.at).premultiply(this.cam.matrixWorldInverse).premultiply(this.cam.projectionMatrix).elements, W = this.size.x / 2, H = this.size.y / 2;
    const row = (x: number, y: number, c: number) => { const q = (k: number) => m[k] * x + m[4 + k] * y + m[12 + k] * c; return [W * (q(0) + q(3)), H * (q(3) - q(1)), q(3)]; };
    const a = row(BOARD.w / w, 0, 0), b = row(0, -BOARD.h / h, 0), t = row(-BOARD.w / 2, BOARD.h / 2, 1), n = (v: number) => (v / t[2]).toFixed(7);
    return `matrix3d(${n(a[0])},${n(a[1])},0,${n(a[2])},${n(b[0])},${n(b[1])},0,${n(b[2])},0,0,1,0,${n(t[0])},${n(t[1])},0,1)`;
  }
  /** Tall, narrow windows get a flat card instead of the board. */
  get tall() { return this.size.x / this.size.y < 1.15; }
  dispose() {
    this.main.dispose(); this.fx.dispose(); this.mirror.dispose(); this.r.dispose(); this.r.forceContextLoss();
  }
  /** Where a joint sits on screen, 0–1 from the top left. */
  project(bone: string): { x: number; y: number } {
    const v = this.rig.pos[bone].clone().project(this.cam);
    return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 };
  }
  get stats() { return { ...this.r.info.render, scale: this.scale, w: this.main.width, h: this.main.height, quality: this.quality }; }
}
