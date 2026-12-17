"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { ArrowLeft, RotateCcw, Sparkles, Trophy } from "lucide-react";

type Difficulty = "EASY" | "MEDIUM" | "CHALLENGE";

interface DifficultyConfig {
  label: string;
  throws: number;
  pegRadius: number;
  currentStrength: number;
  pointsPerRing: number;
  desc: string;
}

const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  EASY: {
    label: "Easy",
    throws: 8,
    pegRadius: 0.72,
    currentStrength: 0.0,
    pointsPerRing: 10,
    desc: "Wide peg capture, calm water",
  },
  MEDIUM: {
    label: "Medium",
    throws: 10,
    pegRadius: 0.56,
    currentStrength: 0.35,
    pointsPerRing: 15,
    desc: "Gentle cross-current, balanced aim",
  },
  CHALLENGE: {
    label: "Challenge",
    throws: 10,
    pegRadius: 0.44,
    currentStrength: 0.65,
    pointsPerRing: 25,
    desc: "Tight peg tolerance & swirling current",
  },
};

const RING_COLORS = ["#365CFF", "#7551E8", "#F39A43", "#C9EA45", "#E9A8C9"];

interface ActiveProjectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  active: boolean;
  resolved: boolean;
  enteredWater: boolean;
}

interface LandedRingAnim {
  mesh: THREE.Mesh;
  targetY: number;
  settled: boolean;
}

interface SplashDrop {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

const WATER_VERTEX_SHADER = `
  uniform float uTime;
  uniform vec2 uRippleOrigin;
  uniform float uRippleAge;
  uniform float uMotionScale;
  varying vec2 vUv;
  varying float vWaveHeight;
  varying float vRippleRing;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle layered ocean/tank surface waves
    float w1 = sin(pos.x * 1.85 + uTime * 1.45) * cos(pos.y * 1.45 + uTime * 1.1) * 0.045;
    float w2 = sin((pos.x + pos.y) * 3.1 - uTime * 2.05) * 0.022;

    // Expanding circular ripple around ring water entry / splash point
    float dist = distance(pos.xy, uRippleOrigin);
    float ringWave = 0.0;
    if (uRippleAge >= 0.0 && uRippleAge < 2.2) {
      float waveFront = uRippleAge * 2.6;
      float envelope = exp(-abs(dist - waveFront) * 3.2) * exp(-uRippleAge * 1.45);
      ringWave = sin((dist - waveFront) * 14.0) * 0.085 * envelope;
    }

    float height = (w1 + w2 + ringWave) * uMotionScale;
    pos.z += height;

    vWaveHeight = height;
    vRippleRing = abs(ringWave);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const WATER_FRAGMENT_SHADER = `
  uniform float uTime;
  varying vec2 vUv;
  varying float vWaveHeight;
  varying float vRippleRing;

  void main() {
    // Crystal aqua gradient with bright Fresnel sky highlights
    vec3 deepAqua = vec3(0.384, 0.725, 0.941);   // #62B9F0
    vec3 paleAqua = vec3(0.89, 0.96, 1.0);       // #E3F5FF
    float fresnel = pow(abs(vUv.x - 0.5) * 1.6, 1.6) * 0.25 + pow(abs(vUv.y - 0.5) * 1.6, 1.6) * 0.2;

    float crest = smoothstep(-0.02, 0.06, vWaveHeight);
    vec3 baseCol = mix(deepAqua, paleAqua, clamp(crest * 0.65 + fresnel, 0.0, 1.0));

    // Specular shimmer + splash foam highlight
    float foam = smoothstep(0.015, 0.06, vRippleRing);
    vec3 col = mix(baseCol, vec3(1.0), clamp(foam * 0.75 + crest * 0.2, 0.0, 1.0));
    float alpha = clamp(0.28 + crest * 0.14 + foam * 0.28 + fresnel * 0.15, 0.22, 0.65);

    gl_FragColor = vec4(col, alpha);
  }
`;

const CAUSTICS_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CAUSTICS_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec2 uRippleOrigin;
  uniform float uRippleAge;
  varying vec2 vUv;

  float causticPattern(vec2 p, float t) {
    vec2 i = p;
    float c = 0.0;
    float inten = 0.055;
    for (int n = 0; n < 3; n++) {
      float fn = float(n + 1);
      float time = t * (0.45 - 0.12 * fn);
      i = p + vec2(
        cos(time - i.x) + sin(time + i.y),
        sin(time - i.y) + cos(time + i.x)
      );
      c += 1.0 / max(0.2, length(vec2(p.x / (sin(i.x + time) / inten), p.y / (cos(i.y + time) / inten))));
    }
    c /= 3.0;
    c = clamp(1.15 - pow(c, 1.25), 0.0, 1.0);
    return pow(c, 3.2);
  }

  void main() {
    vec2 p = vUv * 4.2;
    float caustics = causticPattern(p, uTime);

    // Subtle localized ripple brightening above porcelain bed
    vec2 worldXZ = vec2((vUv.x - 0.5) * 6.5, (vUv.y - 0.5) * 5.9 - 1.6);
    float splashGlow = 0.0;
    if (uRippleAge >= 0.0 && uRippleAge < 2.2) {
      float d = distance(worldXZ, vec2(uRippleOrigin.x, -uRippleOrigin.y - 1.6));
      splashGlow = exp(-abs(d - uRippleAge * 1.9) * 2.5) * exp(-uRippleAge * 1.5) * 0.32;
    }

    vec3 porcelain = vec3(0.955, 0.985, 1.0);
    vec3 skyTint = vec3(0.42, 0.76, 0.97);
    vec3 col = mix(porcelain, skyTint, clamp(caustics * 0.42 + splashGlow, 0.0, 0.6));
    gl_FragColor = vec4(col, 0.88);
  }
`;

export function WaterRingToss3DGame() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>("EASY");
  const [score, setScore] = useState(0);
  const [landedCount, setLandedCount] = useState(0);
  const [throwsUsed, setThrowsUsed] = useState(0);
  const [statusBanner, setStatusBanner] = useState(
    "Drag anywhere inside the water tank and release to toss a ring!"
  );
  const [roundDone, setRoundDone] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const gameRef = useRef({
    difficulty: "EASY" as Difficulty,
    throwsUsed: 0,
    landedCount: 0,
    score: 0,
    isDragging: false,
    dragStart: { x: 0, y: 0 },
    aimYaw: 0, // -0.65 .. 0.65
    aimPower: 0.62, // 0.3 .. 1.0
    projectile: null as ActiveProjectile | null,
    resetRequested: false,
  });

  const cfg = DIFFICULTIES[difficulty];
  const throwsRemaining = Math.max(0, cfg.throws - throwsUsed);
  const accuracyPct = throwsUsed > 0 ? Math.round((landedCount / throwsUsed) * 100) : 0;

  const resetRound = useCallback((nextDiff?: Difficulty) => {
    const targetDiff = nextDiff ?? gameRef.current.difficulty;
    gameRef.current.difficulty = targetDiff;
    gameRef.current.throwsUsed = 0;
    gameRef.current.landedCount = 0;
    gameRef.current.score = 0;
    gameRef.current.aimYaw = 0;
    gameRef.current.aimPower = 0.62;
    gameRef.current.resetRequested = true;
    setDifficulty(targetDiff);
    setScore(0);
    setLandedCount(0);
    setThrowsUsed(0);
    setRoundDone(false);
    setStatusBanner("Drag & release (or use Arrow keys + Space) to toss rings onto the pegs!");
  }, []);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const width = container.clientWidth || 720;
    const height = Math.max(360, container.clientHeight || 440);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#e6f4fd", 0.042);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 50);
    camera.position.set(0, 2.55, 6.9);
    camera.lookAt(0, 0.15, -1.6);

    const disposables: Array<{ dispose: () => void }> = [];

    // Studio & Underwater Reflection Lighting
    const hemi = new THREE.HemisphereLight("#ffffff", "#62B9F0", 1.9);
    scene.add(hemi);

    const topLight = new THREE.DirectionalLight("#ffffff", 1.45);
    topLight.position.set(3, 8, 5);
    scene.add(topLight);

    const aquaGlow = new THREE.PointLight("#62B9F0", 1.6, 18);
    aquaGlow.position.set(-2.5, 1.8, 1);
    scene.add(aquaGlow);

    // Porcelain Tank Floor + Animated GLSL Light Caustics Overlay
    const tankFloorGeo = new THREE.BoxGeometry(6.8, 0.25, 6.2);
    const tankFloorMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.38,
      metalness: 0.04,
    });
    const tankFloor = new THREE.Mesh(tankFloorGeo, tankFloorMat);
    tankFloor.position.set(0, -1.35, -1.6);
    scene.add(tankFloor);

    const causticsUniforms = {
      uTime: { value: 0 },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
      uRippleAge: { value: 10 },
    };
    const causticsGeo = new THREE.PlaneGeometry(6.6, 6.0);
    const causticsMat = new THREE.ShaderMaterial({
      uniforms: causticsUniforms,
      vertexShader: CAUSTICS_VERTEX_SHADER,
      fragmentShader: CAUSTICS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const causticsFloor = new THREE.Mesh(causticsGeo, causticsMat);
    causticsFloor.rotation.x = -Math.PI / 2;
    causticsFloor.position.set(0, -1.22, -1.6);
    scene.add(causticsFloor);

    // Crystal Glass Chamber Walls
    const glassWallGeo = new THREE.BoxGeometry(6.8, 4.2, 6.2);
    const glassWallMat = new THREE.MeshPhysicalMaterial({
      color: "#62B9F0",
      roughness: 0.1,
      metalness: 0.02,
      transmission: 0.68,
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
    });
    const glassTank = new THREE.Mesh(glassWallGeo, glassWallMat);
    glassTank.position.set(0, 0.65, -1.6);
    scene.add(glassTank);

    // Animated GLSL Water Surface with Expanding Ring-Entry Ripples
    const waterSurfaceY = 2.35;
    const waterUniforms = {
      uTime: { value: 0 },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
      uRippleAge: { value: 10 },
      uMotionScale: { value: reducedMotion ? 0.25 : 1.0 },
    };
    const waterSurfaceGeo = new THREE.PlaneGeometry(6.6, 6.0, 42, 42);
    const waterSurfaceMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waterSurface = new THREE.Mesh(waterSurfaceGeo, waterSurfaceMat);
    waterSurface.rotation.x = -Math.PI / 2;
    waterSurface.position.set(0, waterSurfaceY, -1.6);
    scene.add(waterSurface);

    // Three Target Pegs at Varied Depths
    const pegSpecs: Array<{ pos: [number, number, number]; color: string }> = [
      { pos: [-1.7, -0.35, -1.85], color: "#365CFF" },
      { pos: [0, -0.25, -2.55], color: "#7551E8" },
      { pos: [1.7, -0.35, -1.85], color: "#F39A43" },
    ];
    const pegGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.8, 20);
    const pegBaseGeo = new THREE.CylinderGeometry(0.45, 0.5, 0.14, 24);
    const pegBaseMat = new THREE.MeshStandardMaterial({ color: "#e8e8e6", roughness: 0.4 });
    const pegHeights: number[] = [0, 0, 0];
    const pegMeshes: THREE.Mesh[] = [];
    const pegMats: THREE.MeshStandardMaterial[] = [];

    for (const spec of pegSpecs) {
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.26,
        metalness: 0.08,
      });
      const peg = new THREE.Mesh(pegGeo, mat);
      peg.position.set(...spec.pos);
      scene.add(peg);
      pegMeshes.push(peg);
      pegMats.push(mat);

      const pad = new THREE.Mesh(pegBaseGeo, pegBaseMat);
      pad.position.set(spec.pos[0], -1.16, spec.pos[2]);
      scene.add(pad);
    }

    // Floating Underwater Air Bubbles (InstancedMesh)
    const bubbleCount = 44;
    const bubbleGeo = new THREE.SphereGeometry(0.058, 12, 12);
    const bubbleMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      roughness: 0.08,
      transmission: 0.72,
      transparent: true,
      opacity: 0.62,
    });
    const bubblesInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
    scene.add(bubblesInst);

    const bubbleSeeds = Array.from({ length: bubbleCount }, (_, i) => ({
      x: -3.0 + ((i * 1.43) % 6.0),
      y: -1.1 + ((i * 0.73) % 3.2),
      z: -4.2 + ((i * 1.07) % 4.8),
      speed: 0.4 + (i % 5) * 0.16,
      scale: 0.55 + (i % 3) * 0.38,
      phase: i * 0.72,
    }));

    // Water Splash Droplets / Bubbles at Entry & Peg Landings (InstancedMesh)
    const splashCount = 26;
    const splashGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const splashMat = new THREE.MeshPhysicalMaterial({
      color: "#e6f4fd",
      roughness: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    scene.add(splashInst);

    const splashDrops: SplashDrop[] = Array.from({ length: splashCount }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.9,
      scale: 1,
    }));

    const triggerSplash = (originX: number, originY: number, originZ: number, upward: boolean) => {
      // Trigger radial shader ripple centered cleanly on water plane (local plane coords: X = worldX, Y = -(worldZ + 1.6))
      waterUniforms.uRippleOrigin.value.set(originX, -(originZ + 1.6));
      waterUniforms.uRippleAge.value = 0;
      causticsUniforms.uRippleOrigin.value.set(originX, -(originZ + 1.6));
      causticsUniforms.uRippleAge.value = 0;

      if (reducedMotion) return;
      for (let i = 0; i < splashDrops.length; i++) {
        const angle = (i / splashDrops.length) * Math.PI * 2;
        const speed = 0.85 + Math.random() * 1.1;
        splashDrops[i].active = true;
        splashDrops[i].pos.set(
          originX + Math.cos(angle) * 0.18,
          originY,
          originZ + Math.sin(angle) * 0.18
        );
        splashDrops[i].vel.set(
          Math.cos(angle) * speed,
          upward ? 1.4 + Math.random() * 1.2 : 0.7 + Math.random() * 0.7,
          Math.sin(angle) * speed
        );
        splashDrops[i].life = 0;
        splashDrops[i].maxLife = 0.65 + Math.random() * 0.35;
        splashDrops[i].scale = 0.65 + Math.random() * 0.75;
      }
    };

    // Aiming Trajectory Dots
    const aimDotCount = 8;
    const aimDotGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const aimDotMat = new THREE.MeshBasicMaterial({
      color: "#365CFF",
      transparent: true,
      opacity: 0.7,
    });
    const aimDots: THREE.Mesh[] = [];
    for (let i = 0; i < aimDotCount; i++) {
      const d = new THREE.Mesh(aimDotGeo, aimDotMat);
      scene.add(d);
      aimDots.push(d);
    }

    // Ready Ring Waiting at Foreground Launcher
    const ringGeo = new THREE.TorusGeometry(0.36, 0.09, 16, 36);
    const ringMaterials = RING_COLORS.map((hex) => {
      const m = new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.9,
      });
      disposables.push(m);
      return m;
    });

    const previewRing = new THREE.Mesh(ringGeo, ringMaterials[0]);
    previewRing.rotation.x = Math.PI / 2 - 0.15;
    previewRing.position.set(0, 0.15, 2.2);
    scene.add(previewRing);

    const dynamicRingsGroup = new THREE.Group();
    scene.add(dynamicRingsGroup);
    const landedRings: LandedRingAnim[] = [];

    disposables.push(
      tankFloorGeo,
      tankFloorMat,
      causticsGeo,
      causticsMat,
      glassWallGeo,
      glassWallMat,
      waterSurfaceGeo,
      waterSurfaceMat,
      pegGeo,
      pegBaseGeo,
      pegBaseMat,
      ...pegMats,
      bubbleGeo,
      bubbleMat,
      splashGeo,
      splashMat,
      aimDotGeo,
      aimDotMat,
      ringGeo
    );

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    let rafId: number | null = null;
    let isDisposed = false;
    let pegFlashTimer = 0;

    const launchCurrentRing = () => {
      const st = gameRef.current;
      const limit = DIFFICULTIES[st.difficulty].throws;
      if (st.projectile?.active || st.throwsUsed >= limit) return;

      const matIndex = st.throwsUsed % ringMaterials.length;
      const flyingMesh = new THREE.Mesh(ringGeo, ringMaterials[matIndex]);
      flyingMesh.position.copy(previewRing.position);
      flyingMesh.rotation.copy(previewRing.rotation);
      dynamicRingsGroup.add(flyingMesh);

      const speedForward = 3.9 + st.aimPower * 4.1;
      const vx = Math.sin(st.aimYaw) * speedForward;
      const vz = -Math.cos(st.aimYaw) * speedForward;
      const vy = 2.6 + st.aimPower * 1.9;

      st.projectile = {
        mesh: flyingMesh,
        vel: new THREE.Vector3(vx, vy, vz),
        spin: new THREE.Vector3(1.6, 2.8, 0.9),
        active: true,
        resolved: false,
        enteredWater: false,
      };
      st.throwsUsed += 1;
      previewRing.material = ringMaterials[st.throwsUsed % ringMaterials.length];
      setThrowsUsed(st.throwsUsed);

      if (st.throwsUsed >= limit) {
        previewRing.visible = false;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const st = gameRef.current;
      if (e.key === "ArrowLeft") {
        st.aimYaw = Math.max(-0.65, st.aimYaw - 0.08);
      } else if (e.key === "ArrowRight") {
        st.aimYaw = Math.min(0.65, st.aimYaw + 0.08);
      } else if (e.key === "ArrowUp") {
        st.aimPower = Math.min(1.0, st.aimPower + 0.08);
      } else if (e.key === "ArrowDown") {
        st.aimPower = Math.max(0.32, st.aimPower - 0.08);
      } else if (e.key === " " || e.key === "Enter") {
        if (document.activeElement?.tagName === "BUTTON") return;
        e.preventDefault();
        launchCurrentRing();
      }
    };

    const canvasEl = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      const st = gameRef.current;
      if (st.projectile?.active || st.throwsUsed >= DIFFICULTIES[st.difficulty].throws) return;
      st.isDragging = true;
      st.dragStart = { x: e.clientX, y: e.clientY };
      canvasEl.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const st = gameRef.current;
      if (!st.isDragging) return;
      const dx = (e.clientX - st.dragStart.x) / 140;
      const dy = (e.clientY - st.dragStart.y) / 140;
      st.aimYaw = Math.max(-0.65, Math.min(0.65, dx));
      st.aimPower = Math.max(0.32, Math.min(1.0, 0.62 + dy * 0.55));
    };

    const onPointerUp = (e: PointerEvent) => {
      const st = gameRef.current;
      if (!st.isDragging) return;
      st.isDragging = false;
      canvasEl.releasePointerCapture?.(e.pointerId);
      launchCurrentRing();
    };

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || 720;
      const h = Math.max(360, container.clientHeight || 440);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const animate = () => {
      if (isDisposed) return;
      if (typeof document !== "undefined" && document.hidden) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }

      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const st = gameRef.current;
      const diffCfg = DIFFICULTIES[st.difficulty];

      // Update GLSL water surface and caustics uniforms
      waterUniforms.uTime.value = elapsed;
      waterUniforms.uRippleAge.value += dt;
      causticsUniforms.uTime.value = elapsed;
      causticsUniforms.uRippleAge.value += dt;

      if (st.resetRequested) {
        st.resetRequested = false;
        st.projectile = null;
        while (dynamicRingsGroup.children.length > 0) {
          dynamicRingsGroup.remove(dynamicRingsGroup.children[0]);
        }
        landedRings.length = 0;
        pegHeights[0] = 0;
        pegHeights[1] = 0;
        pegHeights[2] = 0;
        previewRing.visible = true;
        previewRing.material = ringMaterials[0];
      }

      // Gently animate underwater bubbles
      if (!reducedMotion) {
        for (let i = 0; i < bubbleCount; i++) {
          const b = bubbleSeeds[i];
          const yOffset = ((elapsed * b.speed + b.phase) % 3.4) - 1.1;
          dummy.position.set(
            b.x + Math.sin(elapsed * 1.4 + b.phase) * 0.11,
            yOffset,
            b.z
          );
          dummy.scale.setScalar(b.scale);
          dummy.updateMatrix();
          bubblesInst.setMatrixAt(i, dummy.matrix);
        }
        bubblesInst.instanceMatrix.needsUpdate = true;

        waterSurface.position.y = waterSurfaceY + Math.sin(elapsed * 1.4) * 0.03;
      }

      // Update splash droplets
      for (let i = 0; i < splashDrops.length; i++) {
        const d = splashDrops[i];
        if (!d.active) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          splashInst.setMatrixAt(i, dummy.matrix);
          continue;
        }
        d.life += dt;
        d.vel.y -= 3.8 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.life >= d.maxLife) {
          d.active = false;
        }
        const fade = Math.max(0, 1 - d.life / d.maxLife);
        dummy.position.copy(d.pos);
        dummy.scale.setScalar(d.scale * fade);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;

      // Update Aiming Guide Dots
      const canAim = !st.projectile?.active && st.throwsUsed < diffCfg.throws;
      const speedFwd = 3.9 + st.aimPower * 4.1;
      const avx = Math.sin(st.aimYaw) * speedFwd;
      const avz = -Math.cos(st.aimYaw) * speedFwd;
      const avy = 2.6 + st.aimPower * 1.9;
      for (let i = 0; i < aimDots.length; i++) {
        aimDots[i].visible = canAim;
        if (canAim) {
          const tStep = (i + 1) * 0.095;
          aimDots[i].position.set(
            previewRing.position.x + avx * tStep * 0.85,
            previewRing.position.y + avy * tStep - 0.5 * 5.2 * tStep * tStep,
            previewRing.position.z + avz * tStep * 0.85
          );
        }
      }

      // Update preview ring hover
      previewRing.position.x = st.aimYaw * 0.4;
      previewRing.position.y = 0.15 + Math.sin(elapsed * 2.2) * 0.04;

      // Update active flying ring under underwater drag, ripples & buoyancy
      if (st.projectile && st.projectile.active) {
        const p = st.projectile;
        const currentPush = Math.sin(elapsed * 1.9) * diffCfg.currentStrength * 1.6;
        p.vel.x += (currentPush - p.vel.x * 0.45) * dt;
        p.vel.z *= Math.max(0.2, 1 - 0.55 * dt);
        p.vel.y -= 5.1 * dt;

        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;

        // Detect crossing the animated water surface to trigger ripple + entry splash!
        if (
          !p.enteredWater &&
          p.mesh.position.z < 1.3 &&
          p.mesh.position.z > -4.5 &&
          p.mesh.position.y <= waterSurfaceY &&
          p.vel.y < 0.8
        ) {
          p.enteredWater = true;
          triggerSplash(p.mesh.position.x, waterSurfaceY + 0.04, p.mesh.position.z, true);
        }

        // Check Peg Captures (exact preserved original tolerance & scoring)
        if (!p.resolved && p.mesh.position.y < 0.72 && p.mesh.position.y > -1.05) {
          for (let pegIdx = 0; pegIdx < pegSpecs.length; pegIdx++) {
            const px = pegSpecs[pegIdx].pos[0];
            const pz = pegSpecs[pegIdx].pos[2];
            const dx = p.mesh.position.x - px;
            const dz = p.mesh.position.z - pz;
            const distXZ = Math.hypot(dx, dz);

            if (distXZ <= diffCfg.pegRadius) {
              p.active = false;
              p.resolved = true;
              const stackY = -1.02 + pegHeights[pegIdx] * 0.17;
              pegHeights[pegIdx] += 1;
              p.mesh.position.set(px, Math.max(p.mesh.position.y, stackY + 0.35), pz);
              p.mesh.rotation.set(Math.PI / 2, 0, 0);
              landedRings.push({ mesh: p.mesh, targetY: stackY, settled: false });

              triggerSplash(px, 0.55, pz, false);
              st.landedCount += 1;
              st.score += diffCfg.pointsPerRing;
              pegFlashTimer = 0.45;
              setLandedCount(st.landedCount);
              setScore(st.score);
              setStatusBanner(`Nice catch! +${diffCfg.pointsPerRing} pts on Peg ${pegIdx + 1}`);

              if (st.throwsUsed >= diffCfg.throws) {
                setRoundDone(true);
              }
              break;
            }
          }
        }

        // Check floor miss
        if (p.active && p.mesh.position.y <= -1.14) {
          p.active = false;
          p.resolved = true;
          p.mesh.position.y = -1.14;
          p.mesh.rotation.set(Math.PI / 2, 0, p.mesh.rotation.z);
          triggerSplash(p.mesh.position.x, -1.05, p.mesh.position.z, false);
          setStatusBanner("Missed the peg — adjust angle or drag power and try again!");
          if (st.throwsUsed >= diffCfg.throws) {
            setRoundDone(true);
          }
        }
      }

      // Smoothly drop captured rings down their peg
      for (const lr of landedRings) {
        if (!lr.settled) {
          lr.mesh.position.y -= 2.2 * dt;
          if (lr.mesh.position.y <= lr.targetY) {
            lr.mesh.position.y = lr.targetY;
            lr.settled = true;
          }
        }
      }

      if (pegFlashTimer > 0) {
        pegFlashTimer = Math.max(0, pegFlashTimer - dt);
        const s = 1 + pegFlashTimer * 0.15;
        for (const pm of pegMeshes) pm.scale.set(s, 1, s);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener("keydown", onKeyDown);
    canvasEl.addEventListener("pointerdown", onPointerDown);
    canvasEl.addEventListener("pointermove", onPointerMove);
    canvasEl.addEventListener("pointerup", onPointerUp);
    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      canvasEl.removeEventListener("pointerdown", onPointerDown);
      canvasEl.removeEventListener("pointermove", onPointerMove);
      canvasEl.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) container.removeChild(canvasEl);
    };
  }, []);

  return (
    <div className="space-y-5">
      {/* Difficulty & Live Stats Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/85 bg-white/75 backdrop-blur-xl p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(["EASY", "MEDIUM", "CHALLENGE"] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => resetRound(lvl)}
              className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                difficulty === lvl
                  ? "border-[#365CFF] bg-[#365CFF] text-white"
                  : "border-[#E8E8E6] bg-white text-[#646A75] hover:border-[#365CFF] hover:text-[#202B50]"
              }`}
            >
              {DIFFICULTIES[lvl].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1.5 font-bold text-[#202B50]">
            Score: <span className="text-[#365CFF]">{score}</span>
          </span>
          <span className="rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1.5 font-bold text-[#202B50]">
            Rings Left: <span className="text-[#7551E8]">{throwsRemaining}</span>
          </span>
          <button
            type="button"
            onClick={() => resetRound()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1.5 font-bold text-[#202B50] hover:border-[#365CFF]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restart
          </button>
        </div>
      </div>

      {/* Interactive 3D Aqua Tank Stage */}
      <div className="relative overflow-hidden rounded-[2.25rem] border border-white/90 bg-gradient-to-b from-[#FFFFFF]/70 via-[#E6F4FD]/85 to-[#CBE7FA]/90 backdrop-blur-xl shadow-[0_28px_68px_-28px_rgba(32,43,80,0.2)]">
        <div className="border-b border-white/80 bg-white/60 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#202B50]">{statusBanner}</span>
          <span className="font-mono text-[11px] font-bold text-[#365CFF]">
            {cfg.label} Mode · {cfg.desc}
          </span>
        </div>

        <div className="relative h-[380px] sm:h-[450px] w-full">
          {webglFailed ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3">
              <p className="text-sm font-bold text-[#202B50]">
                WebGL is unavailable on this browser environment.
              </p>
              <p className="text-xs text-[#646A75] max-w-sm">
                Please enable hardware acceleration or use a modern mobile/desktop browser to play
                the 3D Water Ring Toss game.
              </p>
              <Link
                href="/student"
                className="rounded-full bg-[#365CFF] px-5 py-2 text-xs font-bold text-white"
              >
                Return to Student Dashboard
              </Link>
            </div>
          ) : (
            <div
              ref={hostRef}
              className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
              aria-label="Interactive 3D Water Ring Toss tank"
            />
          )}

          {/* Round Completion Modal Overlay */}
          {roundDone && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#202B50]/25 backdrop-blur-sm p-4">
              <div className="w-full max-w-sm rounded-[2rem] border border-white bg-white p-6 sm:p-7 text-center shadow-2xl space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C9EA45]/40 text-[#202B50]">
                  <Trophy className="h-6 w-6 text-[#365CFF]" />
                </div>
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                    Round Complete
                  </div>
                  <h2 className="text-2xl font-extrabold text-[#202B50] mt-0.5">
                    Final Score: {score}
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#E8E8E6] bg-[#F7F7F5] p-3 text-xs">
                  <div>
                    <div className="text-[#646A75]">Landed</div>
                    <div className="font-extrabold text-[#202B50] mt-0.5">{landedCount}</div>
                  </div>
                  <div>
                    <div className="text-[#646A75]">Throws</div>
                    <div className="font-extrabold text-[#202B50] mt-0.5">{throwsUsed}</div>
                  </div>
                  <div>
                    <div className="text-[#646A75]">Accuracy</div>
                    <div className="font-extrabold text-[#365CFF] mt-0.5">{accuracyPct}%</div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => resetRound()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#365CFF] text-xs font-bold text-white hover:bg-[#2a4de0] transition"
                  >
                    <Sparkles className="h-4 w-4" /> Play Again
                  </button>
                  <Link
                    href="/student"
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#E8E8E6] bg-[#F7F7F5] text-xs font-bold text-[#202B50] hover:border-[#365CFF] transition"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Return to Student Dashboard
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Controls Hint */}
      <div className="rounded-2xl border border-white/85 bg-white/75 backdrop-blur-md px-5 py-3 text-xs text-[#646A75] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Controls:</strong> Drag left/right to aim, drag down/up for throw strength,
          release to toss (or use <kbd className="rounded border px-1.5 py-0.5 bg-white">Arrow Keys</kbd> +{" "}
          <kbd className="rounded border px-1.5 py-0.5 bg-white">Space</kbd>).
        </span>
        <span className="font-mono text-[10px] text-[#8A9099]">
          Private Break Activity • Scores Stay Local
        </span>
      </div>
    </div>
  );
}
