"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type SculpturalMode = "rich" | "subtle";

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createHollowFrameGeometry(
  outerW: number,
  outerH: number,
  outerR: number,
  thickness: number,
  depth: number
): THREE.ExtrudeGeometry {
  const outer = createRoundedRectShape(outerW, outerH, outerR);
  const innerW = outerW - thickness * 2;
  const innerH = outerH - thickness * 2;
  const innerR = Math.max(0.05, outerR - thickness * 0.65);
  const hw = innerW / 2;
  const hh = innerH / 2;

  const hole = new THREE.Path();
  hole.moveTo(-hw + innerR, -hh);
  hole.lineTo(-hw, -hh + innerR);
  hole.lineTo(-hw, hh - innerR);
  hole.quadraticCurveTo(-hw, hh, -hw + innerR, hh);
  hole.lineTo(hw - innerR, hh);
  hole.quadraticCurveTo(hw, hh, hw, hh - innerR);
  hole.lineTo(hw, -hh + innerR);
  hole.quadraticCurveTo(hw, -hh, hw - innerR, -hh);
  hole.closePath();
  outer.holes.push(hole);

  return new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  });
}

function createRoundedPlateGeometry(
  w: number,
  h: number,
  r: number,
  depth: number
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, h, r);
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 14,
  });
}

interface FloatingBody {
  mesh: THREE.Object3D;
  base: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  ampY: number;
  ampX: number;
  spinY: number;
  spinX: number;
}

export function SculpturalAccentCanvas({ mode = "rich" }: { mode?: SculpturalMode }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isSmallScreen = window.innerWidth < 640;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPowerDevice =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;

    if (lowPowerDevice || (isSmallScreen && mode === "subtle")) {
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSmallScreen,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    const dprCap = mode === "rich" ? 1.75 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / Math.max(1, height), 0.1, 60);
    camera.position.set(0, 0.2, mode === "rich" ? 13.5 : 11.5);

    const disposables: Array<{ dispose: () => void }> = [];

    // Bright studio gallery lighting
    const hemi = new THREE.HemisphereLight("#ffffff", "#e5e5e2", 1.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#ffffff", 1.35);
    keyLight.position.set(6, 9, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#f0f0ee", 0.75);
    rimLight.position.set(-7, -3, 5);
    scene.add(rimLight);

    const cobaltBounce = new THREE.PointLight("#365cff", mode === "rich" ? 0.55 : 0.35, 22);
    cobaltBounce.position.set(-5, 3, 4);
    scene.add(cobaltBounce);

    const purpleBounce = new THREE.PointLight("#7551e8", 0.4, 20);
    purpleBounce.position.set(5, -2, 4);
    scene.add(purpleBounce);

    // Sculptural Porcelain & Pastel Accent Materials
    const porcelainMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.32,
      metalness: 0.04,
    });
    const ceramicGreyMat = new THREE.MeshStandardMaterial({
      color: "#e8e8e6",
      roughness: 0.46,
      metalness: 0.03,
    });
    const frostedMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      roughness: 0.18,
      metalness: 0.02,
      transmission: 0.28,
      thickness: 0.6,
      transparent: true,
      opacity: 0.88,
    });
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: "#365cff",
      roughness: 0.24,
      metalness: 0.08,
    });
    const purpleMat = new THREE.MeshStandardMaterial({
      color: "#7551e8",
      roughness: 0.28,
      metalness: 0.06,
    });
    const limeMat = new THREE.MeshStandardMaterial({
      color: "#c9ea45",
      roughness: 0.34,
      metalness: 0.04,
    });
    const coralMat = new THREE.MeshStandardMaterial({
      color: "#f18b82",
      roughness: 0.32,
      metalness: 0.04,
    });
    const pinkMat = new THREE.MeshStandardMaterial({
      color: "#e9a8c9",
      roughness: 0.36,
      metalness: 0.03,
    });

    disposables.push(
      porcelainMat,
      ceramicGreyMat,
      frostedMat,
      cobaltMat,
      purpleMat,
      limeMat,
      coralMat,
      pinkMat
    );

    const cylGeo = new THREE.CylinderGeometry(0.46, 0.46, 1.35, 28);
    const sphereGeo = new THREE.SphereGeometry(0.54, 28, 28);
    const smallSphereGeo = new THREE.SphereGeometry(0.32, 24, 24);
    const torusGeo = new THREE.TorusGeometry(0.72, 0.19, 20, 44);
    const slabGeo = createRoundedPlateGeometry(1.35, 1.85, 0.22, 0.24);
    const frameGeo = createHollowFrameGeometry(1.75, 1.75, 0.32, 0.3, 0.24);
    const cubeGeo = createRoundedPlateGeometry(0.88, 0.88, 0.18, 0.72);
    disposables.push(cylGeo, sphereGeo, smallSphereGeo, torusGeo, slabGeo, frameGeo, cubeGeo);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const bodies: FloatingBody[] = [];
    const addBody = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number],
      scale: number,
      opts?: { ampY?: number; ampX?: number; spinY?: number; spinX?: number; phase?: number }
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.scale.setScalar(scale);
      worldGroup.add(mesh);
      bodies.push({
        mesh,
        base: new THREE.Vector3(...pos),
        baseRot: new THREE.Euler(...rot),
        phase: opts?.phase ?? bodies.length * 0.9,
        ampY: opts?.ampY ?? 0.22,
        ampX: opts?.ampX ?? 0.08,
        spinY: opts?.spinY ?? 0,
        spinX: opts?.spinX ?? 0,
      });
      return mesh;
    };

    if (mode === "rich") {
      // Sculptural architectural flanks around discovery / profile content
      addBody(frameGeo, porcelainMat, [-5.4, 1.15, -0.8], [0.22, 0.35, -0.14], 1.15, {
        ampY: 0.26,
        spinY: 0.06,
      });
      addBody(cylGeo, ceramicGreyMat, [-4.3, -1.5, -1.2], [0.3, 0.1, 0.55], 1.2, {
        ampY: 0.18,
      });
      addBody(slabGeo, frostedMat, [5.1, 1.25, -1.1], [-0.15, -0.45, 0.12], 1.05, {
        ampY: 0.24,
      });
      addBody(torusGeo, porcelainMat, [4.8, -1.45, -0.6], [0.55, -0.42, 0.15], 1.05, {
        ampY: 0.22,
        spinY: 0.09,
      });
      addBody(cubeGeo, ceramicGreyMat, [-2.5, 2.35, -2.5], [0.35, 0.65, 0.2], 0.9, {
        ampY: 0.16,
      });
      addBody(sphereGeo, porcelainMat, [2.7, 2.3, -2.4], [0, 0, 0], 1.05, {
        ampY: 0.2,
      });
      addBody(cylGeo, porcelainMat, [0.4, -2.45, -2.8], [0.15, 0.4, 1.25], 1.15, {
        ampY: 0.14,
      });

      // Sparse playful colourful accents
      addBody(smallSphereGeo, cobaltMat, [-3.9, 2.15, 0.4], [0, 0, 0], 0.95, {
        ampY: 0.28,
        phase: 0.4,
      });
      addBody(smallSphereGeo, limeMat, [3.65, -0.15, 0.3], [0, 0, 0], 0.82, {
        ampY: 0.25,
        phase: 1.8,
      });
      addBody(cubeGeo, coralMat, [-5.6, -0.35, -0.4], [0.4, 0.5, -0.2], 0.55, {
        ampY: 0.22,
        spinX: 0.08,
        spinY: 0.1,
      });
      addBody(smallSphereGeo, purpleMat, [5.5, 2.1, -0.2], [0, 0, 0], 0.78, {
        ampY: 0.24,
        phase: 2.7,
      });
      addBody(torusGeo, pinkMat, [-2.1, -2.25, -1.3], [0.7, 0.3, -0.2], 0.48, {
        ampY: 0.18,
        spinY: 0.12,
      });
    } else {
      // Subtle composition for checkout, onboarding & auth workspaces
      addBody(frameGeo, porcelainMat, [-4.4, 0.85, -1.4], [0.2, 0.32, -0.1], 1.0, {
        ampY: 0.18,
        spinY: 0.04,
      });
      addBody(slabGeo, frostedMat, [4.2, -0.65, -1.6], [-0.14, -0.38, 0.1], 0.95, {
        ampY: 0.16,
      });
      addBody(sphereGeo, porcelainMat, [3.6, 1.7, -2.2], [0, 0, 0], 0.95, {
        ampY: 0.15,
      });
      addBody(cylGeo, ceramicGreyMat, [-3.7, -1.55, -2.1], [0.3, 0.2, 0.7], 0.95, {
        ampY: 0.15,
      });
      addBody(smallSphereGeo, cobaltMat, [-3.0, 1.9, -0.3], [0, 0, 0], 0.72, {
        ampY: 0.2,
      });
      addBody(smallSphereGeo, limeMat, [3.2, 0.55, -0.2], [0, 0, 0], 0.65, {
        ampY: 0.18,
      });
      addBody(smallSphereGeo, coralMat, [-1.9, -1.9, -0.9], [0, 0, 0], 0.58, {
        ampY: 0.16,
      });
    }

    let pointerX = 0;
    let pointerY = 0;
    let currentX = 0;
    let currentY = 0;
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let rafId: number | null = null;
    let isDisposed = false;
    const clock = new THREE.Clock();

    const onPointerMove = (e: PointerEvent) => {
      if (isSmallScreen) return;
      pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onScroll = () => {
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = Math.min(1, Math.max(0, window.scrollY / docH));
    };
    onScroll();

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const renderFrame = (elapsed: number) => {
      currentX += (pointerX - currentX) * 0.05;
      currentY += (pointerY - currentY) * 0.05;
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.05;

      camera.position.x = currentX * 0.45;
      camera.position.y = 0.2 - currentY * 0.3 - scrollCurrent * 0.9;
      camera.lookAt(0, -scrollCurrent * 0.65, 0);

      for (const b of bodies) {
        b.mesh.position.y = b.base.y + Math.sin(elapsed * 0.55 + b.phase) * b.ampY;
        b.mesh.position.x = b.base.x + Math.cos(elapsed * 0.4 + b.phase) * b.ampX;
        b.mesh.rotation.x = b.baseRot.x + elapsed * b.spinX;
        b.mesh.rotation.y = b.baseRot.y + elapsed * b.spinY;
      }

      renderer.render(scene, camera);
    };

    const animate = () => {
      if (isDisposed || document.hidden) {
        rafId = null;
        return;
      }
      renderFrame(clock.getElapsedTime());
      rafId = window.requestAnimationFrame(animate);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (!reducedMotion && !isDisposed && rafId === null) {
        clock.getDelta();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const canvasEl = renderer.domElement;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setFailed(true);
    };

    canvasEl.addEventListener("webglcontextlost", onContextLost);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reducedMotion) {
      renderFrame(0.6);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      isDisposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      canvasEl.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) container.removeChild(canvasEl);
    };
  }, [mode]);

  if (failed) return null;

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}
