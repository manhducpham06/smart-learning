import * as THREE from "three";
import type { FacePose } from "./face-tracker";

export type AvatarKind = "cat" | "bear" | "bunny" | "robot";
export const AVATARS: { kind: AvatarKind; label: string; emoji: string }[] = [
  { kind: "cat", label: "Mèo", emoji: "🐱" },
  { kind: "bear", label: "Gấu", emoji: "🐻" },
  { kind: "bunny", label: "Thỏ", emoji: "🐰" },
  { kind: "robot", label: "Robot", emoji: "🤖" },
];

const STYLE = {
  cat:   { skin: 0xf4a259, light: 0xfff1da, inner: 0xff9fb0, bg: ["#ffe9c7", "#ffc98f"] },
  bear:  { skin: 0xa8744c, light: 0xebd2ae, inner: 0xd89d86, bg: ["#d9ecff", "#aacdf2"] },
  bunny: { skin: 0xfdf3f5, light: 0xffffff, inner: 0xffb0c6, bg: ["#ffe1ee", "#f5b3d1"] },
  robot: { skin: 0x9db6d9, light: 0xdbe6f6, inner: 0x3b4a66, bg: ["#d7f5ee", "#8fd6c4"] },
} as const;

const INK = 0x2b1b17;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Eye = { group: THREE.Group; pupil: THREE.Object3D };

/** Nhân vật hoạt hình 3D dựng bằng three.js, điều khiển bằng dữ liệu khuôn mặt. */
export class AvatarRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 100);
  private root = new THREE.Group();
  private head = new THREE.Group();
  private eyes: Eye[] = [];
  private brows: THREE.Mesh[] = [];
  private mouthOpen!: THREE.Mesh;
  private mouthLip!: THREE.Mesh;
  private shapes: Record<string, number> = {};
  private quat = new THREE.Quaternion();
  private toon: THREE.DataTexture;
  private t0 = performance.now();
  kind: AvatarKind;

  constructor(readonly canvas: HTMLCanvasElement, kind: AvatarKind) {
    this.kind = kind;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.toon = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    this.toon.minFilter = this.toon.magFilter = THREE.NearestFilter;
    this.toon.needsUpdate = true;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb59a88, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2.5, 3.5, 5);
    this.scene.add(sun);
    this.camera.position.set(0, 0.5, 7.6);
    this.camera.lookAt(0, 0.5, 0);
    this.scene.add(this.root);
    this.build(kind);
  }

  private mat(color: number) { return new THREE.MeshToonMaterial({ color, gradientMap: this.toon }); }

  /** Khối có viền đen kiểu hoạt hình. */
  private solid(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], outline = true) {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.scale.set(...scale);
    g.add(new THREE.Mesh(geo, this.mat(color)));
    if (outline) {
      const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
      o.scale.setScalar(1.06);
      g.add(o);
    }
    parent.add(g);
    return g;
  }

  private build(kind: AvatarKind) {
    const S = STYLE[kind];
    const sphere = new THREE.SphereGeometry(1, 40, 28);
    const head = this.head;
    this.root.add(head);
    head.position.y = 0.35;

    // thân
    this.solid(this.root, sphere, S.skin, [0, -1.75, -0.1], kind === "robot" ? [1.15, 0.85, 0.7] : [1.05, 0.95, 0.75]);
    this.solid(this.root, sphere, S.light, [0, -1.6, 0.35], [0.62, 0.55, 0.3], false);

    if (kind === "robot") {
      this.solid(head, new THREE.BoxGeometry(2, 1.6, 1.6), S.skin, [0, 0.05, 0], [1, 1, 1]);
      this.solid(head, new THREE.BoxGeometry(1.6, 1.0, 0.1), 0x1d2a44, [0, 0.1, 0.8], [1, 1, 1], false);
      this.solid(head, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10), S.inner, [0, 1.05, 0], [1, 1, 1]);
      this.solid(head, sphere, 0xff6b6b, [0, 1.38, 0], [0.12, 0.12, 0.12], false);
      this.solid(head, new THREE.BoxGeometry(0.2, 0.5, 0.3), S.inner, [-1.08, 0.05, 0], [1, 1, 1]);
      this.solid(head, new THREE.BoxGeometry(0.2, 0.5, 0.3), S.inner, [1.08, 0.05, 0], [1, 1, 1]);
    } else {
      this.solid(head, sphere, S.skin, [0, 0, 0], [1.16, 1, 1.05]);
      this.solid(head, sphere, S.light, [0, -0.3, 0.74], [0.52, 0.38, 0.28], false);
      if (kind === "cat") {
        for (const s of [-1, 1]) {
          const ear = this.solid(head, new THREE.ConeGeometry(0.38, 0.7, 4), S.skin, [s * 0.7, 0.98, 0], [1, 1, 0.55]);
          ear.rotation.z = -s * 0.35;
          const inner = this.solid(head, new THREE.ConeGeometry(0.22, 0.42, 4), S.inner, [s * 0.68, 0.94, 0.14], [1, 1, 0.3], false);
          inner.rotation.z = -s * 0.35;
        }
        for (const s of [-1, 1]) for (const dy of [-0.05, 0.05, 0.15]) {
          const w = this.solid(head, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), INK, [s * 0.78, -0.3 + dy * 0.6, 0.86], [1, 1, 1], false);
          w.rotation.z = Math.PI / 2 + s * dy * 1.2;
        }
      } else if (kind === "bear") {
        for (const s of [-1, 1]) {
          this.solid(head, sphere, S.skin, [s * 0.82, 0.78, -0.05], [0.32, 0.32, 0.26]);
          this.solid(head, sphere, S.inner, [s * 0.82, 0.78, 0.12], [0.18, 0.18, 0.12], false);
        }
      } else {
        for (const s of [-1, 1]) {
          const ear = this.solid(head, sphere, S.skin, [s * 0.4, 1.32, -0.05], [0.25, 0.62, 0.2]);
          ear.rotation.z = -s * 0.12;
          const inner = this.solid(head, sphere, S.inner, [s * 0.4, 1.3, 0.08], [0.13, 0.44, 0.1], false);
          inner.rotation.z = -s * 0.12;
        }
      }
      this.solid(head, sphere, kind === "cat" ? 0xff8fa3 : 0x3a2522, [0, -0.1, 1.02], [0.1, 0.075, 0.07], false);
      for (const s of [-1, 1]) {
        const cheek = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xff8aa5, transparent: true, opacity: 0.45 }));
        cheek.position.set(s * 0.68, -0.22, 0.8);
        cheek.scale.set(0.16, 0.1, 0.05);
        head.add(cheek);
      }
    }

    // mắt
    const eyeY = kind === "robot" ? 0.18 : 0.14;
    for (const s of [-1, 1]) {
      const group = new THREE.Group();
      group.position.set(s * (kind === "robot" ? 0.45 : 0.38), eyeY, kind === "robot" ? 0.88 : 0.9);
      if (kind === "robot") {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.06), new THREE.MeshBasicMaterial({ color: 0x66f0ff }));
        group.add(led);
        this.eyes.push({ group, pupil: led });
      } else {
        const ball = new THREE.Mesh(sphere, this.mat(0xffffff));
        ball.scale.set(0.17, 0.2, 0.1);
        const pupil = new THREE.Group();
        const dark = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: INK }));
        dark.scale.set(0.11, 0.13, 0.05);
        const shine = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        shine.scale.setScalar(0.035);
        shine.position.set(0.035, 0.045, 0.05);
        pupil.add(dark, shine);
        pupil.position.z = 0.06;
        group.add(ball, pupil);
        this.eyes.push({ group, pupil });
      }
      head.add(group);
      // lông mày
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.04), new THREE.MeshBasicMaterial({ color: kind === "robot" ? 0x66f0ff : INK }));
      brow.position.set(s * 0.38, 0.46, 0.95);
      head.add(brow);
      this.brows.push(brow);
    }

    // miệng
    const mouth = new THREE.Group();
    mouth.position.set(0, kind === "robot" ? -0.5 : -0.37, kind === "robot" ? 0.92 : 1.05);
    this.mouthOpen = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: kind === "robot" ? 0x66f0ff : 0x5a1f2b }));
    this.mouthLip = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: INK }));
    this.mouthLip.rotation.z = Math.PI;
    this.mouthLip.position.y = 0.02;
    mouth.add(this.mouthOpen, this.mouthLip);
    head.add(mouth);

    // nền
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const x = c.getContext("2d")!;
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, S.bg[0]); gr.addColorStop(1, S.bg[1]);
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const bg = new THREE.CanvasTexture(c);
    bg.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = bg;
  }

  /** Cập nhật dữ liệu khuôn mặt; pose = null thì nhân vật tự nháy mắt và đung đưa nhẹ. */
  update(pose: FacePose | null) {
    const now = (performance.now() - this.t0) / 1000;
    let target: Record<string, number>;
    if (pose) {
      target = pose.shapes;
      const m = new THREE.Matrix4().fromArray(pose.matrix);
      const q = new THREE.Quaternion();
      m.decompose(new THREE.Vector3(), q, new THREE.Vector3());
      this.quat.slerp(q, 0.55);
    } else {
      const blink = (now % 3.4) < 0.14 ? 1 : 0;
      target = { eyeBlinkLeft: blink, eyeBlinkRight: blink, mouthSmileLeft: 0.35, mouthSmileRight: 0.35 };
      this.quat.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(now * 0.9) * 0.04, Math.sin(now * 0.6) * 0.18, Math.sin(now * 0.7) * 0.03)), 0.1);
    }
    for (const k of new Set([...Object.keys(this.shapes), ...Object.keys(target)])) {
      this.shapes[k] = lerp(this.shapes[k] ?? 0, target[k] ?? 0, 0.55);
    }
    const v = (k: string) => this.shapes[k] ?? 0;

    this.head.quaternion.copy(this.quat);
    this.root.position.y = Math.sin(now * 1.6) * 0.025;

    const blinks = [v("eyeBlinkLeft"), v("eyeBlinkRight")];
    const looks = [
      [v("eyeLookOutLeft") - v("eyeLookInLeft"), v("eyeLookUpLeft") - v("eyeLookDownLeft")],
      [v("eyeLookInRight") - v("eyeLookOutRight"), v("eyeLookUpRight") - v("eyeLookDownRight")],
    ];
    // eyes[0] là mắt bên -x (phải của nhân vật), eyes[1] là mắt bên +x (trái của nhân vật)
    [1, 0].forEach((side, i) => {
      const eye = this.eyes[i];
      eye.group.scale.y = Math.max(0.06, 1 - blinks[side] * 0.94);
      if (this.kind !== "robot") eye.pupil.position.set(looks[side][0] * 0.07, looks[side][1] * 0.08, 0.06);
    });

    const inner = v("browInnerUp");
    const lowers = [v("browDownLeft"), v("browDownRight")];
    const outers = [v("browOuterUpLeft"), v("browOuterUpRight")];
    this.brows.forEach((b, i) => {
      const side = i === 0 ? 1 : 0; // brows[0] ở bên -x
      const sign = i === 0 ? 1 : -1;
      b.position.y = 0.46 + inner * 0.1 + outers[side] * 0.08 - lowers[side] * 0.08;
      b.rotation.z = sign * (inner * 0.35 - lowers[side] * 0.35);
    });

    const open = v("jawOpen");
    const smile = (v("mouthSmileLeft") + v("mouthSmileRight")) / 2 - (v("mouthFrownLeft") + v("mouthFrownRight")) / 2;
    const round = Math.max(v("mouthPucker"), v("mouthFunnel"));
    const w = (0.2 + Math.max(0, smile) * 0.08 - round * 0.09) * (this.kind === "robot" ? 1.5 : 1);
    this.mouthOpen.scale.set(w, 0.012 + open * 0.22, 0.05);
    this.mouthLip.scale.set(1 - round * 0.4, smile >= 0 ? 0.18 + smile * 0.9 : -0.18 + smile * 0.5, 1);
    this.mouthLip.position.y = 0.02 - open * 0.02;
    this.mouthLip.visible = open < 0.55 && this.kind !== "robot";
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      for (const x of [mat].flat()) x?.dispose();
    });
    this.toon.dispose();
    this.renderer.dispose();
  }
}
