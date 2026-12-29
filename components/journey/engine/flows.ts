import { along, poses as P, turned } from "./poses";
import type { Pose } from "./rig";
import type { Shot } from "./stage";

export type Breath = "in" | "out" | "hold";
/** One beat of a flow: a pose, how it is framed, and what it is called. */
export type Beat = {
  /** How much scroll this beat gets, relative to the others. */
  span: number;
  pose: Pose;
  /** Share of the span the pose is held before moving on. */
  hold?: number;
  shot?: Partial<Shot>;
  /** Shown on the pose card. */
  name?: string;
  sanskrit?: string;
  breath?: Breath;
  /** Which chapter of text is on screen; carries forward until it changes. */
  chapter?: number;
};
export type Flow = { beats: Beat[] };

/** Turned to greet whoever is watching. */
const greet = (p: Pose, turn = 24): Pose => ({ ...p, neck: [(p.neck?.[0] ?? 0) - 2, 0, turn], lids: 0.12 });
/** Standing at the front of the mat, so folding puts the hands where plank needs them. */
const front = (p: Pose) => along(p, 0.34);

/** Surya Namaskar, one breath to each movement. */
const suryaNamaskar = (from: Partial<Shot>, to: Partial<Shot>, chapter: number): Beat[] => {
  const m = (t: number, o: Partial<Shot> = {}): Partial<Shot> => {
    const l = (a?: number, b?: number) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * t;
    return { az: l(from.az, to.az), el: l(from.el, to.el), dist: l(from.dist, to.dist), shift: [0.32, 0], sky: l(from.sky, to.sky), target: [0, l(from.target?.[1], to.target?.[1]), l(from.target?.[2], to.target?.[2])], ...o };
  };
  return [
    { span: 0.8, pose: front(P.pranamasana), breath: "out", name: "Prayer pose", sanskrit: "Pranamasana", shot: m(0, { target: [0, 0.85, 0.2] }), chapter },
    { span: 1, pose: front(P.urdhvaHastasana), breath: "in", name: "Arms up", sanskrit: "Urdhva Hastasana", shot: m(0.1, { target: [0, 0.95, 0.2] }) },
    { span: 1, pose: front(P.uttanasana), breath: "out", name: "Forward fold", sanskrit: "Uttanasana", shot: m(0.25) },
    { span: 1, pose: P.ashwa, breath: "in", name: "Low lunge", sanskrit: "Ashwa Sanchalanasana", shot: m(0.38) },
    { span: 1, pose: P.phalakasana, breath: "hold", name: "Plank", sanskrit: "Phalakasana", shot: m(0.5) },
    { span: 1, pose: P.chaturanga, breath: "out", name: "Low plank", sanskrit: "Chaturanga Dandasana", shot: m(0.58) },
    { span: 1, pose: P.urdhvaMukha, breath: "in", name: "Upward dog", sanskrit: "Urdhva Mukha Svanasana", shot: m(0.7) },
    { span: 1.5, hold: 0.5, pose: P.adhoMukha, breath: "out", name: "Downward dog", sanskrit: "Adho Mukha Svanasana", shot: m(0.82) },
    { span: 0.9, pose: P.ashwaR, breath: "in", name: "Low lunge", sanskrit: "Ashwa Sanchalanasana", shot: m(0.9) },
    { span: 0.9, pose: front(P.uttanasana), breath: "out", name: "Forward fold", sanskrit: "Uttanasana", shot: m(0.95) },
    { span: 1, pose: front(P.urdhvaHastasana), breath: "in", name: "Arms up", sanskrit: "Urdhva Hastasana", shot: m(1, { target: [0, 0.95, 0.15] }) },
  ];
};

export const flows = {
  /** Home, first run: arriving before dawn, then the sun salutation raises the sun. */
  arrive: {
    beats: [
      { span: 1.1, hold: 0.55, pose: turned({ ...P.sukhasana, neck: [5, 0, 2] }, 12), name: "Easy seat", sanskrit: "Sukhasana", chapter: 0, shot: { az: 24, el: 4, dist: 4.1, target: [0, 0.62, 0], shift: [0.44, 0], sky: 3, props: { lamps: 1, bowl: 1 } } },
      { span: 0.8, pose: P.sukhasanaReach, breath: "in", name: "Seated reach", sanskrit: "Urdhva Hasta Sukhasana", chapter: 0, shot: { az: 42, el: 6, dist: 4.9, target: [0, 0.7, 0], shift: [0.4, 0], sky: 2.75, props: { lamps: 1, bowl: 1 } } },
      ...suryaNamaskar({ az: 48, el: 7, dist: 5.6, sky: 2.45, target: [0, 0.75, 0.1] }, { az: 74, el: 6, dist: 5.1, sky: 1.35, target: [0, 0.55, -0.05] }, 1),
      { span: 1.9, hold: 0.6, pose: P.virabhadrasana2, breath: "hold", name: "Warrior two", sanskrit: "Virabhadrasana II", chapter: 2, shot: { az: 82, el: 3, dist: 5.4, target: [0, 0.72, 0], shift: [0.34, 0], sky: 1.0 } },
      { span: 1.7, hold: 0.6, pose: front(P.vrksasana), breath: "hold", name: "Tree", sanskrit: "Vrksasana", chapter: 2, shot: { az: 24, el: 2, dist: 6.0, target: [0, 0.95, 0.2], shift: [0.34, 0], sky: 0.9 } },
      { span: 0.3, pose: front(P.vrksasanaHeart), breath: "out", name: "Tree", sanskrit: "Vrksasana", chapter: 2, shot: { az: 18, el: 4, dist: 8.2, target: [0, 1.0, 0.1], shift: [0.34, 0], sky: 0.8 } },
    ],
  },
  /** Home, second run: precision, heat, then letting go into dusk. */
  deepen: {
    beats: [
      { span: 0.5, pose: P.tadasana, breath: "in", name: "Mountain", sanskrit: "Tadasana", chapter: 0, shot: { az: 78, el: 5, dist: 7.6, target: [0, 0.9, 0], shift: [0.34, 0], sky: 0.7 } },
      { span: 2, hold: 0.62, pose: P.trikonasana, breath: "hold", name: "Triangle", sanskrit: "Utthita Trikonasana", chapter: 0, shot: { az: 80, el: 3, dist: 5.9, target: [0, 0.84, 0.05], shift: [0.34, 0], sky: 0.8, lines: 1, props: { block: 1 } } },
      { span: 1.9, hold: 0.6, pose: P.navasana, breath: "hold", name: "Boat", sanskrit: "Navasana", chapter: 1, shot: { az: 66, el: 5, dist: 4.3, target: [0, 0.42, 0.05], shift: [0.34, 0], sky: 1.35 } },
      { span: 1.3, hold: 0.45, pose: P.paschimottanasana, breath: "out", name: "Seated fold", sanskrit: "Paschimottanasana", chapter: 2, shot: { az: 62, el: 9, dist: 4.1, target: [0, 0.32, 0], shift: [0.34, 0], sky: 1.9, props: { bolster: 0 } } },
      { span: 1.6, hold: 0.6, pose: P.balasana, breath: "out", name: "Child's pose", sanskrit: "Balasana", chapter: 2, shot: { az: 50, el: 12, dist: 4.2, target: [0, 0.25, -0.05], shift: [0.34, 0], sky: 2.25, props: { lamps: 1 } } },
      { span: 0.3, pose: P.balasana, breath: "out", name: "Child's pose", sanskrit: "Balasana", chapter: 2, shot: { az: 44, el: 14, dist: 6.4, target: [0, 0.6, 0], shift: [0.34, 0], sky: 2.4, props: { lamps: 1 } } },
    ],
  },
  /** Home, last run: rest, then a bow. */
  rest: {
    beats: [
      { span: 1.4, hold: 0.55, pose: P.savasana, breath: "out", name: "Final rest", sanskrit: "Savasana", chapter: 0, shot: { az: 58, el: 17, dist: 4.4, target: [0, 0.2, -0.05], shift: [0, -0.22], sky: 2.85, props: { lamps: 1, bowl: 1 } } },
      { span: 1.2, hold: 0.4, pose: P.sukhasanaHeart, breath: "in", name: "Namaste", sanskrit: "Anjali Mudra", chapter: 1, shot: { az: 24, el: 4, dist: 5.4, target: [0, 0.6, 0], shift: [0, -0.3], sky: 3, props: { lamps: 1, bowl: 1 } } },
    ],
  },
  about: {
    beats: [
      { span: 1.2, hold: 0.5, pose: greet(P.sukhasanaHeart), name: "Namaste", sanskrit: "Anjali Mudra", chapter: 0, shot: { az: 26, el: 3, dist: 4.3, target: [0, 0.62, 0], shift: [0.42, 0], sky: 2.97, props: { lamps: 1 } } },
      { span: 1.8, hold: 0.55, pose: P.trikonasana, breath: "hold", name: "Triangle", sanskrit: "Utthita Trikonasana", chapter: 1, shot: { az: 80, el: 3, dist: 5.9, target: [0, 0.84, 0.05], shift: [0.34, 0], sky: 1.5, lines: 1, props: { block: 1 } } },
      { span: 1.6, hold: 0.55, pose: P.urdhvaHastasana, breath: "in", name: "Arms up", sanskrit: "Urdhva Hastasana", chapter: 2, shot: { az: 36, el: 1, dist: 5.6, target: [0, 1.0, 0], shift: [0.36, 0], sky: 1.0 } },
      { span: 1.6, hold: 0.6, pose: P.natarajasana, breath: "hold", name: "Dancer", sanskrit: "Natarajasana", chapter: 3, shot: { az: 74, el: 2, dist: 5.6, target: [0, 0.95, 0], shift: [0.34, 0], sky: 0.7 } },
    ],
  },
  classes: {
    beats: [
      { span: 1.2, hold: 0.5, pose: P.anjaneyasana, breath: "in", name: "Crescent lunge", sanskrit: "Anjaneyasana", chapter: 0, shot: { az: 62, el: 2, dist: 5.2, target: [0, 0.72, -0.1], shift: [0.42, 0], sky: 2.97 } },
      { span: 1.6, hold: 0.55, pose: P.virabhadrasana2, breath: "hold", name: "Warrior two", sanskrit: "Virabhadrasana II", chapter: 1, shot: { az: 74, el: 4, dist: 5.6, target: [0, 0.7, 0.1], shift: [0.38, 0], sky: 1.2, props: { laptop: 1 } } },
      { span: 1.6, hold: 0.55, pose: P.malasana, breath: "out", name: "Garland", sanskrit: "Malasana", chapter: 2, shot: { az: 32, el: 4, dist: 3.9, target: [0, 0.5, 0], shift: [0.4, 0], sky: 2.2, props: { block: 0, lamps: 1 } } },
    ],
  },
  online: {
    beats: [
      { span: 1.2, hold: 0.5, pose: greet(P.sukhasana), name: "Easy seat", sanskrit: "Sukhasana", chapter: 0, shot: { az: 48, el: 7, dist: 4.6, target: [0, 0.5, 0.2], shift: [0.4, 0], sky: 2.97, props: { laptop: 1, lamps: 1 } } },
      { span: 1.1, hold: 0.45, pose: P.sukhasanaReach, breath: "in", name: "Seated reach", sanskrit: "Urdhva Hasta Sukhasana", chapter: 1, shot: { az: 56, el: 6, dist: 4.5, target: [0, 0.6, 0.15], shift: [0.38, 0], sky: 2.1, props: { laptop: 1 } } },
      { span: 1.3, hold: 0.45, pose: P.adhoMukha, breath: "out", name: "Downward dog", sanskrit: "Adho Mukha Svanasana", chapter: 2, shot: { az: 74, el: 5, dist: 5.0, target: [0, 0.45, 0.1], shift: [0.38, 0], sky: 1.4, props: { laptop: 1 } } },
      { span: 1.2, hold: 0.45, pose: P.virabhadrasana2, breath: "hold", name: "Warrior two", sanskrit: "Virabhadrasana II", chapter: 2, shot: { az: 80, el: 3, dist: 5.6, target: [0, 0.7, 0.1], shift: [0.36, 0], sky: 1.0, props: { laptop: 1 } } },
      { span: 1.3, hold: 0.55, pose: P.sukhasanaHeart, breath: "out", name: "Namaste", sanskrit: "Anjali Mudra", chapter: 3, shot: { az: 36, el: 5, dist: 4.2, target: [0, 0.55, 0.15], shift: [0.4, 0], sky: 0.6, props: { laptop: 1 } } },
    ],
  },
  personal: {
    beats: [
      { span: 1.2, hold: 0.5, pose: greet(P.malasana), name: "Garland", sanskrit: "Malasana", chapter: 0, shot: { az: 32, el: 3, dist: 3.9, target: [0, 0.5, 0], shift: [0.42, 0], sky: 2.97, props: { lamps: 1 } } },
      { span: 1.4, hold: 0.55, pose: P.tadasana, breath: "in", name: "Mountain", sanskrit: "Tadasana", chapter: 1, shot: { az: 20, el: 2, dist: 5.2, target: [0, 0.88, 0], shift: [0.4, 0], sky: 1.7, lines: 1 } },
      { span: 1.6, hold: 0.55, pose: P.trikonasana, breath: "hold", name: "Triangle", sanskrit: "Utthita Trikonasana", chapter: 2, shot: { az: 80, el: 3, dist: 5.9, target: [0, 0.84, 0.05], shift: [0.36, 0], sky: 1.1, props: { block: 1 } } },
      { span: 1.4, hold: 0.6, pose: P.vrksasana, breath: "hold", name: "Tree", sanskrit: "Vrksasana", chapter: 3, shot: { az: 26, el: 1, dist: 5.8, target: [0, 0.96, 0], shift: [0.38, 0], sky: 0.7 } },
    ],
  },
  journal: {
    beats: [
      { span: 1, hold: 0.4, pose: greet(P.sukhasana), name: "Easy seat", sanskrit: "Sukhasana", chapter: 0, shot: { az: 30, el: 5, dist: 4.4, target: [0, 0.58, 0], shift: [0.46, 0], sky: 1.75, props: { bowl: 1 } } },
      { span: 1, pose: P.sukhasanaHeart, breath: "in", name: "Namaste", sanskrit: "Anjali Mudra", chapter: 0, shot: { az: 40, el: 9, dist: 5.2, target: [0, 0.7, 0], shift: [0.4, 0], sky: 1.2, props: { bowl: 1 } } },
    ],
  },
  /** Contact is driven by the form, not by scrolling: one beat per question. */
  contact: {
    beats: [
      { span: 1, pose: turned(greet(P.pranamasana, 4), 20), name: "Hello", shot: { az: 25, el: 2, dist: 5.4, target: [0, 1.0, 0], shift: [0.4, -0.085], sky: 2.97, props: { lamps: 1, scroll: 1 } } },
      { span: 1, pose: turned(greet(P.sukhasana, 2), 18), name: "Reach you", shot: { az: 27, el: 3, dist: 5.2, target: [0, 0.92, 0], shift: [0.42, -0.085], sky: 2.55, props: { lamps: 1, scroll: 1 } } },
      { span: 1, pose: turned(P.virabhadrasana2, -58), name: "Online", shot: { az: 23, el: 3, dist: 5.6, target: [0, 1.0, 0], shift: [0.42, -0.085], sky: 1.75, props: { scroll: 1 } } },
      { span: 1, pose: turned(P.malasana, 14), name: "Personal", shot: { az: 28, el: 3, dist: 5.2, target: [0, 0.94, 0], shift: [0.42, -0.085], sky: 1.75, props: { scroll: 1 } } },
      { span: 1, pose: turned(P.vrksasana, 12), name: "Something else", shot: { az: 24, el: 2, dist: 5.8, target: [0, 1.06, 0], shift: [0.4, -0.085], sky: 1.75, props: { scroll: 1 } } },
      { span: 1, pose: turned(P.sukhasanaHeart, 18), name: "Your body", shot: { az: 28, el: 4, dist: 5.2, target: [0, 0.92, 0], shift: [0.42, -0.085], sky: 1.0, props: { scroll: 1 } } },
      { span: 1, pose: turned({ ...P.pranamasana, hips: [0, 0.876, -0.05], up: [0, 0.9, 0.44], front: [0, -0.44, 0.9], neck: [16, 0, 0], lids: 1 }, 22), name: "Thank you", shot: { az: 24, el: 2, dist: 5.4, target: [0, 1.0, 0], shift: [0.4, -0.085], sky: 0.15, props: { scroll: 1 } } },
    ],
  },
  offer: {
    beats: [
      { span: 1, hold: 0.4, pose: greet(P.vrksasana), name: "Tree", sanskrit: "Vrksasana", chapter: 0, shot: { az: 28, el: 2, dist: 7.0, target: [0, 1.05, 0], shift: [-0.02, 0], sky: 2.9, props: { lamps: 1 } } },
      { span: 1, pose: P.urdhvaHastasana, breath: "in", name: "Arms up", sanskrit: "Urdhva Hastasana", chapter: 0, shot: { az: 40, el: 6, dist: 7.6, target: [0, 1.0, 0], shift: [-0.02, 0], sky: 2.7, props: { lamps: 1 } } },
    ],
  },
  lost: {
    beats: [
      { span: 1, hold: 0.4, pose: P.balasana, name: "Child's pose", sanskrit: "Balasana", chapter: 0, shot: { az: 46, el: 8, dist: 4.6, target: [0, 0.4, 0], shift: [0.36, -0.1], sky: 2.7, props: { lamps: 1 } } },
      { span: 1, pose: P.balasana, chapter: 0, shot: { az: 52, el: 10, dist: 4.8, target: [0, 0.4, 0], shift: [0.36, -0.1], sky: 2.6, props: { lamps: 1 } } },
    ],
  },
} satisfies Record<string, Flow>;
export type FlowName = keyof typeof flows;

export const BASE: Shot = { az: 45, el: 5, dist: 5.4, target: [0, 0.7, 0], shift: [0, 0], sky: 1, mat: 1, lines: 0, props: {} };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export type Cue = { beat: number; count: number; name: string; sanskrit: string; breath: Breath; chapter: number; within: number };
export const shotOf = (b: Beat): Shot => ({ ...BASE, ...b.shot });
/** Framing between two shots; props and guide lines follow the pose instead. */
export function blendShot(S: Shot, N: Shot, c: number, t: number, o: Shot) {
  for (const k of ["az", "el", "dist", "sky", "mat"] as const) o[k] = lerp(S[k], N[k], c);
  o.target = [0, 1, 2].map((k) => lerp(S.target[k], N.target[k], c)) as Shot["target"];
  o.shift = [lerp(S.shift[0], N.shift[0], c), lerp(S.shift[1], N.shift[1], c)];
  o.lines = lerp(S.lines, N.lines, t < 0.5 ? t * 0.2 : 0.1 + (t - 0.5) * 1.8);
  o.props = {};
  for (const k of new Set([...Object.keys(S.props), ...Object.keys(N.props)]) as Set<keyof Shot["props"]>) o.props[k] = lerp(S.props[k] ?? 0, N.props[k] ?? 0, t);
}
/** Where a flow is at a given progress: which beats to blend, how far, and the framing. */
export function sample(flow: Flow, p: number, out: { a: number; b: number; t: number; shot: Shot }): Cue {
  const B = flow.beats, total = B.reduce((s, b) => s + b.span, 0) - B[B.length - 1].span * 0.5;
  let x = Math.min(1, Math.max(0, p)) * total, i = 0;
  while (i < B.length - 1 && x > B[i].span) x -= B[i++].span;
  const beat = B[i], next = Math.min(B.length - 1, i + 1), u = Math.min(1, x / beat.span), hold = beat.hold ?? 0.22;
  out.a = i; out.b = next; out.t = next === i ? 0 : ease(Math.max(0, (u - hold) / (1 - hold)));
  // The camera keeps drifting through a hold, so nothing ever looks frozen.
  const c = next === i ? 0 : u * u * (3 - 2 * u);
  blendShot(shotOf(beat), shotOf(B[next]), c, out.t, out.shot);
  // Name the pose she is mostly in.
  const now = out.t > 0.55 ? next : i, chapterOf = (n: number) => { for (let k = n; k >= 0; k--) if (B[k].chapter !== undefined) return B[k].chapter!; return 0; };
  return { beat: now, count: B.length, name: B[now].name ?? "", sanskrit: B[now].sanskrit ?? "", breath: B[now].breath ?? "in", chapter: chapterOf(out.t > 0.3 ? next : i), within: u };
}
