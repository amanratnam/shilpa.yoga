import type { FootCue, HandCue, Pose, V3 } from "./rig";

/**
 * The pose library. Each entry is written the way it would be cued in class:
 * where hands and feet are, where knees and elbows point, how the spine moves.
 * Metres in mat space; she is 1.67 m tall and faces +Z at rest.
 *
 * Long poses run along the mat with the head towards +Z. Wide-legged standing
 * poses are square to +X, front foot towards +Z.
 */
const DOWN: V3 = [0, -1, 0], UP: V3 = [0, 1, 0];

/** Face up, her left is towards -X. */
const supine = (p: Pose): Pose => ({ ...p, handL: p.handR, handR: p.handL, footL: p.footR, footR: p.footL });
/** Mirrors a left-side cue to the right. */
const mx = (v: V3): V3 => [-v[0], v[1], v[2]];
const handsBoth = (l: HandCue): { handL: HandCue; handR: HandCue } => ({
  handL: l,
  handR: { ...l, at: mx(l.at), elbow: mx(l.elbow), palm: mx(l.palm), fingers: mx(l.fingers) },
});
const feetBoth = (l: FootCue): { footL: FootCue; footR: FootCue } => ({
  footL: l,
  footR: { ...l, at: mx(l.at), knee: mx(l.knee), toes: mx(l.toes), sole: l.sole && mx(l.sole) },
});

const REST_CURL = [0.15, 0.16, 0.2, 0.24, 0.28] as const;
/** Weight spread through a flat, wide hand. */
const PRESS = [-0.25, -0.16, -0.17, -0.17, -0.16] as const;
/** Thumb and first finger touch; the others stay long. */
const GYAN = [0.55, 0.62, 0.16, 0.13, 0.12] as const;

/** Palms together at the breastbone. */
export const NAMASTE = handsBoth({ in: "chest", at: [0.004, -0.035, 0.2], elbow: [1, -0.32, -0.05], palm: [-1, 0, 0], fingers: [0, 0.96, 0.28] });
const PLANTED = handsBoth({ at: [0.175, 0.026, 0.5], elbow: [0.45, 0.1, -1], palm: DOWN, fingers: [0.06, 0, 1], curl: PRESS });
const standing = feetBoth({ at: [0.085, 0, 0.115], knee: [0.06, 0, 1], toes: [0.04, 0, 1] });

export const poses = {
  /** Mountain. */
  tadasana: {
    hips: [0, 0.886, 0], up: UP, front: [0, 0, 1], spine: [-2, 0, 0],
    ...handsBoth({ at: [0.262, 0.845, 0.035], elbow: [0.35, 0, -1], palm: [-0.96, 0, 0.25], fingers: [0.03, -1, 0.1], curl: REST_CURL }),
    ...standing,
  },
  /** Mountain, hands at the heart. */
  pranamasana: { hips: [0, 0.886, 0], up: UP, front: [0, 0, 1], spine: [-2, 0, 0], neck: [6, 0, 0], ...NAMASTE, ...standing },
  /** Arms overhead, a small lift through the chest. */
  urdhvaHastasana: {
    hips: [0, 0.884, 0.02], up: [0, 1, -0.03], front: [0, 0.03, 1], spine: [-14, 0, 0], neck: [-14, 0, 0],
    ...handsBoth({ at: [0.1, 1.83, -0.09], elbow: [1, 0, 0.35], palm: [-1, 0, 0], fingers: [-0.03, 1, -0.12] }),
    ...standing,
  },
  /** Standing forward fold. */
  uttanasana: {
    hips: [0, 0.868, -0.075], up: [0, -0.42, 0.91], front: [0, -0.91, -0.42], spine: [62, 0, 0], neck: [12, 0, 0],
    ...handsBoth({ at: [0.2, 0.026, 0.16], elbow: [0.7, 0.2, -0.8], palm: DOWN, fingers: [0.05, 0, 1], curl: PRESS }),
    ...standing,
  },
  /** Half lift: a long, flat back. */
  ardhaUttanasana: {
    hips: [0, 0.872, -0.07], up: [0, 0.2, 0.98], front: [0, -0.98, 0.2], spine: [-4, 0, 0], neck: [-14, 0, 0],
    ...handsBoth({ at: [0.12, 0.475, 0.1], elbow: [1, 0.1, 0.1], palm: [-0.35, 0, -1], fingers: [-0.05, -1, 0.05], curl: [0.1, 0.1, 0.1, 0.12, 0.14] }),
    ...standing,
  },
  /** Plank: one line from crown to heels, shoulders over wrists. */
  phalakasana: {
    hips: [0, 0.385, 0.05], up: [0, 0.245, 0.97], front: [0, -0.97, 0.245], spine: [2, 0, 0], neck: [-6, 0, 0],
    ...PLANTED,
    ...feetBoth({ at: [0.085, 0, -0.775], knee: [0, -1, 0.1], toes: [0, 0, 1], heel: 74 }),
  },
  /** Four-limbed staff: elbows hug the ribs, upper arms level. */
  chaturanga: {
    hips: [0, 0.245, 0.09], up: [0, 0.05, 1], front: [0, -1, 0.05], spine: [-1, 0, 0], neck: [-12, 0, 0],
    ...handsBoth({ at: [0.175, 0.026, 0.5], elbow: [0.16, 0.55, -1], palm: DOWN, fingers: [0.06, 0, 1], curl: PRESS }),
    ...feetBoth({ at: [0.085, 0, -0.745], knee: [0, -1, 0.1], toes: [0, 0, 1], heel: 68 }),
  },
  /** Upward-facing dog: only hands and tops of the feet touch the mat. */
  urdhvaMukha: {
    hips: [0, 0.16, 0.245], up: [0, 0.4, 0.92], front: [0, -0.92, 0.4], spine: [-46, 0, 0], neck: [-16, 0, 0],
    ...handsBoth({ at: [0.185, 0.026, 0.5], elbow: [0.3, 0, -1], palm: DOWN, fingers: [0.06, 0, 1], curl: PRESS }),
    ...feetBoth({ at: [0.085, 0.046, -0.68], knee: [0, -1, 0], toes: [0, -0.1, -1], sole: [0, 1, -0.1] }),
  },
  /** Downward-facing dog. */
  adhoMukha: {
    hips: [0, 0.712, -0.175], up: [0, -0.7, 0.714], front: [0, -0.714, -0.7], spine: [-3, 0, 0], neck: [6, 0, 0],
    ...handsBoth({ at: [0.175, 0.026, 0.5], elbow: [1, 0.25, -0.1], palm: DOWN, fingers: [0.05, 0, 1], curl: PRESS }),
    ...feetBoth({ at: [0.09, 0, -0.61], knee: [0.05, 0, 1], toes: [0.02, 0, 1], heel: 9 }),
  },
  /** Low lunge, right foot forward, arms lifted. */
  anjaneyasana: {
    hips: [0, 0.44, 0.03], up: [0, 1, 0.02], front: [0, -0.02, 1], spine: [-20, 0, 0], neck: [-10, 0, 0],
    ...handsBoth({ at: [0.1, 1.33, -0.1], elbow: [1, 0, 0.35], palm: [-1, 0, 0], fingers: [-0.03, 1, -0.16] }),
    footR: { at: [-0.1, 0, 0.5], knee: [-0.05, 0.4, 1], toes: [0, 0, 1] },
    footL: { at: [0.1, 0.048, -0.815], knee: [0, -1, 0.35], toes: [0, -0.05, -1], sole: [0, 1, -0.05] },
  },
  /** Low lunge with both hands down: the step back and the step through. */
  ashwa: {
    hips: [0, 0.375, 0.035], up: [0, 0.36, 0.93], front: [0, -0.93, 0.36], spine: [12, 0, 0], neck: [-26, 0, 0],
    ...PLANTED,
    footL: { at: [0.085, 0, 0.455], knee: [0.1, 0.5, 1], toes: [0.04, 0, 1] },
    footR: { at: [-0.085, 0, -0.775], knee: [0, -1, 0.2], toes: [0, 0, 1], heel: 62 },
  },
  /** The same lunge with the other leg back. */
  ashwaR: {
    hips: [0, 0.375, 0.035], up: [0, 0.36, 0.93], front: [0, -0.93, 0.36], spine: [12, 0, 0], neck: [-26, 0, 0],
    ...PLANTED,
    footR: { at: [-0.085, 0, 0.455], knee: [-0.1, 0.5, 1], toes: [-0.04, 0, 1] },
    footL: { at: [0.085, 0, -0.775], knee: [0, -1, 0.2], toes: [0, 0, 1], heel: 62 },
  },
  /** Warrior II, right knee over the ankle, gaze past the front hand. */
  virabhadrasana2: {
    hips: [0, 0.56, 0.02], up: UP, front: [1, 0, 0], spine: [-1, 0, 0], neck: [0, 0, -72],
    handR: { at: [0.02, 1.005, 0.675], elbow: [-0.55, -0.8, 0], palm: DOWN, fingers: [0, 0, 1] },
    handL: { at: [0.02, 1.005, -0.635], elbow: [-0.55, -0.8, 0], palm: DOWN, fingers: [0, 0, -1] },
    footR: { at: [0, 0, 0.6], knee: [0.12, 0.5, 1], toes: [0, 0, 1] },
    footL: { at: [0.11, 0, -0.7], knee: [1, 0.1, 0.1], toes: [0.97, 0, 0.24] },
  },
  /** Triangle, lower hand on a block, chest open to the side. */
  trikonasana: {
    hips: [0, 0.752, -0.05], up: [0, 0.3, 0.954], front: [1, 0, 0], spine: [0, -6, 0], neck: [0, 0, 58],
    handR: { at: [0.07, 0.236, 0.44], elbow: [-1, 0, 0.1], palm: DOWN, fingers: [0.5, 0, 0.86] },
    handL: { at: [0.0, 1.47, 0.28], elbow: [-1, 0, -0.1], palm: [1, 0, 0], fingers: [0, 1, 0] },
    footR: { at: [0, 0, 0.545], knee: [0.12, 0.2, 1], toes: [0, 0, 1] },
    footL: { at: [0.11, 0, -0.43], knee: [1, 0.1, 0.1], toes: [0.95, 0, 0.3] },
  },
  /** Tree: right sole pressed high into the left inner thigh. */
  vrksasana: {
    hips: [-0.035, 0.884, 0], up: [0.02, 1, 0], front: [0, 0, 1], spine: [-3, 1, 0], neck: [-2, 0, 0],
    ...handsBoth({ at: [0.006, 1.8, 0.015], elbow: [1, 0, 0.25], palm: [-1, 0, 0], fingers: [0, 1, 0] }),
    footL: { at: [0.045, 0, 0.115], knee: [0.05, 0, 1], toes: [0.03, 0, 1] },
    footR: { at: [-0.012, 0.565, 0.035], knee: [-1, 0.02, 0.22], toes: [0.12, -1, 0.1], sole: [1, 0.1, 0] },
  },
  /** Tree with the hands at the heart. */
  vrksasanaHeart: {
    hips: [-0.035, 0.884, 0], up: [0.02, 1, 0], front: [0, 0, 1], spine: [-2, 1, 0], neck: [0, 0, 0],
    ...NAMASTE,
    footL: { at: [0.045, 0, 0.115], knee: [0.05, 0, 1], toes: [0.03, 0, 1] },
    footR: { at: [-0.012, 0.565, 0.035], knee: [-1, 0.02, 0.22], toes: [0.12, -1, 0.1], sole: [1, 0.1, 0] },
  },
  /** Dancer: right foot caught behind, left arm reaching forward. */
  natarajasana: {
    hips: [-0.03, 0.876, -0.03], up: [0, 0.78, 0.62], front: [0, -0.62, 0.78], spine: [-40, 0, 0], neck: [-6, 0, 0],
    handL: { at: [0.13, 1.4, 0.56], elbow: [0.8, -0.6, 0], palm: [-0.2, -1, 0.2], fingers: [0, 0.32, 0.95] },
    handR: { at: [-0.115, 1.17, -0.42], elbow: [-1, -0.2, 0.2], palm: [0.5, 0.1, -0.85], fingers: [0.55, 0.8, 0.2], curl: [0.4, 0.5, 0.5, 0.5, 0.5] },
    footL: { at: [0.045, 0, 0.115], knee: [0.05, 0, 1], toes: [0.03, 0, 1] },
    footR: { at: [-0.09, 1.26, -0.45], knee: [-0.12, -0.75, -1], toes: [0.05, 0.85, -0.5], sole: [0, 0.5, 0.85] },
  },
  /** Garland: a deep squat, elbows easing the knees apart. */
  malasana: {
    hips: [0, 0.215, -0.12], up: [0, 0.985, 0.17], front: [0, -0.17, 0.985], spine: [6, 0, 0], neck: [-4, 0, 0],
    ...handsBoth({ in: "chest", at: [0.004, -0.05, 0.215], elbow: [1, -0.62, 0.1], palm: [-1, 0, 0], fingers: [0, 0.9, 0.42] }),
    ...feetBoth({ at: [0.24, 0, 0.1], knee: [0.75, 0.75, 0.75], toes: [0.55, 0, 0.84] }),
  },
  /** Easy seat, hands resting on the knees. */
  sukhasana: {
    lids: 1, hips: [0, 0.1, 0], up: [0, 1, 0.03], front: [0, -0.03, 1], spine: [2, 0, 0], neck: [0, 0, 0],
    ...handsBoth({ at: [0.315, 0.245, 0.255], elbow: [0.7, -0.6, -0.5], palm: [0.05, 0.97, 0.1], fingers: [0.4, -0.12, 0.9], curl: GYAN }),
    footL: { at: [-0.15, 0.046, 0.305], knee: [1, 0.24, 0.5], toes: [-0.94, 0.05, 0.1], sole: [-0.1, -0.45, -0.88] },
    footR: { at: [0.15, 0.046, 0.375], knee: [-1, 0.24, 0.6], toes: [0.94, 0.05, 0.05], sole: [0.05, -0.4, -0.9] },
  },
  /** Easy seat, hands at the heart. */
  sukhasanaHeart: {
    lids: 1, hips: [0, 0.1, 0], up: [0, 1, 0.03], front: [0, -0.03, 1], spine: [2, 0, 0], neck: [7, 0, 0],
    ...NAMASTE,
    footL: { at: [-0.15, 0.046, 0.305], knee: [1, 0.24, 0.5], toes: [-0.94, 0.05, 0.1], sole: [-0.1, -0.45, -0.88] },
    footR: { at: [0.15, 0.046, 0.375], knee: [-1, 0.24, 0.6], toes: [0.94, 0.05, 0.05], sole: [0.05, -0.4, -0.9] },
  },
  /** Easy seat with the arms swept overhead. */
  sukhasanaReach: {
    hips: [0, 0.1, 0], up: [0, 1, 0], front: [0, 0, 1], spine: [-8, 0, 0], neck: [-12, 0, 0],
    ...handsBoth({ at: [0.05, 1.05, 0.0], elbow: [1, 0, 0.3], palm: [-1, 0, 0], fingers: [-0.05, 1, 0] }),
    footL: { at: [-0.15, 0.046, 0.305], knee: [1, 0.24, 0.5], toes: [-0.94, 0.05, 0.1], sole: [-0.1, -0.45, -0.88] },
    footR: { at: [0.15, 0.046, 0.375], knee: [-1, 0.24, 0.6], toes: [0.94, 0.05, 0.05], sole: [0.05, -0.4, -0.9] },
  },
  /** Boat: shins level with the eyes, chest lifted. */
  navasana: {
    hips: [0, 0.09, -0.1], up: [0, 0.8, -0.6], front: [0, 0.6, 0.8], spine: [4, 0, 0], neck: [22, 0, 0],
    ...handsBoth({ at: [0.19, 0.42, 0.11], elbow: [0.6, -0.8, 0], palm: [-1, 0, 0], fingers: [0, 0.08, 1] }),
    ...feetBoth({ at: [0.06, 0.715, 0.6], knee: [0, 0.75, -0.6], toes: [0, 0.9, 0.42], sole: [0, -0.42, 0.9] }),
  },
  /** Seated forward fold. */
  paschimottanasana: {
    lids: 1, hips: [0, 0.092, -0.36], up: [0, 0.72, 0.69], front: [0, -0.69, 0.72], spine: [46, 0, 0], neck: [10, 0, 0],
    ...handsBoth({ at: [0.085, 0.13, 0.46], elbow: [1, -0.3, -0.2], palm: [-0.7, 0.05, -0.7], fingers: [-0.55, 0.1, 0.8], curl: [0.3, 0.4, 0.4, 0.4, 0.4] }),
    ...feetBoth({ at: [0.07, 0.17, 0.5], knee: [0, 1, 0.1], toes: [0.03, 1, 0.02], sole: [0, 0, 1] }),
  },
  /** Child's pose, arms long. */
  balasana: {
    lids: 1, hips: [0, 0.225, -0.43], up: [0, 0.4, 0.92], front: [0, -0.92, 0.4], spine: [37, 0, 0], neck: [-2, 0, 0],
    ...handsBoth({ at: [0.165, 0.026, 0.45], elbow: [1, 0.15, 0], palm: DOWN, fingers: [0.02, 0, 1], curl: PRESS }),
    ...feetBoth({ at: [0.075, 0.046, -0.64], knee: [0.45, 0.35, 1], toes: [-0.06, 0, -1], sole: [0, 1, 0] }),
  },
  /** Bridge. */
  setuBandha: supine({
    hips: [0, 0.385, 0], up: [0, -0.86, 0.51], front: [0, 0.51, 0.86], spine: [30, 0, 0], neck: [34, 0, 0],
    ...handsBoth({ at: [0.19, 0.02, -0.02], elbow: [1, 0.1, 0.3], palm: DOWN, fingers: [0, 0, -1] }),
    ...feetBoth({ at: [0.1, 0, -0.5], knee: [0, 1, -0.5], toes: [0, 0, -1] }),
  }),
  /** Final rest. */
  savasana: supine({
    hips: [0, 0.112, 0], up: [0, 0, 1], front: UP, spine: [0, 0, 0], neck: [4, 0, 0], lids: 1,
    ...handsBoth({ at: [0.33, 0.035, 0.09], elbow: [0.6, -0.3, 0.5], palm: [0.15, 0.97, 0], fingers: [0.32, 0.02, -0.95], curl: [0.22, 0.26, 0.3, 0.32, 0.34] }),
    ...feetBoth({ at: [0.225, 0.13, -0.875], knee: [0.45, 1, 0], toes: [0.62, 0.78, -0.1], sole: [0, -0.12, -0.99] }),
  }),
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof poses;

/** The same pose, moved along the mat. */
export function along(p: Pose, dz: number): Pose {
  const m = (v: V3): V3 => [v[0], v[1], v[2] + dz];
  const h = (c: HandCue): HandCue => (c.in && c.in !== "world" ? c : { ...c, at: m(c.at) });
  return { ...p, hips: m(p.hips), handL: h(p.handL), handR: h(p.handR), footL: { ...p.footL, at: m(p.footL.at) }, footR: { ...p.footR, at: m(p.footR.at) } };
}

/** The same pose, turned on the spot (degrees, towards her left). */
export function turned(p: Pose, deg: number): Pose {
  const c = Math.cos((deg * Math.PI) / 180), k = Math.sin((deg * Math.PI) / 180), m = (v: V3): V3 => [v[0] * c + v[2] * k, v[1], v[2] * c - v[0] * k];
  const h = (q: HandCue): HandCue => (q.in && q.in !== "world" ? q : { ...q, at: m(q.at), elbow: m(q.elbow), palm: m(q.palm), fingers: m(q.fingers) });
  const f = (q: FootCue): FootCue => ({ ...q, at: m(q.at), knee: m(q.knee), toes: m(q.toes), sole: q.sole && m(q.sole) });
  return { ...p, hips: m(p.hips), up: m(p.up), front: m(p.front), handL: h(p.handL), handR: h(p.handR), footL: f(p.footL), footR: f(p.footR) };
}
