// D174: viewer three.js untuk tab Sculpt — SEMUA modul three di-import
// dinamis (chunk terpisah; bundle awal web tidak membawa three/WASM).
// Tampilan studio: hemisphere + key + fill + environment RoomEnvironment
// (logam butuh refleksi env agar tidak hitam), ground grid halus.
// Invariant: scene dibangun dari GLB bytes hasil kernel browser
// ("preview = export"), bukan geometri tiruan.
import type { SceneFacts } from "@yuika/sculpt/web";

export interface SculptViewer {
  /** Ganti aset: GLB bytes (dari kernel browser) → scene + auto-frame. */
  setGlb(glb: Uint8Array, facts: SceneFacts): Promise<void>;
  /** Kembalikan kamera ke framing default (tombol Recenter). */
  resetView(): void;
  dispose(): void;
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
}

export async function createSculptViewer(canvas: HTMLCanvasElement): Promise<SculptViewer> {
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
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight("#ffffff", "#8e959f", 0.7);
  scene.add(hemi);
  const key = new THREE.DirectionalLight("#ffffff", 1.1);
  key.position.set(3, 5, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#ffffff", 0.35);
  fill.position.set(-3, 2, -2);
  scene.add(fill);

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

  const ctx: ViewerCtx = {
    THREE,
    renderer,
    scene,
    camera,
    controls,
    root: null,
    raf: 0,
    ro: new ResizeObserver(() => void resize()),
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
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  function disposeRoot(): void {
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
    async setGlb(glb, facts) {
      const buf = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer;
      const gltf = await new Promise<import("three").Group>((resolve, reject) => {
        new GLTFLoader().parse(buf, "", (g) => resolve(g.scene), (e) => reject(e));
      });
      disposeRoot();
      ctx.root = gltf;
      // GLB kernel tidak menyimpan NORMAL (D173: POSITION+indices saja) →
      // hitung normal di sisi viewer (kosmetik; GLB tetap identik byte).
      gltf.traverse((o) => {
        const mesh = o as import("three").Mesh & { geometry?: import("three").BufferGeometry };
        if (!mesh.geometry) return;
        if (!mesh.geometry.getAttribute("normal")) mesh.geometry.computeVertexNormals();
        const mat = mesh.material as import("three").MeshStandardMaterial | undefined;
        if (mat && !Array.isArray(mat)) mat.side = THREE.DoubleSide;
      });
      scene.add(gltf);
      frame(facts);
    },
    resetView() {
      if (ctx.root) {
        const box = new THREE.Box3().setFromObject(ctx.root);
        const bmin = box.min;
        const bmax = box.max;
        frame({
          parts: [],
          totalTris: 0,
          boundsMin: [bmin.x, bmin.y, bmin.z],
          boundsMax: [bmax.x, bmax.y, bmax.z],
          heightM: null,
          footprintM: null,
        });
      } else {
        controls.target.set(0, 0, 0);
        controls.update();
      }
    },
    dispose() {
      cancelAnimationFrame(ctx.raf);
      ctx.ro.disconnect();
      disposeRoot();
      controls.dispose();
      renderer.dispose();
    },
  };
}
