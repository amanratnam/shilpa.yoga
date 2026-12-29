import { blendShot, flows, sample, shotOf, BASE, type Cue, type FlowName } from "./flows";
import { poses } from "./poses";
import { YogaRig, type Solved } from "./rig";
import { YogaStage, type Quality, type Shot } from "./stage";

/** A stretch of page that drives a flow as it scrolls past. */
export type Run = {
  el: HTMLElement;
  flow: FlowName;
  /** Fires when the pose, breath or chapter changes. */
  onCue: (cue: Cue, anchor: { x: number; y: number }) => void;
  /** Fires every frame with smoothed progress, for things that track scroll. */
  onProgress?: (p: number) => void;
  /** Set to drive the flow by hand, one beat at a time, instead of by scroll. */
  beat?: number;
  /** An element to lay over the linen board, tracked in 3D every frame. */
  board?: { el: HTMLElement; w: number; h: number; onFlat: (flat: boolean) => void };
};

/** Height and breadth she needs in frame at each beat of the contact flow. */
const SIZES = [[1.78, 0.8], [1.02, 1.15], [1.32, 1.75], [0.98, 1.0], [1.92, 0.9], [1.02, 1.15], [1.7, 0.8]];
/** Seconds per breath: a longer exhale settles the body. */
const IN = 4, OUT = 6;

/**
 * Runs the stage. There is only ever one: moving between pages re-homes the
 * same canvas, so the model, shaders and WebGL context are paid for once.
 */
class Director {
  private stage: YogaStage | null = null;
  private runs = new Set<Run>();
  private solved = new Map<FlowName, Solved[]>();
  private smooth = new Map<Run, number>();
  private last = new Map<Run, string>();
  private raf = 0;
  private then = 0;
  private clock = 0;
  private blend = YogaRig.empty();
  private over = YogaRig.empty();
  private cut = { a: 0, b: 0, t: 0, shot: { ...BASE } as Shot };
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private go = { beat: -1, t: 1, from: YogaRig.empty(), shot: { ...BASE } as Shot };
  private awake = 0;
  private woken = -99;
  private flat: boolean | null = null;
  private room = 0;
  private box = [1.75, 0.8];
  private press = 0;
  private pressing = false;
  private ripple = 0;
  private home: HTMLElement | null = null;
  private ro: ResizeObserver | null = null;
  private shown = false;
  /** 0–1, how full the held breath is. */
  onPress: ((v: number) => void) | null = null;

  /** Picks a tier from the device, or null when 3D would do more harm than good. */
  static tier(): Quality | null {
    const forced = new URLSearchParams(location.search).get("quality");
    if (forced === "high" || forced === "mid" || forced === "low") return forced;
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return null;
    const c = document.createElement("canvas"), gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(name)) return null;
    const touch = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 700;
    if ((nav.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3) return "low";
    return touch ? "mid" : "high";
  }

  async attach(home: HTMLElement, onReady: () => void): Promise<boolean> {
    this.home = home;
    if (!this.stage) {
      const q = Director.tier(); if (!q) return false;
      try { this.stage = new YogaStage(q); await this.stage.ready; } catch (e) { console.warn("3D stage unavailable, keeping the still picture.", e); this.stage = null; return false; }
      this.stage.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.stop(); this.stage?.canvas.remove(); this.stage = null; this.solved.clear(); });
    }
    if (this.home !== home) return false; // the visitor has already moved on
    const c = this.stage.canvas; c.style.cssText = "display:block;width:100%;height:100%"; c.setAttribute("aria-hidden", "true");
    home.append(c);
    this.ro?.disconnect(); this.ro = new ResizeObserver(() => this.stage?.resize(home.clientWidth, home.clientHeight)); this.ro.observe(home);
    this.stage.resize(home.clientWidth, home.clientHeight);
    this.shown = false; this.onShown = onReady; this.start();
    return true;
  }
  private onShown: (() => void) | null = null;
  detach(home: HTMLElement) {
    if (this.home !== home) return;
    this.stop(); this.ro?.disconnect(); this.home = null; this.stage?.canvas.remove();
  }
  add(run: Run) {
    this.runs.add(run); this.start();
    if (run.beat !== undefined) { this.go.beat = -1; this.flat = null; this.room = 0; }
    return () => { this.runs.delete(run); this.smooth.delete(run); this.last.delete(run); };
  }
  point(x: number, y: number) { if (Math.hypot(x - this.look.tx, y - this.look.ty) > 0.004) this.woken = this.clock; this.look.tx = x; this.look.ty = y; }
  /** A ring of light across the floor, for a moment worth marking. */
  chime() { this.ripple = 0.0001; }
  hold(on: boolean) { this.pressing = on; if (!on && this.press > 0.35) this.ripple = 0.0001; }

  private start() { if (!this.raf && this.stage && this.home) { this.then = 0; this.raf = requestAnimationFrame(this.tick); } }
  private stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private active(): { run: Run; p: number } | null {
    const vh = innerHeight; let best: { run: Run; p: number } | null = null, most = 0;
    for (const run of this.runs) {
      const r = run.el.getBoundingClientRect(), seen = Math.min(vh, r.bottom) - Math.max(0, r.top);
      if (seen > most) { most = seen; best = { run, p: Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh))) }; }
    }
    return best;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    if (!this.stage || !this.home || document.hidden) return;
    const dt = this.then ? Math.min(0.1, (now - this.then) / 1000) : 0.016; this.then = now;
    const act = this.active(); if (!act) return; // covered by content: rest
    this.clock += dt;
    const { run } = act, flow = flows[run.flow];
    let set = this.solved.get(run.flow);
    if (!set) { set = flow.beats.map((b) => this.stage!.rig.resolve(b.pose)); this.solved.set(run.flow, set); }
    // Follow the scroll with a little weight, the way a body would.
    if (run.beat !== undefined) return this.cued(run, set, flow, dt);
    const was = this.smooth.get(run) ?? act.p, p = was + (act.p - was) * (1 - Math.exp(-dt * 6.5)); this.smooth.set(run, p);
    const cue = sample(flow, p, this.cut);
    YogaRig.blend(set[this.cut.a], set[this.cut.b], this.cut.t, this.blend);

    const cyc = this.clock % (IN + OUT);
    let breath = cyc < IN ? 0.5 - 0.5 * Math.cos((cyc / IN) * Math.PI) : 0.5 + 0.5 * Math.cos(((cyc - IN) / OUT) * Math.PI);
    // Press and hold: she fills her lungs and sweeps the arms up with you.
    this.press += ((this.pressing ? 1 : 0) - this.press) * (1 - Math.exp(-dt * (this.pressing ? 1.15 : 1.5)));
    if (this.press > 0.002 && cue.chapter === 0) {
      this.reach ??= this.stage.rig.resolve(poses.sukhasanaReach);
      const e = this.press * this.press * (3 - 2 * this.press);
      YogaRig.blend(this.blend, this.reach, e, this.over); breath = Math.max(breath * (1 - e), e);
      this.onPress?.(this.press);
    } else if (this.press > 0.002) this.onPress?.(this.press);
    if (this.ripple > 0) { this.ripple += dt * 0.55; if (this.ripple >= 1) this.ripple = 0; }
    const k = 1 - Math.exp(-dt * 4); this.look.x += (this.look.tx - this.look.x) * k; this.look.y += (this.look.ty - this.look.y) * k;

    this.stage.render(this.press > 0.002 && cue.chapter === 0 ? this.over : this.blend, this.cut.shot, { time: this.clock, dt, breath, ripple: this.ripple, look: this.look, awake: this.wake(dt) });
    if (!this.shown) { this.shown = true; this.onShown?.(); }
    run.onProgress?.(p);
    const key = cue.beat + "/" + cue.chapter;
    if (this.last.get(run) !== key) { this.last.set(run, key); run.onCue(cue, this.stage.project("head")); }
  };
  /** She opens her eyes when someone stirs, and settles again when they are still. */
  private wake(dt: number) { this.awake += ((this.clock - this.woken < 2.6 ? 1 : 0) - this.awake) * (1 - Math.exp(-dt * 2.2)); return this.awake; }
  /** A run led by the page: move from wherever she is to the chosen beat. */
  private cued(run: Run, set: Solved[], flow: (typeof flows)[FlowName], dt: number) {
    const g = this.go, n = run.beat!, stage = this.stage!, beats = flow.beats as Parameters<typeof shotOf>[0][];
    if (g.beat < 0) { YogaRig.blend(set[n], set[n], 0, this.blend); this.cut.shot = shotOf(beats[n]); }
    if (g.beat !== n) { YogaRig.blend(this.blend, this.blend, 0, g.from); g.shot = { ...this.cut.shot, props: { ...this.cut.shot.props } }; g.t = g.beat < 0 ? 1 : 0; g.beat = n; }
    g.t = Math.min(1, g.t + dt / 2.1); const e = g.t < 0.5 ? 4 * g.t ** 3 : 1 - (-2 * g.t + 2) ** 3 / 2;
    YogaRig.blend(g.from, set[n], e, this.blend); blendShot(g.shot, shotOf(beats[n]), e, e, this.cut.shot);
    const flat = stage.tall; if (flat) this.cut.shot.props = { ...this.cut.shot.props, scroll: 0 };
    if (this.ripple > 0) { this.ripple += dt * 0.55; if (this.ripple >= 1) this.ripple = 0; }
    const k = 1 - Math.exp(-dt * 4), cyc = this.clock % (IN + OUT); this.look.x += (this.look.tx - this.look.x) * k; this.look.y += (this.look.ty - this.look.y) * k;
    // The camera drifts a few degrees with the pointer, so the board has real depth.
    const shot = this.cut.shot, az = shot.az, el = shot.el, dist = shot.dist, aim = shot.target, shift = shot.shift;
    if (flat && run.board) {
      // The card is at the bottom: frame her, whatever she is doing, in the space above it.
      const h = this.home!.clientHeight, asp = this.home!.clientWidth / h, top = Math.max(0.24, (run.board.el.getBoundingClientRect().top - run.el.getBoundingClientRect().top) / h);
      this.room += (top - this.room) * (this.room ? 1 - Math.exp(-dt * 3.5) : 1);
      const [tall, wide] = SIZES[n]; this.box[0] += (tall - this.box[0]) * (1 - Math.exp(-dt * 2.2)); this.box[1] += (wide - this.box[1]) * (1 - Math.exp(-dt * 2.2));
      const from = 76 / h, need = Math.max(this.box[0] / (0.4987 * Math.max(0.12, this.room - from) * 0.94), this.box[1] / (0.4987 * asp * 0.94));
      shot.dist = need / Math.min(1.75, 0.86 / Math.max(asp, 0.4)); shot.target = [0, this.box[0] / 2, 0]; shot.shift = [0, ((0.5 - (from + this.room) / 2) * 2 + 0.2) / 0.6];
    }
    if (!flat) { shot.az += this.look.x * 1.6; shot.el += this.look.y * -0.8; }
    stage.render(this.blend, shot, { time: this.clock, dt, breath: cyc < IN ? 0.5 - 0.5 * Math.cos((cyc / IN) * Math.PI) : 0.5 + 0.5 * Math.cos(((cyc - IN) / OUT) * Math.PI), ripple: this.ripple, look: this.look, awake: this.wake(dt) }); shot.az = az; shot.el = el; shot.dist = dist; shot.target = aim; shot.shift = shift;
    if (run.board) {
      if (flat !== this.flat) { this.flat = flat; run.board.onFlat(flat); if (flat) run.board.el.style.transform = ""; }
      if (!flat) run.board.el.style.transform = `translateY(${(-run.el.getBoundingClientRect().top).toFixed(2)}px) ${stage.boardMatrix(run.board.w, run.board.h)}`;
    }
    if (!this.shown) { this.shown = true; this.onShown?.(); }
  }
  private reach: Solved | null = null;
  get stats() { return this.stage?.stats; }
}

export const director = new Director();
