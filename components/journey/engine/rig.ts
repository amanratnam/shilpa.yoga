import { Matrix4, Object3D, Quaternion, Vector3 } from "three";

/**
 * The pose solver.
 *
 * A pose never lists joint angles. It says where the hands and feet are, which
 * way knees and elbows point, and how the spine curves — the way a teacher cues
 * it — and the solver works out every joint from that. Because blending happens
 * on those cues rather than on angles, a planted palm or foot stays planted all
 * the way through a transition.
 *
 * Mat space: +Y up, the mat runs along Z, and she faces +Z at rest. Metres.
 */
export type V3 = readonly [number, number, number];
type Space = "world" | "chest" | "head" | "pelvis";

export type HandCue = {
  /** Where the middle of the palm is. */
  at: V3;
  /** What `at` and the directions are measured from. Default "world". */
  in?: Space;
  /** The way the elbow points. */
  elbow: V3;
  /** The way the palm faces. */
  palm: V3;
  /** The way the fingers point. */
  fingers: V3;
  /** Finger shape: how far each finger curls, thumb to little finger, 0–1. */
  curl?: readonly [number, number, number, number, number];
};
export type FootCue = {
  /** Where the ball of the foot is, on the sole. */
  at: V3;
  /** The way the knee points. */
  knee: V3;
  /** The way the toes point. */
  toes: V3;
  /** The way the sole faces; straight down when planted. */
  sole?: V3;
  /** Heel lift in degrees, with the toes staying flat on the floor. */
  heel?: number;
};
export type Pose = {
  /** Midpoint between the hip joints. */
  hips: V3;
  /** Which way the pelvis' top and front point. */
  up: V3;
  front: V3;
  /** Whole-spine curve in degrees: forward, towards her left, turning left. */
  spine?: V3;
  neck?: V3;
  handL: HandCue;
  handR: HandCue;
  footL: FootCue;
  footR: FootCue;
  /** 0 open – 1 closed. */
  lids?: number;
};

type Limb = { at: Vector3; pole: Vector3; a: Vector3; b: Vector3; heel: number; curl: number[] };
/** A pose with everything resolved into mat space, ready to blend. */
export type Solved = {
  hips: Vector3;
  root: Quaternion;
  spine: Vector3;
  neck: Vector3;
  hands: [Limb, Limb];
  feet: [Limb, Limb];
  lids: number;
};

const RAD = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const SPINE = ["spine1", "spine2", "spine3", "spine4", "spine5"];
const SPINE_SHARE = [0.2, 0.22, 0.22, 0.2, 0.16];
/** Turning happens mostly above the waist. */
const TWIST_SHARE = [0.05, 0.12, 0.25, 0.3, 0.28];
const NECK = ["neck1", "neck2", "head"];
const NECK_SHARE = [0.3, 0.3, 0.4];
const SIDES = ["L", "R"] as const;
const FLAT = [0, 0, 0, 0, 0];
const v3 = (a: V3) => new Vector3(a[0], a[1], a[2]);

const m4 = new Matrix4(), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), qa = new Quaternion(), qb = new Quaternion();

/** Rotation whose axes are `a` and the part of `b` square to it. */
function frame(a: Vector3, b: Vector3, out = new Quaternion()) {
  const x = t1.copy(a).normalize();
  const y = t2.copy(b).addScaledVector(x, -b.dot(x));
  if (y.lengthSq() < 1e-9) y.set(x.y, x.z, x.x).addScaledVector(x, -t3.set(x.y, x.z, x.x).dot(x));
  y.normalize();
  return out.setFromRotationMatrix(m4.makeBasis(x, y, t3.crossVectors(x, y)));
}
/** Rotation carrying one (direction, reference) pair onto another. */
function carry(a0: Vector3, b0: Vector3, a: Vector3, b: Vector3) {
  const from = frame(a0, b0, new Quaternion());
  return frame(a, b, new Quaternion()).multiply(from.invert());
}
const euler = (flex: number, side: number, twist: number) =>
  new Quaternion().setFromAxisAngle(Y, twist * RAD).multiply(qa.setFromAxisAngle(Z, -side * RAD)).multiply(qb.setFromAxisAngle(X, flex * RAD));

export class YogaRig {
  readonly bones: Record<string, Object3D> = {};
  /** World position and rotation of every bone after the last solve. */
  readonly pos: Record<string, Vector3> = {};
  readonly rot: Record<string, Quaternion> = {};
  private rest: Record<string, Vector3> = {};
  private parent: Record<string, string | null> = {};
  private hand0: { palm: Vector3; fingers: Vector3; centre: Vector3 }[] = [];
  private foot0: { toes: Vector3; ball: Vector3 }[] = [];
  /** How far the last solve fell short of its hand and foot targets (metres). */
  miss = [0, 0, 0, 0];

  constructor(root: Object3D) {
    const walk = (o: Object3D, parent: string | null, at: Vector3) => {
      const p = at.clone().add(o.position);
      this.bones[o.name] = o; this.rest[o.name] = p; this.parent[o.name] = parent;
      this.pos[o.name] = p.clone(); this.rot[o.name] = new Quaternion();
      for (const c of o.children) if (!(c as { isMesh?: boolean }).isMesh) walk(c, o.name, p);
    };
    walk(root, null, new Vector3());
    const r = this.rest;
    SIDES.forEach((s, i) => {
      const fingers = r["f31" + s].clone().sub(r["hand" + s]).normalize();
      const across = r["f51" + s].clone().sub(r["f21" + s]);
      const palm = new Vector3().crossVectors(across, fingers).normalize().multiplyScalar(s === "L" ? 1 : -1);
      const centre = r["hand" + s].clone().lerp(r["f31" + s], 0.62).addScaledVector(palm, 0.017);
      this.hand0[i] = { palm, fingers, centre };
      const toes = r["toe" + s].clone().sub(r["foot" + s]).setY(0).normalize();
      this.foot0[i] = { toes, ball: r["toe" + s].clone().setY(0) };
    });
  }

  /** Resolves a pose's cues into mat space, including ones tied to the chest or head. */
  resolve(p: Pose): Solved {
    const s: Solved = {
      hips: v3(p.hips),
      root: carry(Y, Z, v3(p.up), v3(p.front)),
      spine: v3(p.spine ?? [0, 0, 0]),
      neck: v3(p.neck ?? [0, 0, 0]),
      hands: [this.limb(), this.limb()],
      feet: [this.limb(), this.limb()],
      lids: p.lids ?? 0.16,
    };
    this.torso(s, 0);
    [p.handL, p.handR].forEach((h, i) => {
      const bone = { world: null, chest: "spine5", head: "head", pelvis: "root" }[h.in ?? "world"];
      const L = s.hands[i];
      L.at = v3(h.at); L.pole = v3(h.elbow); L.a = v3(h.palm); L.b = v3(h.fingers); L.curl = [...(h.curl ?? FLAT)];
      if (bone) {
        L.at.applyQuaternion(this.rot[bone]).add(this.pos[bone]);
        for (const d of [L.pole, L.a, L.b]) d.applyQuaternion(this.rot[bone]);
      }
      L.a.normalize(); L.b.normalize(); L.pole.normalize();
    });
    [p.footL, p.footR].forEach((f, i) => {
      const L = s.feet[i];
      L.at = v3(f.at); L.pole = v3(f.knee).normalize(); L.a = v3(f.toes).normalize(); L.b = v3(f.sole ?? [0, -1, 0]).normalize(); L.heel = f.heel ?? 0;
    });
    return s;
  }
  private limb(): Limb {
    return { at: new Vector3(), pole: new Vector3(), a: new Vector3(), b: new Vector3(), heel: 0, curl: [...FLAT] };
  }

  /** Blend two resolved poses. Limbs that travel are lifted clear of the floor. */
  static blend(a: Solved, b: Solved, t: number, out: Solved): Solved {
    out.hips.lerpVectors(a.hips, b.hips, t);
    out.root.slerpQuaternions(a.root, b.root, t);
    out.spine.lerpVectors(a.spine, b.spine, t);
    out.neck.lerpVectors(a.neck, b.neck, t);
    out.lids = a.lids + (b.lids - a.lids) * t;
    for (const k of ["hands", "feet"] as const) for (let i = 0; i < 2; i++) {
      const A = a[k][i], B = b[k][i], O = out[k][i];
      O.at.lerpVectors(A.at, B.at, t);
      const travel = Math.hypot(B.at.x - A.at.x, B.at.z - A.at.z), low = Math.max(A.at.y, B.at.y);
      if (k === "feet" && travel > 0.06 && low < 0.12) O.at.y += Math.sin(Math.PI * t) * Math.min(0.13, travel * 0.28);
      const reach = A.at.distanceTo(B.at);
      // Hands sweep out in front on a long move, rather than through the face.
      if (k === "hands" && reach > 0.25) O.at.addScaledVector(t1.set(0, 0, 1).applyQuaternion(out.root), Math.sin(Math.PI * t) * Math.min(0.17, reach * 0.24));
      turn(A.pole, B.pole, t, O.pole); turn(A.a, B.a, t, O.a); turn(A.b, B.b, t, O.b);
      O.heel = A.heel + (B.heel - A.heel) * t;
      for (let c = 0; c < 5; c++) O.curl[c] = A.curl[c] + (B.curl[c] - A.curl[c]) * t;
    }
    return out;
  }
  static empty(): Solved {
    const l = (): Limb => ({ at: new Vector3(), pole: new Vector3(), a: new Vector3(), b: new Vector3(), heel: 0, curl: [...FLAT] });
    return { hips: new Vector3(), root: new Quaternion(), spine: new Vector3(), neck: new Vector3(), hands: [l(), l()], feet: [l(), l()], lids: 0 };
  }

  private put(name: string, q: Quaternion) {
    const par = this.parent[name];
    this.rot[name].copy(q);
    if (par) {
      this.pos[name].copy(this.rest[name]).sub(this.rest[par]).applyQuaternion(this.rot[par]).add(this.pos[par]);
      this.bones[name].quaternion.copy(this.rot[par]).invert().multiply(q);
    } else this.bones[name].quaternion.copy(q);
  }
  private torso(s: Solved, breath: number) {
    this.pos.root.copy(s.hips); this.bones.root.position.copy(s.hips);
    this.put("root", s.root);
    let q = s.root.clone();
    SPINE.forEach((n, i) => {
      // Breathing in lengthens the upper back a little.
      const f = s.spine.x * SPINE_SHARE[i] - (i > 1 ? breath * 0.9 : 0);
      q = q.clone().multiply(euler(f, s.spine.y * SPINE_SHARE[i], s.spine.z * TWIST_SHARE[i]));
      this.put(n, q);
    });
    NECK.forEach((n, i) => {
      q = q.clone().multiply(euler(s.neck.x * NECK_SHARE[i] + breath * 0.5, s.neck.y * NECK_SHARE[i], s.neck.z * NECK_SHARE[i]));
      this.put(n, q);
    });
  }

  /** Two-segment reach. Returns the unit directions of both segments and the hinge. */
  private reach(from: Vector3, to: Vector3, pole: Vector3, l1: number, l2: number) {
    const t = to.clone().sub(from), raw = t.length();
    const d = Math.min(raw, (l1 + l2) * 0.9995);
    t.divideScalar(raw || 1);
    const p = pole.clone().addScaledVector(t, -pole.dot(t));
    if (p.lengthSq() < 1e-8) p.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z));
    p.normalize();
    const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sin = Math.sqrt(1 - cos * cos);
    const u = t.clone().multiplyScalar(cos).addScaledVector(p, sin);
    const mid = from.clone().addScaledVector(u, l1);
    const v = from.clone().addScaledVector(t, d).sub(mid).normalize();
    return { u, v, hinge: new Vector3().crossVectors(p, t), short: raw - d };
  }

  /** Poses the skeleton. `breath` runs 0–1. */
  solve(s: Solved, breath = 0, look?: { x: number; y: number }) {
    this.torso(s, breath);
    const r = this.rest;
    const chest = this.rot.spine5;

    SIDES.forEach((S, i) => {
      const L = s.hands[i], sign = S === "L" ? 1 : -1, h0 = this.hand0[i];
      const handQ = carry(h0.fingers, h0.palm, L.b, L.a);
      const wrist = r["hand" + S].clone().sub(h0.centre).applyQuaternion(handQ).add(L.at);
      // The collarbone follows a raised or reaching arm.
      this.put("clav" + S, chest);
      const sh = r["uarm" + S].clone().sub(r["clav" + S]).applyQuaternion(chest).add(this.pos["clav" + S]);
      const dir = wrist.clone().sub(sh).normalize().applyQuaternion(chest.clone().invert());
      const rise = Math.max(0, dir.y + 0.25) * 21 + breath * 1.4, fwd = dir.z * 13 * (dir.z > 0 ? 1 : 1.3);
      const clav = chest.clone().multiply(new Quaternion().setFromAxisAngle(Z, sign * rise * RAD)).multiply(new Quaternion().setFromAxisAngle(Y, -sign * fwd * RAD));
      this.put("clav" + S, clav);
      const up = "uarm" + S, lo = "farm" + S, ha = "hand" + S;
      this.put(up, clav);
      const from = this.pos[up].clone();
      const d1 = r[lo].clone().sub(r[up]), d2 = r[ha].clone().sub(r[lo]);
      const hinge0 = new Vector3().crossVectors(d1, d2).normalize();
      const k = this.reach(from, wrist, L.pole, d1.length(), d2.length());
      this.miss[i] = k.short;
      const full = carry(d1, hinge0, k.u, k.hinge);
      const swing = new Quaternion().setFromUnitVectors(d1.clone().normalize().applyQuaternion(clav), k.u).multiply(clav);
      this.put(up, swing.clone().slerp(full, 0.5));
      this.put("uarmT" + S, full);
      this.put("delt" + S, clav.clone().slerp(swing, 0.5));
      const fore = carry(d2, hinge0, k.v, k.hinge);
      this.put(lo, fore);
      // The forearm turns along its length to bring the palm round.
      const axis = d2.clone().normalize(), rel = fore.clone().invert().multiply(handQ);
      const tw = 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
      const twist = Math.atan2(Math.sin(tw), Math.cos(tw));
      this.put("farmT" + S, fore.clone().multiply(new Quaternion().setFromAxisAngle(axis, twist * 0.62)));
      this.put(ha, handQ);
      this.fingers(S, i, L.curl, handQ);
    });

    SIDES.forEach((S, i) => {
      const L = s.feet[i], f0 = this.foot0[i];
      const down = new Vector3(0, -1, 0);
      const flat = carry(f0.toes, down, L.a, L.b);
      const side = new Vector3().crossVectors(L.b, L.a).normalize();
      const footQ = L.heel ? new Quaternion().setFromAxisAngle(side, -L.heel * RAD).multiply(flat) : flat;
      const ankle = r["foot" + S].clone().sub(f0.ball).applyQuaternion(footQ).add(L.at);
      if (L.heel) ankle.addScaledVector(L.b, -0.012 * Math.min(1, L.heel / 40));
      const up = "thigh" + S, lo = "shin" + S, ft = "foot" + S;
      this.put(up, s.root);
      const from = this.pos[up].clone();
      const d1 = r[lo].clone().sub(r[up]), d2 = r[ft].clone().sub(r[lo]);
      const k = this.reach(from, ankle, L.pole, d1.length(), d2.length());
      this.miss[2 + i] = k.short;
      const full = carry(d1, X, k.u, k.hinge);
      const swing = new Quaternion().setFromUnitVectors(d1.clone().normalize().applyQuaternion(s.root), k.u).multiply(s.root);
      this.put(up, swing.clone().slerp(full, 0.45));
      this.put("thighT" + S, full);
      this.put("glute" + S, s.root.clone().slerp(swing, 0.4));
      const shin = carry(d2, X, k.v, k.hinge);
      this.put(lo, shin);
      const axis = d2.clone().normalize(), rel = shin.clone().invert().multiply(footQ);
      const tw = 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
      const twist = Math.max(-0.8, Math.min(0.8, Math.atan2(Math.sin(tw), Math.cos(tw))));
      this.put("shinT" + S, shin.clone().multiply(new Quaternion().setFromAxisAngle(axis, twist * 0.5)));
      this.put(ft, footQ);
      this.put("toe" + S, flat);
    });

    // Eyes and lids. The lids are shells that roll down over the eyeballs.
    const head = this.rot.head;
    const gaze = euler((look?.y ?? 0) * 14, 0, (look?.x ?? 0) * 18);
    for (const S of SIDES) {
      this.put("eye" + S, head.clone().multiply(gaze));
      this.put("lid" + S, head.clone().multiply(new Quaternion().setFromAxisAngle(X, (-9 + s.lids * 62) * RAD)));
    }
  }

  private fingers(S: "L" | "R", i: number, curl: number[], hand: Quaternion) {
    const h = this.hand0[i];
    for (let f = 1; f <= 5; f++) {
      const c = curl[f - 1];
      // Fingers fold towards the palm; the thumb folds across it.
      const axis = f === 1 ? h.fingers.clone().multiplyScalar(S === "L" ? 1 : -1).addScaledVector(h.palm, 0.35).normalize() : new Vector3().crossVectors(h.fingers, h.palm).normalize();
      let q = hand.clone();
      const seg = f === 1 ? [22, 26, 34] : [66, 82, 48];
      const open = f === 1 ? 0 : -5;
      for (let k = 1; k <= 3; k++) {
        q = q.clone().multiply(new Quaternion().setFromAxisAngle(axis, (seg[k - 1] * c + open) * RAD));
        this.put(`f${f}${k}${S}`, q);
      }
    }
  }
}

/** Turn one direction into another at an even rate, never collapsing half-way. */
function turn(a: Vector3, b: Vector3, t: number, out: Vector3) {
  const c = Math.min(1, Math.max(-1, a.dot(b)));
  if (c > 0.9995) return out.lerpVectors(a, b, t).normalize();
  if (c < -0.999) {
    const side = Math.abs(a.y) < 0.9 ? t1.crossVectors(a, Y) : t1.crossVectors(a, X);
    return out.copy(a).applyAxisAngle(side.normalize(), Math.PI * t);
  }
  const w = Math.acos(c), s = Math.sin(w);
  const ka = Math.sin((1 - t) * w) / s, kb = Math.sin(t * w) / s;
  const ax = a.x * ka + b.x * kb, ay = a.y * ka + b.y * kb, az = a.z * ka + b.z * kb;
  return out.set(ax, ay, az).normalize();
}
