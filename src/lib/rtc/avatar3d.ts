import * as THREE from "three";
import type { FacePose } from "./face-tracker";

type Anime = {
  skin: number; hair: number; eye: number; outfit: number; collar: number; accent: number;
  style: "short" | "bob" | "long" | "twin" | "spiky" | "bun" | "pony" | "wolf";
  acc?: "catears" | "glasses" | "headphones" | "halo" | "horns" | "flowers" | "cap" | "ribbon" | "stars";
  bg: [string, string];
};

export const AVATARS = [
  { kind: "sakura", label: "Sakura", group: "anime" },
  { kind: "akira", label: "Akira", group: "anime" },
  { kind: "mio", label: "Mio", group: "anime" },
  { kind: "hikari", label: "Hikari", group: "anime" },
  { kind: "ren", label: "Ren", group: "anime" },
  { kind: "yuki", label: "Yuki", group: "anime" },
  { kind: "luna", label: "Luna", group: "anime" },
  { kind: "haru", label: "Haru", group: "anime" },
  { kind: "nana", label: "Nana", group: "anime" },
  { kind: "kaito", label: "Kaito", group: "anime" },
  { kind: "rose", label: "Rose", group: "anime" },
  { kind: "linh", label: "Linh", group: "anime" },
  { kind: "cat", label: "Mèo", group: "animal" },
  { kind: "bear", label: "Gấu", group: "animal" },
  { kind: "bunny", label: "Thỏ", group: "animal" },
  { kind: "panda", label: "Gấu trúc", group: "animal" },
  { kind: "fox", label: "Cáo", group: "animal" },
  { kind: "dog", label: "Shiba", group: "animal" },
  { kind: "robot", label: "Robot", group: "animal" },
] as const;
export type AvatarKind = (typeof AVATARS)[number]["kind"];

const ANIME: Record<string, Anime> = {
  sakura: { skin: 0xffe0d0, hair: 0xf48fb1, eye: 0xd9467a, outfit: 0x3a5fa8, collar: 0xffffff, accent: 0xe53957, style: "twin", acc: "ribbon", bg: ["#ffe3ef", "#f7b6d2"] },
  akira:  { skin: 0xf6d2b8, hair: 0x2a2a35, eye: 0xc8323c, outfit: 0x30343f, collar: 0xd94a4a, accent: 0xd94a4a, style: "spiky", bg: ["#dfe8ff", "#9db4ee"] },
  mio:    { skin: 0xffe0cf, hair: 0xf0953c, eye: 0x3fae6b, outfit: 0xfff1d6, collar: 0xff9fb0, accent: 0xff8fa6, style: "bob", acc: "catears", bg: ["#fff0cf", "#ffcf86"] },
  hikari: { skin: 0xffe6d8, hair: 0xf8d96a, eye: 0x4a90e2, outfit: 0xffffff, collar: 0xbfe0ff, accent: 0xffd23f, style: "long", acc: "halo", bg: ["#e8f5ff", "#b9defa"] },
  ren:    { skin: 0xf3cfb7, hair: 0x2f7fd8, eye: 0x39d0e8, outfit: 0x2b3042, collar: 0x39d0e8, accent: 0x3a3f55, style: "wolf", acc: "headphones", bg: ["#d9f7f3", "#8fdccf"] },
  yuki:   { skin: 0xfde4d9, hair: 0xe7ecf5, eye: 0x8a63d2, outfit: 0xa4b4d8, collar: 0xffffff, accent: 0x6a5acd, style: "bob", acc: "glasses", bg: ["#ece6ff", "#c4b5f5"] },
  luna:   { skin: 0xf7dacb, hair: 0x7d4fc4, eye: 0xf2b632, outfit: 0x2a1f45, collar: 0xb58cff, accent: 0x4a2b7a, style: "long", acc: "horns", bg: ["#f0dcff", "#b88be0"] },
  haru:   { skin: 0xf0c9a8, hair: 0x7a4a2b, eye: 0x7a4a1f, outfit: 0xf28a3c, collar: 0xffffff, accent: 0x2f7dd8, style: "short", acc: "cap", bg: ["#d8f0ff", "#98cdf0"] },
  nana:   { skin: 0xffe1cf, hair: 0xe8742a, eye: 0x2fa36b, outfit: 0x57b38a, collar: 0xffffff, accent: 0xffd23f, style: "pony", acc: "stars", bg: ["#e4f9e0", "#a8e0a0"] },
  kaito:  { skin: 0xf2cdb2, hair: 0x23336b, eye: 0x2c3e90, outfit: 0xf5f7ff, collar: 0x23336b, accent: 0xc0392b, style: "spiky", bg: ["#e0e6f7", "#a7b6e3"] },
  rose:   { skin: 0xffe3d6, hair: 0xc91f37, eye: 0xb0306a, outfit: 0xf2849e, collar: 0xffffff, accent: 0xff5d8f, style: "long", acc: "flowers", bg: ["#ffe0e6", "#f5a3b5"] },
  linh:   { skin: 0xf6d6bf, hair: 0x1f1a1d, eye: 0x4a2c20, outfit: 0xfdfdfd, collar: 0xf3e3c6, accent: 0xd94a3a, style: "long", acc: "ribbon", bg: ["#fff3d6", "#f2c97d"] },
};

const ANIMAL = {
  cat:   { skin: 0xf4a259, light: 0xfff1da, inner: 0xff9fb0, nose: 0xff8fa3, bg: ["#ffe9c7", "#ffc98f"] },
  bear:  { skin: 0xa8744c, light: 0xebd2ae, inner: 0xd89d86, nose: 0x3a2522, bg: ["#d9ecff", "#aacdf2"] },
  bunny: { skin: 0xfdf3f5, light: 0xffffff, inner: 0xffb0c6, nose: 0xff9db5, bg: ["#ffe1ee", "#f5b3d1"] },
  panda: { skin: 0xf7f7f7, light: 0xffffff, inner: 0x2a2a2a, nose: 0x222222, bg: ["#e5f6e0", "#b4dca9"] },
  fox:   { skin: 0xf08a3c, light: 0xffffff, inner: 0x2a1a14, nose: 0x2a1a14, bg: ["#ffe6cf", "#ffb783"] },
  dog:   { skin: 0xe3a45b, light: 0xfff3de, inner: 0xc98643, nose: 0x2a1a14, bg: ["#e4f3ff", "#a9d2f5"] },
  robot: { skin: 0x9db6d9, light: 0xdbe6f6, inner: 0x3b4a66, nose: 0x3b4a66, bg: ["#d7f5ee", "#8fd6c4"] },
} as const;

const INK = 0x2b1b17;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const shade = (hex: number, f: number) => new THREE.Color(hex).multiplyScalar(f).getHex();

type Eye = { group: THREE.Group; pupil: THREE.Object3D };

/** Vị trí mặt trước của đầu anime (đầu hình trứng, cằm thon) để đặt mắt, miệng cho đúng. */
const zAt = (x: number, y: number) => {
  const t = Math.max(0, Math.min(1, (-0.1 - y) / 0.9));
  const f = 1 - 0.34 * Math.pow(t, 1.4);
  return 0.92 * f * Math.sqrt(Math.max(0, 1 - (x / (0.98 * f)) ** 2 - (y / 1.04) ** 2));
};

function eyeTextures(c: Anime) {
  const mk = (draw: (g: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = 320;
    draw(cv.getContext("2d")!);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  const sclera = mk((g) => {
    const gr = g.createLinearGradient(0, 40, 0, 300);
    gr.addColorStop(0, "#d9d3dd"); gr.addColorStop(0.35, "#ffffff"); gr.addColorStop(1, "#ffffff");
    g.fillStyle = gr; g.beginPath(); g.ellipse(128, 170, 108, 134, 0, 0, 7); g.fill();
  });
  const iris = mk((g) => {
    const gr = g.createLinearGradient(0, 70, 0, 270);
    gr.addColorStop(0, hex(shade(c.eye, 0.45))); gr.addColorStop(0.55, hex(c.eye)); gr.addColorStop(1, hex(shade(c.eye, 1.45)));
    g.fillStyle = gr; g.beginPath(); g.ellipse(128, 172, 82, 104, 0, 0, 7); g.fill();
    g.fillStyle = "#1a1020"; g.beginPath(); g.ellipse(128, 168, 36, 50, 0, 0, 7); g.fill();
    g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.ellipse(128, 240, 52, 22, 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(96, 128, 27, 0, 7); g.fill();
    g.beginPath(); g.arc(166, 214, 12, 0, 7); g.fill();
  });
  const lash = mk((g) => {
    g.strokeStyle = "#241519"; g.lineCap = "round"; g.lineJoin = "round";
    g.lineWidth = 20; g.beginPath(); g.moveTo(18, 128); g.bezierCurveTo(60, 38, 190, 30, 238, 96); g.stroke();
    g.lineWidth = 14; g.beginPath(); g.moveTo(228, 92); g.lineTo(252, 66); g.stroke();   // đuôi mắt
    g.lineWidth = 8; g.beginPath(); g.moveTo(20, 150); g.quadraticCurveTo(30, 200, 70, 262); g.stroke();   // mi dưới nhẹ
  });
  return { sclera, iris, lash };
}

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
  private disposables: THREE.Texture[] = [];
  private t0 = performance.now();
  private anime: boolean;
  kind: AvatarKind;

  constructor(readonly canvas: HTMLCanvasElement, kind: AvatarKind) {
    this.kind = kind;
    this.anime = kind in ANIME;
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
    const closeUp = kind in ANIME;   // nhân vật anime cho gần hơn để thấy rõ khuôn mặt
    this.camera.position.set(0, closeUp ? 0.2 : 0.5, closeUp ? 5.6 : 7.6);
    this.camera.lookAt(0, closeUp ? 0.2 : 0.5, 0);
    this.scene.add(this.root);
    this.root.add(this.head);
    this.head.position.y = 0.35;
    if (this.anime) this.buildAnime(ANIME[kind]); else this.buildAnimal(kind);
  }

  private mat(color: number) { return new THREE.MeshToonMaterial({ color, gradientMap: this.toon }); }
  private flat(color: number, opacity = 1, side: THREE.Side = THREE.FrontSide) {
    return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side });
  }

  /** Khối có viền đậm kiểu hoạt hình. */
  private solid(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], outline: number | false = INK) {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.scale.set(...scale);
    g.add(new THREE.Mesh(geo, this.mat(color)));
    if (outline !== false) {
      const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: outline, side: THREE.BackSide }));
      o.scale.setScalar(1.06);
      g.add(o);
    }
    parent.add(g);
    return g;
  }

  private background(bg: readonly string[]) {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const x = c.getContext("2d")!;
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]);
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(t);
    this.scene.background = t;
  }

  private mouth(group: THREE.Group, robot: boolean, scale = 1) {
    this.mouthOpen = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.flat(robot ? 0x66f0ff : 0x5a1f2b));
    this.mouthLip = new THREE.Mesh(new THREE.TorusGeometry(0.13 * scale, 0.022, 8, 20, Math.PI), this.flat(INK));
    this.mouthLip.rotation.z = Math.PI;
    this.mouthLip.position.y = 0.02;
    group.add(this.mouthOpen, this.mouthLip);
  }

  // ---------------------------------------------------------------- ANIME
  private buildAnime(c: Anime) {
    const sphere = new THREE.SphereGeometry(1, 40, 28);
    const head = this.head;
    const hairInk = shade(c.hair, 0.42);
    const hair = (geo: THREE.BufferGeometry, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1]) => this.solid(head, geo, c.hair, pos, scale, hairInk);

    // thân, cổ
    this.solid(this.root, sphere, c.outfit, [0, -1.8, -0.1], [1.08, 0.95, 0.72]);
    this.solid(this.root, new THREE.CylinderGeometry(0.2, 0.23, 0.5, 16), c.skin, [0, -0.78, 0], [1, 1, 1]);
    this.solid(this.root, sphere, c.collar, [0, -1.0, 0.22], [0.55, 0.16, 0.38], false);
    const bow = new THREE.Group();
    bow.position.set(0, -1.18, 0.62);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 4), this.mat(c.accent)); w.rotation.z = -s * Math.PI / 2; w.position.x = s * 0.16; bow.add(w); }
    bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), this.mat(shade(c.accent, 0.8))));
    this.root.add(bow);

    // đầu: hình trứng, cằm thon
    const hg = new THREE.SphereGeometry(1, 48, 36);
    const p = hg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const t = Math.max(0, Math.min(1, (-0.1 - y) / 0.9));
      const f = 1 - 0.34 * Math.pow(t, 1.4);
      x *= 0.98 * f; z *= 0.92 * f; y *= 1.04;
      p.setXYZ(i, x, y, z);
    }
    hg.computeVertexNormals();
    this.solid(head, hg, c.skin, [0, 0, 0], [1, 1, 1], shade(c.skin, 0.4));
    for (const s of [-1, 1]) this.solid(head, sphere, c.skin, [s * 0.97, -0.12, 0], [0.1, 0.18, 0.12], shade(c.skin, 0.4));   // tai

    // mắt anime
    const tex = eyeTextures(c);
    this.disposables.push(tex.sclera, tex.iris, tex.lash);
    const plane = new THREE.PlaneGeometry(0.46, 0.575);
    for (const s of [-1, 1]) {
      const group = new THREE.Group();
      const ex = s * 0.4, ey = -0.1;
      group.position.set(ex, ey, zAt(ex, ey) + 0.02);
      group.rotation.z = s * 0.07;
      group.scale.x = -s;      // lông mi hướng ra phía ngoài
      const mk = (t: THREE.Texture, z: number) => {
        const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
        m.position.z = z; m.renderOrder = Math.round(z * 1000); return m;
      };
      const iris = new THREE.Group();
      iris.add(mk(tex.iris, 0.004));
      group.add(mk(tex.sclera, 0), iris, mk(tex.lash, 0.008));
      head.add(group);
      this.eyes.push({ group, pupil: iris });
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.04), this.flat(hairInk));
      brow.position.set(ex, 0.3, zAt(ex, 0.3) + 0.03);
      head.add(brow);
      this.brows.push(brow);
      const blush = new THREE.Mesh(new THREE.CircleGeometry(1, 24), this.flat(0xff8aa5, 0.5));
      blush.scale.set(0.15, 0.08, 1);
      blush.position.set(s * 0.58, -0.36, zAt(s * 0.58, -0.36) + 0.012);
      blush.rotation.y = s * 0.45;
      head.add(blush);
    }
    this.solid(head, sphere, shade(c.skin, 0.8), [0, -0.3, zAt(0, -0.3) + 0.01], [0.035, 0.03, 0.03], false);   // mũi nhỏ
    const mouth = new THREE.Group();
    mouth.position.set(0, -0.52, zAt(0, -0.52) + 0.03);
    this.mouth(mouth, false, 0.75);
    head.add(mouth);

    // tóc
    const cap = new THREE.SphereGeometry(1.1, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.43);
    hair(cap, [0, 0.04, -0.03], [1, 1.04, 0.97]);
    const backGeo = new THREE.SphereGeometry(1.14, 40, 28, Math.PI, Math.PI, 0, Math.PI);
    const backLen = { short: 0.45, bob: 0.75, long: 0.95, twin: 0.55, spiky: 0.4, bun: 0.55, pony: 0.55, wolf: 0.7 }[c.style];
    hair(backGeo, [0, 0.15 - backLen * 0.25, -0.06], [1.04, 0.75 + backLen * 0.55, 1.0]);
    if (c.style === "long") {
      hair(sphere, [0, -1.0, -0.55], [1.0, 1.55, 0.55]);
      for (const s of [-1, 1]) hair(new THREE.CapsuleGeometry(0.16, 1.25, 6, 12), [s * 0.98, -0.75, 0.2], [1, 1, 0.9]);
    } else if (c.style === "bob") {
      for (const s of [-1, 1]) hair(new THREE.CapsuleGeometry(0.17, 0.55, 6, 12), [s * 0.96, -0.3, 0.22], [1, 1, 0.9]);
    } else {
      for (const s of [-1, 1]) hair(new THREE.CapsuleGeometry(0.13, c.style === "wolf" ? 0.7 : 0.4, 6, 12), [s * 0.95, -0.1, 0.25], [1, 1, 0.85]);
    }
    if (c.style === "twin") {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) hair(sphere, [s * (1.28 + i * 0.06), 0.35 - i * 0.46, -0.1], [0.27 - i * 0.04, 0.27 - i * 0.02, 0.25 - i * 0.03]);
        this.solid(head, sphere, c.accent, [s * 1.2, 0.62, -0.05], [0.13, 0.13, 0.13], INK);
      }
    }
    if (c.style === "pony") {
      for (let i = 0; i < 5; i++) hair(sphere, [0.95 + i * 0.1, 0.55 - i * 0.38, -0.55], [0.26 - i * 0.03, 0.3 - i * 0.02, 0.25 - i * 0.03]);
      this.solid(head, sphere, c.accent, [0.8, 0.7, -0.5], [0.12, 0.12, 0.12], INK);
    }
    if (c.style === "bun") {
      hair(sphere, [0, 1.2, -0.15], [0.4, 0.4, 0.4]);
      this.solid(head, sphere, c.accent, [0, 0.95, -0.12], [0.2, 0.08, 0.2], INK);
    }
    if (c.style === "spiky" || c.style === "wolf") {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const cone = hair(new THREE.ConeGeometry(0.27, 0.8, 5), [Math.sin(a) * 0.62, 0.92, Math.cos(a) * 0.55 - 0.05], [1, 1, 1]);
        cone.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
      }
    }
    // mái
    const nb = c.style === "spiky" || c.style === "wolf" ? 6 : 7;
    for (let i = 0; i < nb; i++) {
      const x = -0.66 + (i * 1.32) / (nb - 1);
      const len = (c.style === "spiky" || c.style === "wolf" ? 0.5 : 0.44) + (i % 2) * 0.08 + (1 - Math.abs(x)) * 0.05;
      const cone = hair(new THREE.ConeGeometry(0.2, len, 4), [x, 0.24 + len / 2, zAt(x, 0.3) + 0.07], [1, 1, 0.4]);
      cone.rotation.set(Math.PI, 0, x * 0.35 + (i % 2 ? 0.08 : -0.08));
    }
    // vành sáng trên tóc
    const shine = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.045, 8, 40, Math.PI * 0.7), this.flat(shade(c.hair, 1.35), 0.9));
    shine.position.set(0, 0.52, 0.12); shine.rotation.set(0.5, 0, Math.PI * 0.65);
    head.add(shine);

    this.anime = true;
    this.accessory(c);
    this.background(c.bg);
  }

  private accessory(c: Anime) {
    const head = this.head;
    const sphere = new THREE.SphereGeometry(1, 24, 18);
    switch (c.acc) {
      case "catears": {
        this.solid(head, new THREE.TorusGeometry(1.16, 0.05, 8, 40, Math.PI), c.accent, [0, 0, 0], [1, 1, 1], INK);
        for (const s of [-1, 1]) {
          const ear = this.solid(head, new THREE.ConeGeometry(0.3, 0.55, 4), c.hair, [s * 0.58, 1.14, 0.0], [1, 1, 0.5]);
          ear.rotation.z = -s * 0.3;
          const inner = this.solid(head, new THREE.ConeGeometry(0.17, 0.34, 4), 0xffa6b8, [s * 0.58, 1.1, 0.07], [1, 1, 0.3], false);
          inner.rotation.z = -s * 0.3;
        }
        break;
      }
      case "glasses":
        for (const s of [-1, 1]) {
          const r = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.028, 8, 32), this.flat(0x3a3340));
          r.position.set(s * 0.4, -0.1, zAt(s * 0.4, -0.1) + 0.06);
          head.add(r);
          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.29, 28), this.flat(0xbfe3ff, 0.18));
          lens.position.copy(r.position);
          head.add(lens);
        }
        { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), this.flat(0x3a3340)); b.rotation.z = Math.PI / 2; b.position.set(0, -0.06, zAt(0, -0.06) + 0.06); head.add(b); }
        break;
      case "headphones": {
        this.solid(head, new THREE.TorusGeometry(1.2, 0.07, 10, 40, Math.PI), c.accent, [0, 0.02, 0], [1, 1, 1], INK);
        for (const s of [-1, 1]) {
          const cup = this.solid(head, new THREE.CylinderGeometry(0.3, 0.3, 0.22, 24), c.accent, [s * 1.12, -0.05, 0], [1, 1, 1], INK);
          cup.rotation.z = Math.PI / 2;
          const pad = this.solid(head, new THREE.CylinderGeometry(0.22, 0.22, 0.1, 20), c.collar, [s * 1.22, -0.05, 0], [1, 1, 1], false);
          pad.rotation.z = Math.PI / 2;
        }
        break;
      }
      case "halo": {
        const h = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 10, 40), this.flat(0xffd54a));
        h.position.set(0, 1.5, -0.1); h.rotation.x = Math.PI / 2 - 0.25;
        head.add(h);
        break;
      }
      case "horns":
        for (const s of [-1, 1]) {
          const horn = this.solid(head, new THREE.ConeGeometry(0.17, 0.62, 8), c.accent, [s * 0.58, 1.02, 0.1], [1, 1, 1], INK);
          horn.rotation.z = -s * 0.45;
        }
        break;
      case "flowers": {
        const cols = [0xffffff, 0xffd1dc, 0xffe28a];
        for (let i = 0; i < 7; i++) {
          const a = -1.25 + (i * 2.5) / 6;
          const fl = this.solid(head, sphere, cols[i % 3], [Math.sin(a) * 1.04, 0.62 + Math.cos(a) * 0.3, Math.cos(a) * 0.72 - 0.02], [0.14, 0.14, 0.1], INK);
          fl.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), this.flat(0xf2a62b)));
          fl.children[2]?.position.set(0, 0, 0.8);
        }
        break;
      }
      case "cap": {
        this.solid(head, new THREE.SphereGeometry(1.16, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.42), c.accent, [0, 0.12, -0.02], [1, 1.02, 1], INK);
        const brim = this.solid(head, sphere, shade(c.accent, 0.85), [0, 0.5, 0.98], [0.62, 0.06, 0.5], INK);
        brim.rotation.x = -0.18;
        this.solid(head, sphere, 0xffffff, [0, 0.95, 0.62], [0.12, 0.12, 0.05], false);
        break;
      }
      case "ribbon": {
        const bow = new THREE.Group();
        bow.position.set(-0.62, 0.92, 0.55);
        bow.rotation.set(0.4, 0.3, 0.3);
        for (const s of [-1, 1]) { const w = this.solid(bow, new THREE.ConeGeometry(0.24, 0.46, 4), c.accent, [s * 0.22, 0, 0], [1, 1, 0.5], INK); w.rotation.z = -s * Math.PI / 2; }
        this.solid(bow, sphere, shade(c.accent, 0.8), [0, 0, 0.02], [0.1, 0.1, 0.1], INK);
        head.add(bow);
        break;
      }
      case "stars":
        for (const s of [-1, 1]) {
          const st = this.solid(head, new THREE.OctahedronGeometry(0.17), c.accent, [s * 0.88, 0.56, 0.5], [1, 1, 0.4], INK);
          st.rotation.z = Math.PI / 4;
        }
        break;
    }
  }

  // --------------------------------------------------------------- ANIMAL
  private buildAnimal(kind: AvatarKind) {
    const S = ANIMAL[kind as keyof typeof ANIMAL];
    const sphere = new THREE.SphereGeometry(1, 40, 28);
    const head = this.head;
    const robot = kind === "robot";

    this.solid(this.root, sphere, S.skin, [0, -1.75, -0.1], robot ? [1.15, 0.85, 0.7] : [1.05, 0.95, 0.75]);
    this.solid(this.root, sphere, S.light, [0, -1.6, 0.35], [0.62, 0.55, 0.3], false);

    if (robot) {
      this.solid(head, new THREE.BoxGeometry(2, 1.6, 1.6), S.skin, [0, 0.05, 0]);
      this.solid(head, new THREE.BoxGeometry(1.6, 1.0, 0.1), 0x1d2a44, [0, 0.1, 0.8], [1, 1, 1], false);
      this.solid(head, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10), S.inner, [0, 1.05, 0]);
      this.solid(head, sphere, 0xff6b6b, [0, 1.38, 0], [0.12, 0.12, 0.12], false);
      this.solid(head, new THREE.BoxGeometry(0.2, 0.5, 0.3), S.inner, [-1.08, 0.05, 0]);
      this.solid(head, new THREE.BoxGeometry(0.2, 0.5, 0.3), S.inner, [1.08, 0.05, 0]);
    } else {
      this.solid(head, sphere, S.skin, [0, 0, 0], [1.16, 1, 1.05]);
      this.solid(head, sphere, S.light, [0, -0.3, 0.74], [kind === "fox" ? 0.6 : 0.52, 0.38, 0.28], false);
      if (kind === "cat" || kind === "fox") {
        const big = kind === "fox";
        for (const s of [-1, 1]) {
          const ear = this.solid(head, new THREE.ConeGeometry(big ? 0.4 : 0.38, big ? 0.95 : 0.7, 4), S.skin, [s * 0.7, big ? 1.1 : 0.98, 0], [1, 1, 0.55]);
          ear.rotation.z = -s * 0.35;
          const inner = this.solid(head, new THREE.ConeGeometry(0.22, big ? 0.62 : 0.42, 4), big ? S.inner : S.inner, [s * 0.68, big ? 1.04 : 0.94, 0.14], [1, 1, 0.3], false);
          inner.rotation.z = -s * 0.35;
        }
        if (kind === "cat") for (const s of [-1, 1]) for (const dy of [-0.05, 0.05, 0.15]) {
          const w = this.solid(head, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), INK, [s * 0.78, -0.3 + dy * 0.6, 0.86], [1, 1, 1], false);
          w.rotation.z = Math.PI / 2 + s * dy * 1.2;
        } else for (const s of [-1, 1]) {
          const tuft = this.solid(head, new THREE.ConeGeometry(0.2, 0.5, 4), 0xffffff, [s * 0.95, -0.28, 0.4], [1, 1, 0.4]);
          tuft.rotation.z = s * 1.2;
        }
      } else if (kind === "dog") {
        for (const s of [-1, 1]) {
          const ear = this.solid(head, new THREE.ConeGeometry(0.34, 0.6, 4), S.skin, [s * 0.74, 0.88, 0.05], [1, 1, 0.6]);
          ear.rotation.set(0.25, 0, -s * 0.5);
          const inner = this.solid(head, new THREE.ConeGeometry(0.2, 0.38, 4), S.inner, [s * 0.72, 0.85, 0.14], [1, 1, 0.3], false);
          inner.rotation.set(0.25, 0, -s * 0.5);
        }
      } else if (kind === "bear" || kind === "panda") {
        const earColor = kind === "panda" ? 0x1f1f1f : S.skin;
        for (const s of [-1, 1]) {
          this.solid(head, sphere, earColor, [s * 0.82, 0.78, -0.05], [0.32, 0.32, 0.26]);
          this.solid(head, sphere, kind === "panda" ? 0x2a2a2a : S.inner, [s * 0.82, 0.78, 0.12], [0.18, 0.18, 0.12], false);
        }
        if (kind === "panda") for (const s of [-1, 1]) {
          const patch = this.solid(head, sphere, 0x1f1f1f, [s * 0.4, 0.12, 0.84], [0.25, 0.33, 0.1], false);
          patch.rotation.z = s * 0.45;
        }
      } else {
        for (const s of [-1, 1]) {
          const ear = this.solid(head, sphere, S.skin, [s * 0.4, 1.32, -0.05], [0.25, 0.62, 0.2]);
          ear.rotation.z = -s * 0.12;
          const inner = this.solid(head, sphere, S.inner, [s * 0.4, 1.3, 0.08], [0.13, 0.44, 0.1], false);
          inner.rotation.z = -s * 0.12;
        }
      }
      this.solid(head, sphere, S.nose, [0, -0.1, 1.02], [0.1, 0.075, 0.07], false);
      for (const s of [-1, 1]) {
        const cheek = new THREE.Mesh(sphere, this.flat(0xff8aa5, 0.45));
        cheek.position.set(s * 0.68, -0.22, 0.8);
        cheek.scale.set(0.16, 0.1, 0.05);
        head.add(cheek);
      }
    }

    const eyeY = robot ? 0.18 : 0.14;
    for (const s of [-1, 1]) {
      const group = new THREE.Group();
      group.position.set(s * (robot ? 0.45 : 0.38), eyeY, robot ? 0.88 : 0.9);
      if (robot) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.06), this.flat(0x66f0ff));
        group.add(led);
        this.eyes.push({ group, pupil: led });
      } else {
        const ball = new THREE.Mesh(sphere, this.mat(0xffffff));
        ball.scale.set(0.17, 0.2, 0.1);
        const pupil = new THREE.Group();
        const dark = new THREE.Mesh(sphere, this.flat(INK));
        dark.scale.set(0.11, 0.13, 0.05);
        const shine = new THREE.Mesh(sphere, this.flat(0xffffff));
        shine.scale.setScalar(0.035);
        shine.position.set(0.035, 0.045, 0.05);
        pupil.add(dark, shine);
        pupil.position.z = 0.06;
        group.add(ball, pupil);
        this.eyes.push({ group, pupil });
      }
      head.add(group);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.04), this.flat(robot ? 0x66f0ff : INK));
      brow.position.set(s * 0.38, 0.46, 0.95);
      head.add(brow);
      this.brows.push(brow);
    }
    const mouth = new THREE.Group();
    mouth.position.set(0, robot ? -0.5 : -0.37, robot ? 0.92 : 1.05);
    this.mouth(mouth, robot);
    head.add(mouth);
    this.background(S.bg);
  }

  // ------------------------------------------------------------- ĐIỀU KHIỂN
  /** Cập nhật dữ liệu khuôn mặt; pose = null thì nhân vật tự nháy mắt và đung đưa nhẹ. */
  update(pose: FacePose | null) {
    const now = (performance.now() - this.t0) / 1000;
    let target: Record<string, number>;
    if (pose) {
      target = pose.shapes;
      const q = new THREE.Quaternion();
      new THREE.Matrix4().fromArray(pose.matrix).decompose(new THREE.Vector3(), q, new THREE.Vector3());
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
    const look = this.anime ? 0.05 : 0.07;
    // eyes[0] ở bên -x (phải của nhân vật), eyes[1] ở bên +x (trái của nhân vật)
    [1, 0].forEach((side, i) => {
      const eye = this.eyes[i];
      eye.group.scale.y = Math.max(0.06, 1 - blinks[side] * 0.94);
      if (this.kind !== "robot") eye.pupil.position.set(looks[side][0] * look * (this.anime && i === 1 ? -1 : 1), looks[side][1] * look * 1.1, this.anime ? 0.004 : 0.06);
    });

    const inner = v("browInnerUp");
    const lowers = [v("browDownLeft"), v("browDownRight")];
    const outers = [v("browOuterUpLeft"), v("browOuterUpRight")];
    const browY = this.anime ? 0.3 : 0.46;
    this.brows.forEach((b, i) => {
      const side = i === 0 ? 1 : 0;
      const sign = i === 0 ? 1 : -1;
      b.position.y = browY + inner * 0.1 + outers[side] * 0.08 - lowers[side] * 0.08;
      b.rotation.z = sign * (inner * 0.35 - lowers[side] * 0.35);
    });

    const open = v("jawOpen");
    const smile = (v("mouthSmileLeft") + v("mouthSmileRight")) / 2 - (v("mouthFrownLeft") + v("mouthFrownRight")) / 2;
    const round = Math.max(v("mouthPucker"), v("mouthFunnel"));
    const ms = this.anime ? 0.75 : 1;
    const w = (0.2 + Math.max(0, smile) * 0.08 - round * 0.09) * (this.kind === "robot" ? 1.5 : 1) * ms;
    this.mouthOpen.scale.set(w, (0.012 + open * 0.22) * ms, 0.05);
    this.mouthLip.scale.set(1 - round * 0.4, smile >= 0 ? 0.18 + smile * 0.9 : -0.18 + smile * 0.5, 1);
    this.mouthLip.position.y = 0.02 - open * 0.02;
    this.mouthLip.visible = open < 0.55 && this.kind !== "robot";
  }

  render() { this.renderer.render(this.scene, this.camera); }

  /** Chụp ảnh xem trước nhân vật (dùng cho bảng chọn bộ lọc). */
  snapshot(): string {
    for (let i = 0; i < 10; i++) this.update({ matrix: [Math.cos(0.3), 0, -Math.sin(0.3), 0, 0, 1, 0, 0, Math.sin(0.3), 0, Math.cos(0.3), 0, 0, 0, 0, 1], shapes: { mouthSmileLeft: 0.55, mouthSmileRight: 0.55 } });
    this.render();
    return this.canvas.toDataURL("image/webp", 0.85);
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of [m.material as THREE.Material | THREE.Material[] | undefined].flat()) {
        (x as THREE.MeshBasicMaterial | undefined)?.map?.dispose();
        x?.dispose();
      }
    });
    for (const t of this.disposables) t.dispose();
    this.toon.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
