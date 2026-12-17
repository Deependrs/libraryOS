"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type Mini3DVariant = "overview" | "empty" | "card";

/**
 * Small, lightweight sculptural 3D ornament shared across Owner Overview,
 * section headers, and clean empty states. Never blocks UI interaction.
 */
export function SculpturalMini3DWidget({
  variant = "overview",
  className = "",
}: {
  variant?: Mini3DVariant;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isFinePointer = window.matchMedia("(pointer: fine)").matches;
    const lowPower =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;

    if (lowPower) {
      setFallback(true);
      return;
    }

    const w = container.clientWidth || 150;
    const h = container.clientHeight || 110;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 25);
    camera.position.set(0, 0.25, 5.2);

    const disposables: Array<{ dispose: () => void }> = [];

    const hemi = new THREE.HemisphereLight("#ffffff", "#e8e8e6", 1.75);
    scene.add(hemi);
    const key = new THREE.DirectionalLight("#ffffff", 1.2);
    key.position.set(3, 5, 5);
    scene.add(key);
    const fill = new THREE.PointLight("#365CFF", 0.55, 12);
    fill.position.set(-2.5, 1.5, 2.5);
    scene.add(fill);

    const group = new THREE.Group();
    scene.add(group);

    const porcelainMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.28,
      metalness: 0.04,
    });
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: "#365CFF",
      roughness: 0.22,
      metalness: 0.08,
    });
    const purpleMat = new THREE.MeshStandardMaterial({
      color: "#7551E8",
      roughness: 0.26,
      metalness: 0.06,
    });
    const frostedMat = new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      roughness: 0.14,
      transmission: 0.55,
      transparent: true,
      opacity: 0.85,
    });
    const limeMat = new THREE.MeshStandardMaterial({
      color: "#C9EA45",
      roughness: 0.34,
    });
    disposables.push(porcelainMat, cobaltMat, purpleMat, frostedMat, limeMat);

    const ringGeo = new THREE.TorusGeometry(0.95, 0.11, 16, 40);
    const sphereGeo = new THREE.SphereGeometry(0.36, 20, 20);
    const cylGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.85, 20);
    const cubeGeo = new THREE.BoxGeometry(0.54, 0.54, 0.16);
    disposables.push(ringGeo, sphereGeo, cylGeo, cubeGeo);

    const ring = new THREE.Mesh(ringGeo, frostedMat);
    ring.rotation.set(0.45, 0.3, 0);
    group.add(ring);

    const centerBody =
      variant === "empty"
        ? new THREE.Mesh(cylGeo, porcelainMat)
        : new THREE.Mesh(cubeGeo, porcelainMat);
    centerBody.rotation.set(0.15, -0.3, 0.12);
    group.add(centerBody);

    if (variant === "overview") {
      const bookWing = new THREE.Mesh(cubeGeo, cobaltMat);
      bookWing.position.set(0.32, 0.05, 0.18);
      bookWing.rotation.set(0.15, 0.36, -0.1);
      group.add(bookWing);
    }

    const orb1 = new THREE.Mesh(sphereGeo, variant === "card" ? purpleMat : cobaltMat);
    orb1.scale.setScalar(0.58);
    orb1.position.set(-1.15, 0.58, 0.25);
    group.add(orb1);

    const orb2 = new THREE.Mesh(sphereGeo, limeMat);
    orb2.scale.setScalar(0.42);
    orb2.position.set(1.12, -0.52, 0.3);
    group.add(orb2);

    let targetX = 0;
    let targetY = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (!isFinePointer || e.pointerType === "touch") return;
      targetX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };

    const clock = new THREE.Clock();
    let rafId: number | null = null;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      if (typeof document !== "undefined" && document.hidden) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }
      const t = clock.elapsedTime;
      if (!reducedMotion) {
        ring.rotation.y = 0.3 + t * 0.25;
        ring.rotation.x = 0.45 + Math.sin(t * 0.7) * 0.08;
        centerBody.position.y = Math.sin(t * 1.3) * 0.07;
        orb1.position.y = 0.58 + Math.cos(t * 1.1) * 0.12;
        orb2.position.y = -0.52 + Math.sin(t * 1.2) * 0.1;
      }
      group.rotation.y += (targetX * 0.28 - group.rotation.y) * 0.06;
      group.rotation.x += (-targetY * 0.18 - group.rotation.x) * 0.06;
      clock.getDelta();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className={`relative flex items-center justify-center rounded-2xl border border-[#E5E5E2] bg-white/80 ${className}`}
      >
        <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-[#365CFF]/25 via-[#7551E8]/20 to-[#C9EA45]/35 border border-white shadow-sm" />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    />
  );
}
