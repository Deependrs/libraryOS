"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface StudyTimer3DCanvasProps {
  progress: number; // 0 to 1
  isRunning: boolean;
  modeColorHex?: string;
}

export function StudyTimer3DCanvas({
  progress,
  isRunning,
  modeColorHex = "#365CFF",
}: StudyTimer3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const runningRef = useRef(isRunning);
  const colorRef = useRef(modeColorHex);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    runningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    colorRef.current = modeColorHex;
  }, [modeColorHex]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPowerDevice =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;

    if (lowPowerDevice) {
      return;
    }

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
    const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, height), 0.1, 40);
    camera.position.set(0, 0, 8.2);

    const disposables: Array<{ dispose: () => void }> = [];

    // Blue & Violet Studio Lighting
    const hemi = new THREE.HemisphereLight("#ffffff", "#e8e8e6", 1.7);
    scene.add(hemi);

    const blueLight = new THREE.PointLight("#365CFF", 2.2, 18);
    blueLight.position.set(-3.5, 2.5, 4);
    scene.add(blueLight);

    const violetLight = new THREE.PointLight("#7551E8", 2.0, 18);
    violetLight.position.set(3.5, -2.5, 4);
    scene.add(violetLight);

    const group = new THREE.Group();
    scene.add(group);

    // Translucent Glass Outer Ring
    const glassRingGeo = new THREE.TorusGeometry(2.35, 0.2, 24, 64);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      roughness: 0.14,
      metalness: 0.04,
      transmission: 0.45,
      thickness: 0.6,
      transparent: true,
      opacity: 0.84,
    });
    const glassRing = new THREE.Mesh(glassRingGeo, glassMat);
    group.add(glassRing);

    // Inner Glowing Active Halo Ring
    const innerRingGeo = new THREE.TorusGeometry(1.96, 0.065, 16, 64);
    const innerMat = new THREE.MeshStandardMaterial({
      color: colorRef.current,
      roughness: 0.25,
      metalness: 0.15,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerMat);
    group.add(innerRing);

    // 12 Floating Clock Markers
    const markerGeo = new THREE.SphereGeometry(0.11, 16, 16);
    const activeMarkerMat = new THREE.MeshStandardMaterial({
      color: "#365CFF",
      roughness: 0.22,
      metalness: 0.1,
    });
    const idleMarkerMat = new THREE.MeshStandardMaterial({
      color: "#e8e8e6",
      roughness: 0.45,
      metalness: 0.05,
    });
    const markers: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const theta = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const m = new THREE.Mesh(markerGeo, i === 0 ? activeMarkerMat : idleMarkerMat);
      m.position.set(Math.cos(theta) * 2.75, -Math.sin(theta) * 2.75, 0.15);
      group.add(m);
      markers.push(m);
    }

    // Soft Ambient Particles
    const particleCount = 28;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.sin(i * 4.1) * 0.5) * 7.2;
      pPos[i * 3 + 1] = (Math.cos(i * 2.7) * 0.5) * 6.4;
      pPos[i * 3 + 2] = -1.2 + (i % 5) * 0.45;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: "#62B9F0",
      size: 0.11,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    disposables.push(
      glassRingGeo,
      glassMat,
      innerRingGeo,
      innerMat,
      markerGeo,
      activeMarkerMat,
      idleMarkerMat,
      pGeo,
      pMat
    );

    let rafId: number | null = null;
    let isDisposed = false;
    const clock = new THREE.Clock();

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || 360;
      const h = Math.max(1, container.clientHeight || 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const renderFrame = (elapsed: number) => {
      innerMat.color.set(colorRef.current);

      const speed = runningRef.current ? 0.35 : 0.08;
      group.rotation.y = Math.sin(elapsed * speed) * 0.22;
      group.rotation.x = Math.cos(elapsed * (speed * 0.8)) * 0.14;
      glassRing.rotation.z = elapsed * (runningRef.current ? 0.14 : 0.03);

      const litMarkers = Math.round(progressRef.current * 12);
      for (let i = 0; i < markers.length; i++) {
        markers[i].material = i < litMarkers ? activeMarkerMat : idleMarkerMat;
        const pulse = runningRef.current && i === litMarkers - 1 ? 1.35 + Math.sin(elapsed * 4) * 0.15 : 1;
        markers[i].scale.setScalar(pulse);
      }

      particles.rotation.y = elapsed * 0.05;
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
      setWebglFailed(true);
    };

    canvasEl.addEventListener("webglcontextlost", onContextLost);
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reducedMotion) {
      renderFrame(0.5);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      isDisposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      canvasEl.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) container.removeChild(canvasEl);
    };
  }, []);

  if (webglFailed) return null;

  return <div ref={hostRef} className="absolute inset-0 pointer-events-none" aria-hidden="true" />;
}
