// D174: viewer three.js untuk tab Sculpt — SEMUA modul three di-import
// dinamis (chunk terpisah; bundle awal web tidak membawa three/WASM).
// Tampilan studio: hemisphere + key + fill + environment RoomEnvironment
// (logam butuh refleksi env agar tidak hitam), ground grid halus.
// Invariant: scene dibangun dari GLB bytes hasil kernel browser
// ("preview = export"), bukan geometri tiruan.
import type { DirLight, ResolvedLights, SceneFacts } from "@yuika/sculpt/web";
import { createDroneCam } from "./drone";

export interface SculptViewer {
  /** Ganti aset: GLB bytes (dari kernel browser) → scene + auto-frame.
   *  D182: lights ter-resolusi kernel (slot yang dioverride source) —
   *  null = tampilan studio default viewer. */
  setGlb(
    glb: Uint8Array,
    facts: SceneFacts,
    lights?: ResolvedLights | null,
    opts?: { keepCamera?: boolean },
  ): Promise<void>;
  /** Kembalikan kamera ke framing default (tombol Recenter). */
  resetView(): void;
  /** Part terpilih saat ini (D180: multi-select viewer). */
  getSelection(): string[];
  /** Set seleksi dari luar (mis. tombol Clear; memicu onSelectionChange). */
  setSelection(names: string[]): void;
  /** D200: daftar joint dari GLB (extras yuikaJoint) — untuk panel pose. */
  jointControls(): JointControl[];
  /** D200: set sudut pose joint (derajat) — rotasi node di sekitar
   *  pivot (identik matrix kernel T(P)·R·T(-P)); preview live. */
  setJointPose(id: string, deg: number): void;
  /** D201: mode inspeksi — "rig" = mesh ghost + helper joint
   *  (pivot, tripod, ring rotasi, garis hierarki). Read-only. */
  setMode(mode: SculptViewMode): void;
  /** D201: data UV per part (TEXCOORD_0) untuk render 2D di tab. */
  uvCharts(): UvChart[];
  /** D202: mode kamera — "drone" = terbang bebas (W/A/S/D + Q/E,
   *  drag = look, wheel = dolly, Esc = kembali orbit); "orbit" = standar. */
  setCameraMode(mode: SculptCameraMode): void;
  /** D204: pose kamera aktif (orbit maupun drone) — eye/target/fov
   *  untuk rasterizer kernel (export view = render beneran dari
   *  sudut pandang user, cahaya dihitung ulang renderer). */
  getCameraPose(): {
    eye: [number, number, number];
    target: [number, number, number];
    fovYDeg: number;
  };
  dispose(): void;
}

/** D200: kontrol pose satu joint (dibaca dari extras yuikaJoint GLB). */
/** D201: mode view (model = shaded default; rig = inspeksi rig). */
export type SculptViewMode = "model" | "rig";

/** D202: mode kamera viewer (orbit = standar; drone = free-fly). */
export type SculptCameraMode = "orbit" | "drone";

/** D201: chart UV satu part — pasangan (u,v) per vertex triangle
 *  (urutan index; 6 angka per triangle) untuk digambar 2D. */
export interface UvChart {
  part: string;
  uvs: number[];
}

export interface JointControl {
  id: string;
  axis: "x" | "y" | "z";
  limitsDeg: [number, number];
  pivot: [number, number, number];
  /** nilai pose awal dari source (0 bila tanpa pose). */
  deg: number;
}

/** Opsi D180: pemilihan part (raycast click + marquee) di viewer. */
export interface SculptViewerOpts {
  /** Dipanggil setiap seleksi berubah (klik, ctrl+click, marquee, setSelection). */
  onSelectionChange?: (names: string[]) => void;
  /** D202: dipanggil saat mode kamera berubah dari DALAM viewer (Esc
   *  mengembalikan orbit) supaya state UI ikut sinkron. */
  onCameraModeChange?: (mode: SculptCameraMode) => void;
}

interface ViewerCtx {
  THREE: typeof import("three");
  renderer: import("three").WebGLRenderer;
  scene: import("three").Scene;
  camera: import("three").PerspectiveCamera;
  controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  root: import("three").Group | null;
  raf: number;
  ro: ResizeObserver;
  /** D180: part terpilih (nama = nama node GLB kernel). */
  sel: Set<string>;
  /** D180: mesh per part (kernel: satu mesh per part; nama node = part). */
  meshesByPart: Map<string, import("three").Mesh>;
  /** D201: mode view aktif. */
  mode: "model" | "rig";
  /** D201: group helper rig (pivot/tripod/ring/garis) — null = off. */
  rig: import("three").Group | null;
  /** D219: mixer animasi (null = GLB tanpa track). */
  mixer: import("three").AnimationMixer | null;
  /** D219: clock untuk update mixer (deterministik per delta). */
  clock: import("three").Clock | null;
}

export async function createSculptViewer(
  canvas: HTMLCanvasElement,
  opts: SculptViewerOpts = {},
): Promise<SculptViewer> {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    // readback canvas (toBlob/drawImage) tetap valid setelah frame —
    // dipakai pixel-probe e2e + debugging; biaya kecil utk viewer ini.
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  // D177: background senada canvas design/diagram (token --color-canvas,
  // gelap #1a1a1a) — sebelumnya putih #f4f6f8, tidak seirama dengan app.
  const cssVar =
    canvas.ownerDocument?.defaultView
      ?.getComputedStyle(canvas.ownerDocument.documentElement)
      .getPropertyValue("--color-canvas")
      .trim() ?? "";
  scene.background = new THREE.Color(cssVar || "#1a1a1a");

  // Studio environment (logam/roughness butuh refleksi env; tanpa ini
  // material metal= tinggi tampak hitam pekat).
  // D205: environmentIntensity REDUP (0.25) + ACES tone mapping —
  // sebelumnya IBL penuh + key/fill/rim + hemi TANPA tone mapping,
  // highlight metal ter-clip putih (preview "silau", jauh lebih terang
  // dari PNG render kernel yang hanya 3 lampu + hemi redup + gamma).
  // Tone mapping = standar tampilan PBR yang sehat.
  scene.environmentIntensity = 0.25;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const hemi = new THREE.HemisphereLight("#ffffff", "#8e959f", 0.7);
  scene.add(hemi);
  const key = new THREE.DirectionalLight("#ffffff", 1.1);
  key.position.set(3, 5, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#ffffff", 0.35);
  fill.position.set(-3, 2, -2);
  scene.add(fill);
  // D182: rim hanya dibuat saat scene mendefinisikan light (default
  // viewer studio tidak memakai rim — approx tampilan, bukan ground truth).
  let rimLight: import("three").DirectionalLight | null = null;

  // D182: terapkan light ter-resolusi kernel (approx — PNG tetap ground
  // truth). Intensitas viewer diskalakan relatif default studio supaya
  // tampilan tanpa perubahan int tetap serupa dengan sebelumnya.
  function applyLights(L: ResolvedLights): void {
    const setDir = (light: import("three").DirectionalLight, d: DirLight, baseI: number, defI: number): void => {
      const dist = 8;
      light.position.set(d.dir.x * dist, d.dir.y * dist, d.dir.z * dist);
      light.color.setRGB(d.col.r, d.col.g, d.col.b, THREE.LinearSRGBColorSpace);
      light.intensity = (baseI * d.i) / defI;
    };
    setDir(key, L.key, 1.1, 1.05);
    setDir(fill, L.fill, 0.35, 0.4);
    if (!rimLight) {
      rimLight = new THREE.DirectionalLight("#ffffff", 0.5);
      scene.add(rimLight);
    }
    setDir(rimLight, L.rim, 0.5, 0.55);
    hemi.color.setRGB(L.ambient.top.r, L.ambient.top.g, L.ambient.top.b, THREE.LinearSRGBColorSpace);
    hemi.groundColor.setRGB(
      L.ambient.bottom.r,
      L.ambient.bottom.g,
      L.ambient.bottom.b,
      THREE.LinearSRGBColorSpace,
    );
    hemi.intensity =
      2.2 * Math.max(L.ambient.top.r, L.ambient.top.g, L.ambient.top.b);
  }

  // Ground grid halus (konteks skala meter; bukan bagian ekspor). Warna
  // disesuaikan ke bg gelap D177 (garis abu gelap, bukan terang).
  const grid = new THREE.GridHelper(8, 16, 0x3a3f47, 0x282c31);
  grid.position.y = 0;
  scene.add(grid);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  camera.position.set(3, 2.2, 3);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.95;

  // ---- D180: pemilihan part (konsep paritas marquee design D139) ----
  // Click part = pilih; Ctrl/Meta+click = tambah/kurangi; Shift+drag =
  // marquee area (proyeksi layar bbox part; Shift+Ctrl+drag = aditif).
  // Drag biasa tetap orbit (OrbitControls); saat marquee aktif controls
  // dimatikan sementara agar gesture tidak memutar kamera.
  // ---- D201: mode inspeksi rig ----
  function disposeRig(): void {
    if (!ctx.rig) return;
    scene.remove(ctx.rig);
    ctx.rig.traverse((o) => {
      const any = o as import("three").Mesh & {
        geometry?: import("three").BufferGeometry;
        material?: import("three").Material,
      };
      any.geometry?.dispose?.();
      if (any.material) (Array.isArray(any.material) ? any.material : [any.material]).forEach((m) => { m.dispose(); });
    });
    ctx.rig = null;
  }

  function ghost(on: boolean): void {
    for (const mesh of ctx.meshesByPart.values()) {
      const mat = mesh.material as import("three").MeshStandardMaterial | undefined;
      if (!mat || Array.isArray(mat)) continue;
      mat.transparent = on;
      mat.opacity = on ? 0.22 : 1;
      mat.depthWrite = !on;
      mat.needsUpdate = true;
    }
  }

  function buildRig(): void {
    disposeRig();
    if (ctx.mode !== "rig" || !ctx.root) return;
    ctx.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ctx.root);
    const diag = Math.max(box.getSize(new THREE.Vector3()).length(), 0.05);
    const r = Math.max(diag * 0.012, 0.004);
    const grp = new THREE.Group();
    grp.name = "__yuika_rig";
    const line = (
      a: import("three").Vector3,
      b: import("three").Vector3,
      color: number,
      opacity = 1,
    ) => {
      const l = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([a, b]),
        new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthTest: false }),
      );
      l.renderOrder = 999;
      return l;
    };
    ctx.root.traverse((o) => {
      const j = (o.userData as { yuikaJoint?: { axis?: string; pivot?: number[]; poseDeg?: number } }).yuikaJoint;
      if (!j) return;
      const parent = o.parent;
      if (!parent) return;
      const pivotLocal = new THREE.Vector3(j.pivot?.[0] ?? 0, j.pivot?.[1] ?? 0, j.pivot?.[2] ?? 0);
      const wp = parent.localToWorld(pivotLocal.clone());
      // pivot marker (selalu terlihat menembus ghost mesh).
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(r, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xe8b04b, depthTest: false }),
      );
      marker.position.copy(wp);
      marker.renderOrder = 1001;
      grp.add(marker);
      // tripod sumbu (x merah, y hijau, z biru — konvensi three.js).
      const len = diag * 0.055;
      grp.add(line(wp, wp.clone().add(new THREE.Vector3(len, 0, 0)), 0xff5f56));
      grp.add(line(wp, wp.clone().add(new THREE.Vector3(0, len, 0)), 0x61d47a));
      grp.add(line(wp, wp.clone().add(new THREE.Vector3(0, 0, len)), 0x59a7ff));
      // ring rotasi (bidang ⊥ axis) + penanda sudut pose saat ini.
      const axis = new THREE.Vector3(
        j.axis === "x" ? 1 : 0,
        j.axis === "y" ? 1 : 0,
        j.axis === "z" ? 1 : 0,
      );
      const u = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      u.crossVectors(axis, u).normalize();
      const w2 = new THREE.Vector3().crossVectors(axis, u);
      const R = diag * 0.085;
      const ringPts: import("three").Vector3[] = [];
      for (let t = 0; t <= 48; t++) {
        const th = (t / 48) * Math.PI * 2;
        ringPts.push(wp.clone().add(u.clone().multiplyScalar(Math.cos(th) * R)).add(w2.clone().multiplyScalar(Math.sin(th) * R)));
      }
      const ring = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(ringPts),
        new THREE.LineBasicMaterial({ color: 0xe8b04b, transparent: true, opacity: 0.4, depthTest: false }),
      );
      ring.renderOrder = 998;
      grp.add(ring);
      const deg = j.poseDeg ?? 0;
      const rad = (deg * Math.PI) / 180;
      grp.add(
        line(
          wp,
          wp.clone().add(u.clone().multiplyScalar(Math.cos(rad) * R)).add(w2.clone().multiplyScalar(Math.sin(rad) * R)),
          0xf4d78a,
        ),
      );
      // garis hierarki: part parent → pivot → part child.
      const parentMesh = parent as import("three").Mesh;
      if (parentMesh.geometry) {
        const pb = new THREE.Box3().setFromObject(parentMesh);
        const pc = pb.getCenter(new THREE.Vector3());
        grp.add(line(pc, wp, 0x8e959f, 0.5));
      }
      const child = o.children[0] as import("three").Mesh | undefined;
      if (child?.geometry) {
        const cb = new THREE.Box3().setFromObject(child);
        const cc = cb.getCenter(new THREE.Vector3());
        grp.add(line(wp, cc, 0xe8b04b, 0.8));
      }
    });
    scene.add(grp);
    ctx.rig = grp;
  }

  const emitSel = (): void => {
    opts.onSelectionChange?.([...ctx.sel].sort());
  };

  function applyHighlight(): void {
    for (const [name, mesh] of ctx.meshesByPart) {
      const mat = mesh.material as import("three").MeshStandardMaterial | undefined;
      if (!mat || Array.isArray(mat)) continue;
      if (ctx.sel.has(name)) {
        if (mesh.userData.origEmissive === undefined) {
          mesh.userData.origEmissive = mat.emissive.getHex();
          mesh.userData.origEmissiveIntensity = mat.emissiveIntensity;
        }
        mat.emissive.setHex(0x007cf7);
        mat.emissiveIntensity = 0.35;
      } else if (mesh.userData.origEmissive !== undefined) {
        mat.emissive.setHex(mesh.userData.origEmissive);
        mat.emissiveIntensity = mesh.userData.origEmissiveIntensity;
      }
    }
  }

  function rebuildPartMap(): void {
    ctx.meshesByPart.clear();
    if (!ctx.root) return;
    ctx.root.traverse((o) => {
      const mesh = o as import("three").Mesh;
      if (mesh.geometry && mesh.name && !ctx.meshesByPart.has(mesh.name)) {
        ctx.meshesByPart.set(mesh.name, mesh);
      }
    });
    // seleksi hanya berisi part yang masih ada (file berganti/eval ulang)
    const keep = [...ctx.sel].filter((n) => ctx.meshesByPart.has(n));
    ctx.sel.clear();
    for (const n of keep) ctx.sel.add(n);
  }

  function clickSelect(e: PointerEvent, additive: boolean): void {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ctx.root ? ray.intersectObject(ctx.root, true) : [];
    const hit = hits.find((h) => ctx.meshesByPart.has(h.object.name));
    const name = hit ? hit.object.name : null;
    if (!name) {
      if (!additive && ctx.sel.size > 0) {
        ctx.sel.clear();
        applyHighlight();
        emitSel();
      }
      return;
    }
    if (additive) {
      if (ctx.sel.has(name)) ctx.sel.delete(name);
      else ctx.sel.add(name);
    } else {
      ctx.sel.clear();
      ctx.sel.add(name);
    }
    applyHighlight();
    emitSel();
  }

  function marqueeSelect(
    a: { x: number; y: number },
    b: PointerEvent,
    additive: boolean,
  ): void {
    const rect = canvas.getBoundingClientRect();
    const x0 = Math.min(a.x, b.clientX) - rect.left;
    const x1 = Math.max(a.x, b.clientX) - rect.left;
    const y0 = Math.min(a.y, b.clientY) - rect.top;
    const y1 = Math.max(a.y, b.clientY) - rect.top;
    const v = new THREE.Vector3();
    const hit: string[] = [];
    for (const [name, mesh] of ctx.meshesByPart) {
      const box = new THREE.Box3().setFromObject(mesh);
      let inside = false;
      // 8 sudut bbox + pusat → proyeksi layar; satu saja masuk = terpilih.
      for (let ci = 0; ci <= 8 && !inside; ci++) {
        v.set(
          ci === 8 ? (box.min.x + box.max.x) / 2 : ci & 1 ? box.max.x : box.min.x,
          ci === 8 ? (box.min.y + box.max.y) / 2 : ci & 2 ? box.max.y : box.min.y,
          ci === 8 ? (box.min.z + box.max.z) / 2 : ci & 4 ? box.max.z : box.min.z,
        );
        v.project(camera);
        if (v.z < -1 || v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * rect.width;
        const sy = (-v.y * 0.5 + 0.5) * rect.height;
        if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) inside = true;
      }
      if (inside) hit.push(name);
    }
    if (!additive) ctx.sel.clear();
    for (const n of hit) ctx.sel.add(n);
    applyHighlight();
    emitSel();
  }

  // ---- D202: kamera drone (free-fly; modul ./drone.ts) ----
  // Viewer: look dari drag, toggle enter/exit, target orbit saat keluar;
  // modul: keyboard/wheel/hover/blur + gerak per frame.
  const drone = createDroneCam({
    THREE,
    camera,
    canvas,
    onExit: exitDrone,
  });

  function enterDrone(): void {
    drone.enter();
    controls.enabled = false;
  }

  function exitDrone(): void {
    drone.deactivate();
    // Orbit butuh target: arahkan ke pusat model (fallback origin);
    // posisi kamera tetap di posisi drone terakhir (user bisa Recenter).
    if (ctx.root) {
      const b = new THREE.Box3().setFromObject(ctx.root);
      controls.target.copy(b.getCenter(new THREE.Vector3()));
    } else controls.target.set(0, 0, 0);
    controls.enabled = true;
    controls.update();
    opts.onCameraModeChange?.("orbit");
  }
  let down: {
    x: number;
    y: number;
    marquee: boolean;
    moved: boolean;
    drone: boolean;
    lx: number;
    ly: number;
  } | null = null;
  let overlay: HTMLDivElement | null = null;

  function overlayStyle(x0: number, y0: number, w: number, h: number): void {
    if (!overlay) return;
    overlay.style.left = `${x0}px`;
    overlay.style.top = `${y0}px`;
    overlay.style.width = `${w}px`;
    overlay.style.height = `${h}px`;
  }

  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    if (e.shiftKey && ctx.meshesByPart.size > 0) {
      down = { x: e.clientX, y: e.clientY, marquee: true, moved: false, drone: false, lx: e.clientX, ly: e.clientY };
      controls.enabled = false;
      overlay = canvas.ownerDocument.createElement("div");
      Object.assign(overlay.style, {
        position: "absolute",
        border: "1px solid #007cf7",
        background: "rgba(0, 124, 247, 0.08)",
        pointerEvents: "none",
        zIndex: "30",
        left: "0px",
        top: "0px",
      });
      canvas.parentElement?.appendChild(overlay);
      const rect = canvas.getBoundingClientRect();
      overlayStyle(e.clientX - rect.left, e.clientY - rect.top, 0, 0);
    } else {
      down = { x: e.clientX, y: e.clientY, marquee: false, moved: false, drone: drone.active(), lx: e.clientX, ly: e.clientY };
    }
  };

  const onMove = (e: PointerEvent): void => {
    if (!down) return;
    if (down.drone) {
      const dx = e.clientX - down.lx;
      const dy = e.clientY - down.ly;
      down.lx = e.clientX;
      down.ly = e.clientY;
      if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 6) down.moved = true;
      if (dx !== 0 || dy !== 0) drone.look(dx, dy);
      return;
    }
    if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 6) down.moved = true;
    if (down.marquee && overlay) {
      const rect = canvas.getBoundingClientRect();
      overlayStyle(
        Math.min(down.x, e.clientX) - rect.left,
        Math.min(down.y, e.clientY) - rect.top,
        Math.abs(e.clientX - down.x),
        Math.abs(e.clientY - down.y),
      );
    }
  };

  const onUp = (e: PointerEvent): void => {
    if (!down) return;
    const start = down;
    const wasClick = !down.moved;
    down = null;
    if (start.marquee) {
      controls.enabled = !drone.active();
      overlay?.remove();
      overlay = null;
    }
    if (wasClick) {
      clickSelect(e, e.ctrlKey || e.metaKey || e.shiftKey);
    } else if (start.marquee) {
      marqueeSelect(start, e, e.ctrlKey || e.metaKey);
    }
  };

  const onCancel = (): void => {
    down = null;
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
    controls.enabled = !drone.active();
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);



  const ctx: ViewerCtx = {
    THREE,
    renderer,
    scene,
    camera,
    controls,
    root: null,
    raf: 0,
    ro: new ResizeObserver(() => void resize()),
    sel: new Set<string>(),
    meshesByPart: new Map(),
    mode: "model",
    rig: null,
    mixer: null,
    clock: null,
  };

  function resize(): void {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  ctx.ro.observe(canvas);
  resize();

  const loop = (): void => {
    ctx.raf = requestAnimationFrame(loop);
    // D219: playback anim GLB (LoopRepeat; delta clock).
    if (ctx.mixer && ctx.clock) ctx.mixer.update(ctx.clock.getDelta());
    // D202: drone aktif = gerak manual; selain itu orbit damping.
    if (!drone.tick()) controls.update();
    renderer.render(scene, camera);
  };
  loop();

  function disposeRoot(): void {
    if (ctx.mixer) {
      // D219: hentikan semua action sebelum ganti aset.
      ctx.mixer.stopAllAction();
      ctx.mixer = null;
    }
    if (!ctx.root) return;
    ctx.root.traverse((o) => {
      const mesh = o as import("three").Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as import("three").Material | import("three").Material[] | undefined;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else mat?.dispose();
    });
    scene.remove(ctx.root);
    ctx.root = null;
  }

  function frame(facts: SceneFacts): void {
    // Auto-frame dari bounds facts (Y-up, meter) — kamera az 35°, el 18°
    // (sudut default render studio kernel → tampilan awal konsisten dgn PNG).
    const bmin = facts.boundsMin ?? [0, 0, 0];
    const bmax = facts.boundsMax ?? [1, 1, 1];
    const cx = (bmin[0] + bmax[0]) / 2;
    const cy = (bmin[1] + bmax[1]) / 2;
    const cz = (bmin[2] + bmax[2]) / 2;
    const dx = Math.max(bmax[0] - bmin[0], 0.01);
    const dy = Math.max(bmax[1] - bmin[1], 0.01);
    const dz = Math.max(bmax[2] - bmin[2], 0.01);
    const radius = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
    const dist = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.1;
    // D202: kecepatan drone proporsional ukuran model (meter/detik).
    drone.setSpeed(Math.max(radius * 1.8, 0.25));
    const az = (35 * Math.PI) / 180;
    const el = (18 * Math.PI) / 180;
    camera.position.set(
      cx + dist * Math.cos(el) * Math.cos(az),
      cy + dist * Math.sin(el),
      cz + dist * Math.cos(el) * Math.sin(az),
    );
    controls.target.set(cx, cy, cz);
    controls.update();
  }

  return {
    async setGlb(glb, facts, lights, opts) {
      const buf = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer;
      const gltf = await new Promise<
        import("three").Group & { animations: import("three").AnimationClip[] }
      >((resolve, reject) => {
        new GLTFLoader().parse(
          buf,
          "",
          (g) => resolve(Object.assign(g.scene, { animations: g.animations })),
          (e) => reject(e),
        );
      });
      disposeRoot();
      ctx.root = gltf;
      // D182: light ter-resolusi kernel (slot dioverride source) → approx
      // di viewer; tanpa baris light (null) tampilan studio default.
      if (lights) applyLights(lights);
      // GLB kernel tidak menyimpan NORMAL (D173: POSITION+indices saja) →
      // hitung normal di sisi viewer (kosmetik; GLB tetap identik byte).
      gltf.traverse((o) => {
        const mesh = o as import("three").Mesh & { geometry?: import("three").BufferGeometry };
        if (!mesh.geometry) return;
        if (!mesh.geometry.getAttribute("normal")) mesh.geometry.computeVertexNormals();
        const mat = mesh.material as import("three").MeshStandardMaterial | undefined;
        if (mat && !Array.isArray(mat)) mat.side = THREE.DoubleSide;
      });
      // D219: track anim dari GLB → autoplay loop (rest pose saat pause).
      if (gltf.animations.length > 0) {
        ctx.mixer = new THREE.AnimationMixer(gltf);
        ctx.clock ??= new THREE.Clock();
        for (const clip of gltf.animations) {
          const action = ctx.mixer.clipAction(clip);
          action.loop = THREE.LoopRepeat;
          action.play();
        }
      }
      scene.add(gltf);
      rebuildPartMap();
      applyHighlight();
      emitSel();
      // D230: reload progressif (file sama di-rewrite persona mid-turn)
      // → kamera user dipertahankan supaya aset terlihat TUMBUH dari
      // sudut yang sama; ganti file (sel lain) tetap auto-frame.
      if (opts?.keepCamera !== true) frame(facts);
      // D201: mode rig aktif → ghost + helper dibangun ulang.
      if (ctx.mode === "rig") {
        ghost(true);
        buildRig();
      }
    },
    jointControls() {
      const out: JointControl[] = [];
      if (!ctx.root) return out;
      ctx.root.traverse((o) => {
        const j = (o.userData as { yuikaJoint?: {
          axis?: string;
          limitsDeg?: number[];
          pivot?: number[];
          poseDeg?: number;
        } }).yuikaJoint;
        if (!j) return;
        out.push({
          id: o.name,
          axis: j.axis === "x" || j.axis === "z" ? j.axis : "y",
          limitsDeg: [j.limitsDeg?.[0] ?? 0, j.limitsDeg?.[1] ?? 0],
          pivot: [j.pivot?.[0] ?? 0, j.pivot?.[1] ?? 0, j.pivot?.[2] ?? 0],
          deg: j.poseDeg ?? 0,
        });
      });
      return out;
    },
    setJointPose(id: string, deg: number) {
      if (!ctx.root) return;
      ctx.root.traverse((o) => {
        if (o.name !== id) return;
        const j = (o.userData as { yuikaJoint?: { axis?: string; pivot?: number[] } }).yuikaJoint;
        if (!j) return;
        // M = T(P)·R·T(-P) — rotasi node di sekitar pivot, identik
        // dengan matrix kernel (poseNodeMatrix); mesh buffer tak disentuh.
        const px = j.pivot?.[0] ?? 0;
        const py = j.pivot?.[1] ?? 0;
        const pz = j.pivot?.[2] ?? 0;
        const axisVec = new THREE.Vector3(
          j.axis === "x" ? 1 : 0,
          j.axis === "y" ? 1 : 0,
          j.axis === "z" ? 1 : 0,
        );
        const m = new THREE.Matrix4().makeTranslation(px, py, pz);
        m.multiply(new THREE.Matrix4().makeRotationAxis(axisVec, (deg * Math.PI) / 180));
        m.multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
        o.matrixAutoUpdate = false;
        o.matrix.copy(m);
        o.updateMatrixWorld(true);
      });
      // D201: penanda sudut pose di helper ikut berganti.
      if (ctx.mode === "rig") buildRig();
    },
    setMode(mode) {
      ctx.mode = mode;
      ghost(mode === "rig");
      if (mode === "rig") buildRig();
      else disposeRig();
    },
    setCameraMode(mode) {
      if (mode === "drone") enterDrone();
      else exitDrone();
    },
    getCameraPose() {
      const eye = camera.position;
      let target = controls.target.clone();
      if (drone.active()) {
        // drone: arah pandang user — proyeksikan sejauh jarak kamera ke
        // pusat scene (atau 2x radius) supaya basis kamera rasterizer
        // menghadap ke mana user menatap, bukan ke pusat orbit.
        const fwd = camera.getWorldDirection(new THREE.Vector3());
        const c = ctx.root
          ? new THREE.Box3().setFromObject(ctx.root).getCenter(new THREE.Vector3())
          : new THREE.Vector3();
        const d = Math.max(camera.position.distanceTo(c), 0.5);
        target = camera.position.clone().addScaledVector(fwd, d);
      }
      const r = (v: import("three").Vector3): [number, number, number] => [
        Math.round(v.x * 1000) / 1000,
        Math.round(v.y * 1000) / 1000,
        Math.round(v.z * 1000) / 1000,
      ];
      return { eye: r(eye), target: r(target), fovYDeg: camera.fov };
    },
    uvCharts() {
      const out: UvChart[] = [];
      for (const [part, mesh] of ctx.meshesByPart) {
        const geo = mesh.geometry;
        const uv = geo.getAttribute("uv");
        const idx = geo.getIndex();
        if (!uv || !idx) continue;
        const uvs: number[] = [];
        for (let t = 0; t < idx.count; t += 3) {
          for (let k = 0; k < 3; k++) {
            const vi = idx.getX(t + k);
            uvs.push(uv.getX(vi), uv.getY(vi));
          }
        }
        if (uvs.length > 0) out.push({ part, uvs });
      }
      return out;
    },
    resetView() {
      if (ctx.root) {
        const box = new THREE.Box3().setFromObject(ctx.root);
        const bmin = box.min;
        const bmax = box.max;
        frame({
          parts: [],
          lights: [],
          totalTris: 0,
          boundsMin: [bmin.x, bmin.y, bmin.z],
          boundsMax: [bmax.x, bmax.y, bmax.z],
          heightM: null,
          footprintM: null,
          uv: "planar",
          tex: null,
          renderVersion: 0,
          placement: { note: "viewer-side frame helper, not kernel facts", floating: [], intersecting: [], outsideParent: [] },
          joints: [],
        });
      } else {
        controls.target.set(0, 0, 0);
        controls.update();
      }
    },
    getSelection(): string[] {
      return [...ctx.sel].sort();
    },
    setSelection(names: string[]) {
      ctx.sel.clear();
      for (const n of names) {
        if (ctx.meshesByPart.has(n)) ctx.sel.add(n);
      }
      applyHighlight();
      emitSel();
    },
    dispose() {
      cancelAnimationFrame(ctx.raf);
      ctx.ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      drone.dispose();
      onCancel();
      disposeRig();
      disposeRoot();
      controls.dispose();
      renderer.dispose();
    },
  };
}
