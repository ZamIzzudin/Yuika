"use client";
// D235 (Batch B2): compositor scene 3D untuk preview video. Renderer
// PASSIF — tanpa orbit/selection/marquee (preview video read-only;
// interaksi tetap milik tab Sculpt). Invariant sama dengan viewer D174:
// scene dibangun dari GLB bytes kernel browser ("preview = export"),
// semua modul three di-import dinamis (chunk terpisah, bundle ramping).
//
// Beda mendasar dengan viewer: anim SINKRON JAM VIDEO —
// mixer.setTime(tLocal) per frame (function-of-t deterministik; scrub
// mundur aman), BUKAN wall-clock autoplay loop viewer (D219). Kamera
// dari spec scene (az/el/dist) + track motion (zoom = jarak, pan =
// geser target) — framing deterministik per scene, bukan interaksi.
import type { VideoScene } from "@yuika/core/video";
import { sceneMotion } from "@yuika/core/video";
import { previewSculpt } from "../sculpt/bridge";

export type SculptLayerState =
  | { state: "idle" }
  | { state: "loading"; path: string }
  | { state: "ready"; path: string; anims: string[] }
  | { state: "error"; path: string; message: string };

export interface SculptLayer {
  /** Muat source .sculpt (DSL) → scene three.js. Membuang aset lama.
   *  Return: nama track anim tersedia (untuk status UI). */
  setSource(source: string): Promise<string[]>;
  /** Ukuran css (aspect-fit player) — buffer = css × DPR. */
  resize(cssW: number, cssH: number, dpr: number): void;
  /** SATU frame pada waktu global t (detik video): kamera + anim. */
  render(scene: VideoScene, t: number): void;
  dispose(): void;
}

/** Buat layer untuk canvas WebGL yang sudah ada (ukuran diatur resize). */
export async function createSculptLayer(canvas: HTMLCanvasElement): Promise<SculptLayer> {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

  // preserveDrawingBuffer: readback canvas tetap valid setelah frame —
  // dipakai pixel-probe e2e + debugging (pola viewer D174).
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  // Tampilan studio senada viewer D205: env REDUP + ACES (metal tidak
  // silau, tidak hitam pekat).
  scene.environmentIntensity = 0.25;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight("#ffffff", "#8e959f", 0.7));
  const key = new THREE.DirectionalLight("#ffffff", 1.1);
  key.position.set(3, 5, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#ffffff", 0.35);
  fill.position.set(-3, 2, -2);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);

  let root: import("three").Group | null = null;
  let mixer: import("three").AnimationMixer | null = null;
  const clips: import("three").AnimationClip[] = [];
  const actions = new Map<string, import("three").AnimationAction>();
  let center = new THREE.Vector3(0, 0, 0);
  let radius = 1;

  function disposeRoot(): void {
    if (!root) return;
    root.traverse((o) => {
      const mesh = o as import("three").Mesh & {
        geometry?: import("three").BufferGeometry;
        material?: import("three").Material | import("three").Material[];
      };
      mesh.geometry?.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else mat?.dispose();
    });
    scene.remove(root);
    root = null;
    mixer = null;
    clips.length = 0;
    actions.clear();
  }

  return {
    async setSource(source) {
      const prev = await previewSculpt(source);
      if (!prev.ok) {
        throw new Error(prev.issues[0]?.message ?? "sculpt eval failed");
      }
      const buf = prev.glb.buffer.slice(
        prev.glb.byteOffset,
        prev.glb.byteOffset + prev.glb.byteLength,
      ) as ArrayBuffer;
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
      root = gltf;
      // GLB kernel tanpa NORMAL (D173) → hitung di sisi viewer (kosmetik).
      gltf.traverse((o) => {
        const mesh = o as import("three").Mesh & { geometry?: import("three").BufferGeometry };
        if (!mesh.geometry) return;
        if (!mesh.geometry.getAttribute("normal")) mesh.geometry.computeVertexNormals();
        const mat = mesh.material as import("three").MeshStandardMaterial | undefined;
        if (mat && !Array.isArray(mat)) mat.side = THREE.DoubleSide;
      });
      // bounds dari facts kernel (meter, Y-up) — dasar auto-frame.
      const bmin = prev.facts.boundsMin ?? [0, 0, 0];
      const bmax = prev.facts.boundsMax ?? [1, 1, 1];
      center = new THREE.Vector3(
        (bmin[0]! + bmax[0]!) / 2,
        (bmin[1]! + bmax[1]!) / 2,
        (bmin[2]! + bmax[2]!) / 2,
      );
      const dx = Math.max(bmax[0]! - bmin[0]!, 0.01);
      const dy = Math.max(bmax[1]! - bmin[1]!, 0.01);
      const dz = Math.max(bmax[2]! - bmin[2]!, 0.01);
      radius = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
      if (gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(gltf);
        clips.push(...gltf.animations);
      }
      scene.add(gltf);
      return gltf.animations.map((a) => a.name);
    },

    resize(cssW, cssH, dpr) {
      renderer.setPixelRatio(Math.min(dpr, 2));
      renderer.setSize(Math.max(1, cssW), Math.max(1, cssH), false);
      camera.aspect = cssW / Math.max(1, cssH);
      camera.updateProjectionMatrix();
    },

    render(sceneSpec, t) {
      if (!root) return;
      // background scene → clear color (canvas 2D overlay transparan).
      renderer.setClearColor(new THREE.Color(sceneSpec.background));
      // anim: hanya track yang direfer scene yang aktif (rest pose bila
      // tanpa anim); mixer.setTime = deterministik (bukan wall-clock).
      const want = sceneSpec.visual.kind === "sculpt" ? sceneSpec.visual.anim : null;
      if (mixer) {
        for (const clip of clips) {
          let a = actions.get(clip.name);
          if (!a) {
            a = mixer.clipAction(clip);
            a.loop = THREE.LoopRepeat;
            actions.set(clip.name, a);
          }
          const playing = want === clip.name;
          if (playing && !a.isRunning()) a.play();
          if (!playing && a.isRunning()) a.stop();
        }
        if (want) mixer.setTime(Math.max(0, t - sceneSpec.t0));
      }
      // kamera: spec az/el/dist + motion (zoom = jarak, pan = geser
      // target di bidang layar) — framing function-of-t.
      const m = sceneMotion(sceneSpec, t);
      const shot =
        sceneSpec.visual.kind === "sculpt" ? sceneSpec.visual.camera ?? {} : {};
      const az = ((shot.az ?? 35) * Math.PI) / 180;
      const el = ((shot.el ?? 18) * Math.PI) / 180;
      // auto-frame: radius terlihat penuh pada fov 40° (pola viewer).
      const base = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.1;
      const dist = base * (shot.dist ?? 1) * m.zoom;
      const target = new THREE.Vector3(
        center.x + m.panX * radius,
        center.y + m.panY * radius,
        center.z,
      );
      camera.position.set(
        target.x + dist * Math.cos(el) * Math.cos(az),
        target.y + dist * Math.sin(el),
        target.z + dist * Math.cos(el) * Math.sin(az),
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
    },

    dispose() {
      disposeRoot();
      renderer.dispose();
    },
  };
}
