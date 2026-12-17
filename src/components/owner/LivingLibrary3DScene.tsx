"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

function createDaylightBokehTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 254, 250, 0.95)");
  grad.addColorStop(0.42, "rgba(120, 183, 222, 0.52)");
  grad.addColorStop(0.75, "rgba(215, 174, 120, 0.24)");
  grad.addColorStop(1, "rgba(244, 241, 233, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function LivingLibrary3DScene() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const width = window.innerWidth;
    const isSmallMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isFinePointer = window.matchMedia("(pointer: fine)").matches;
    const lowPowerDevice =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;

    if (isSmallMobile || lowPowerDevice) {
      return;
    }

    const probeCanvas = document.createElement("canvas");
    const hasWebGL = Boolean(
      probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl")
    );
    if (!hasWebGL) {
      setWebglFailed(true);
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

    const dpr = Math.min(window.devicePixelRatio || 1, isTablet ? 1.25 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || width, container.clientHeight || window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf4f1e9, 0.028);

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || width) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    camera.position.set(0, 1.1, 16.5);

    // Bright natural daylight + cobalt & sky-blue reflections + champagne highlights
    const hemiLight = new THREE.HemisphereLight(0xfffefa, 0xeeece5, 1.9);
    scene.add(hemiLight);

    const sunKeyLight = new THREE.DirectionalLight(0xfffefa, 2.0);
    sunKeyLight.position.set(8, 14, 12);
    scene.add(sunKeyLight);

    const skyFillLight = new THREE.DirectionalLight(0x78b7de, 1.25);
    skyFillLight.position.set(-10, 6, 8);
    scene.add(skyFillLight);

    const champagneRimLight = new THREE.PointLight(0xd7ae78, 1.35, 34, 1.4);
    champagneRimLight.position.set(4, -2, 7);
    scene.add(champagneRimLight);

    const cobaltReflectLight = new THREE.PointLight(0x315cdb, 0.85, 30, 1.6);
    cobaltReflectLight.position.set(-7, 5, 4);
    scene.add(cobaltReflectLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Bright architectural shelving & suspended crystal-glass panels
    const shelfMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffefa,
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const shelfEdgeMat = new THREE.LineBasicMaterial({
      color: 0x78b7de,
      transparent: true,
      opacity: 0.45,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xeeece5,
      roughness: 0.35,
      metalness: 0.12,
      transparent: true,
      opacity: 0.65,
    });
    disposables.push(shelfMat, shelfEdgeMat, pillarMat);

    const shelfGeo = new THREE.BoxGeometry(9.6, 0.09, 1.25);
    const shelfEdgeGeo = new THREE.EdgesGeometry(shelfGeo);
    const pillarGeo = new THREE.BoxGeometry(0.14, 10.5, 0.14);
    const panelGeo = new THREE.BoxGeometry(3.4, 2.2, 0.04);
    const panelEdgeGeo = new THREE.EdgesGeometry(panelGeo);
    const panelGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6eff9,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.38,
      clearcoat: 0.65,
    });
    const panelEdgeMat = new THREE.LineBasicMaterial({
      color: 0xd7ae78,
      transparent: true,
      opacity: 0.42,
    });
    disposables.push(shelfGeo, shelfEdgeGeo, pillarGeo, panelGeo, panelEdgeGeo, panelGlassMat, panelEdgeMat);

    const shelfTiers = isTablet ? 3 : 4;
    for (let i = 0; i < shelfTiers; i++) {
      const tierY = -2.8 + i * 2.1;
      const tierZ = -4.2 - i * 1.65;
      const tierX = i % 2 === 0 ? 3.3 : -3.4;

      const shelfMesh = new THREE.Mesh(shelfGeo, shelfMat);
      shelfMesh.position.set(tierX, tierY, tierZ);
      shelfMesh.rotation.y = i % 2 === 0 ? -0.16 : 0.16;
      rootGroup.add(shelfMesh);
      shelfMesh.add(new THREE.LineSegments(shelfEdgeGeo, shelfEdgeMat));
    }

    const columnPositions = [
      [-8.6, 0, -6.5],
      [8.8, 0.4, -7.2],
      [-5.1, 0.8, -11.4],
      [5.4, 0.2, -11.9],
    ];
    for (const [cx, cy, cz] of columnPositions) {
      const col = new THREE.Mesh(pillarGeo, pillarMat);
      col.position.set(cx, cy, cz);
      rootGroup.add(col);
    }

    // Translucent suspended architectural glass panels
    const panelPositions = [
      { x: -5.4, y: 1.8, z: -5.2, ry: 0.24 },
      { x: 5.6, y: -1.1, z: -6.4, ry: -0.22 },
      { x: 0.4, y: 3.1, z: -9.5, ry: 0.08 },
    ];
    for (const p of panelPositions) {
      const glassPanel = new THREE.Mesh(panelGeo, panelGlassMat);
      glassPanel.position.set(p.x, p.y, p.z);
      glassPanel.rotation.y = p.ry;
      glassPanel.add(new THREE.LineSegments(panelEdgeGeo, panelEdgeMat));
      rootGroup.add(glassPanel);
    }

    // 2. Warm Porcelain Architectural Horizon Plane
    const floorGeo = new THREE.PlaneGeometry(52, 38);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xeeece5,
      roughness: 0.72,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    disposables.push(floorGeo, floorMat);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -5.2, -6);
    rootGroup.add(floorMesh);

    // 3. Soft Daylight Rays
    const beamGeo = new THREE.PlaneGeometry(3.4, 17);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfffefa,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(beamGeo, beamMat);

    const beamSpecs = [
      { x: -4.2, y: 1.8, z: -6.8, rz: -0.24 },
      { x: 4.8, y: 2.2, z: -8.2, rz: -0.2 },
    ];
    for (const spec of beamSpecs) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(spec.x, spec.y, spec.z);
      beam.rotation.z = spec.rz;
      rootGroup.add(beam);
    }

    // 4. Floating Crystal-Glass Structures & Transparent Book-Inspired Geometric Forms
    interface FloatingNode {
      mesh: THREE.Mesh;
      basePos: THREE.Vector3;
      rotSpeed: THREE.Vector3;
      phase: number;
      floatAmp: number;
    }

    const folioGeo = new THREE.BoxGeometry(0.95, 1.32, 0.24);
    const folioEdgeGeo = new THREE.EdgesGeometry(folioGeo);
    const crystalGeo = new THREE.OctahedronGeometry(0.48, 0);
    const crystalEdgeGeo = new THREE.EdgesGeometry(crystalGeo);

    const folioGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6eff9,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
    });
    const folioChampagneMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffefa,
      emissive: 0xd7ae78,
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.14,
      transparent: true,
      opacity: 0.68,
      clearcoat: 0.6,
    });
    const folioCobaltEdge = new THREE.LineBasicMaterial({
      color: 0x315cdb,
      transparent: true,
      opacity: 0.36,
    });
    const crystalSkyEdge = new THREE.LineBasicMaterial({
      color: 0x78b7de,
      transparent: true,
      opacity: 0.48,
    });
    disposables.push(
      folioGeo,
      folioEdgeGeo,
      crystalGeo,
      crystalEdgeGeo,
      folioGlassMat,
      folioChampagneMat,
      folioCobaltEdge,
      crystalSkyEdge
    );

    const nodeCount = isTablet ? 10 : 16;
    const nodes: FloatingNode[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const isCrystal = i % 4 === 0;
      const mat = i % 3 === 0 ? folioChampagneMat : folioGlassMat;
      const mesh = new THREE.Mesh(isCrystal ? crystalGeo : folioGeo, mat);
      mesh.add(
        new THREE.LineSegments(
          isCrystal ? crystalEdgeGeo : folioEdgeGeo,
          isCrystal ? crystalSkyEdge : folioCobaltEdge
        )
      );

      const scale = 0.68 + (i % 4) * 0.2;
      mesh.scale.set(scale, scale, scale);

      const spreadX = (i % 2 === 0 ? 1 : -1) * (2.6 + ((i * 1.9) % 7.5));
      const spreadY = -2.6 + ((i * 1.37) % 6.0);
      const spreadZ = -1.6 - ((i * 1.45) % 9.2);

      const basePos = new THREE.Vector3(spreadX, spreadY, spreadZ);
      mesh.position.copy(basePos);
      mesh.rotation.set(i * 0.35, i * 0.6, i * 0.2);

      rootGroup.add(mesh);
      nodes.push({
        mesh,
        basePos,
        rotSpeed: new THREE.Vector3(0.05 + (i % 3) * 0.02, 0.08 + (i % 2) * 0.025, 0.035),
        phase: i * 0.75,
        floatAmp: 0.2 + (i % 3) * 0.08,
      });
    }

    // Restrained cobalt/sky geometric connection lines
    const connectionPairs: Array<[number, number]> = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      connectionPairs.push([i, i + 1]);
      if (i + 3 < nodes.length && i % 2 === 0) {
        connectionPairs.push([i, i + 3]);
      }
    }
    const linePositions = new Float32Array(connectionPairs.length * 6);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x78b7de,
      transparent: true,
      opacity: 0.26,
    });
    disposables.push(lineGeo, lineMat);
    const networkLines = new THREE.LineSegments(lineGeo, lineMat);
    rootGroup.add(networkLines);

    // 5. Subtle floating daylight particles
    const particleCount = isTablet ? 70 : 135;
    const particleCoords = new Float32Array(particleCount * 3);
    const particleSeeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      particleCoords[i * 3] = (Math.random() - 0.5) * 26;
      particleCoords[i * 3 + 1] = (Math.random() - 0.5) * 14;
      particleCoords[i * 3 + 2] = -Math.random() * 14;
      particleSeeds[i] = Math.random() * Math.PI * 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(particleCoords, 3));
    const particleTexture = createDaylightBokehTexture();
    const particleMat = new THREE.PointsMaterial({
      color: 0x315cdb,
      size: 0.16,
      map: particleTexture ?? undefined,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    disposables.push(particleGeo, particleMat);
    if (particleTexture) disposables.push(particleTexture);
    const particles = new THREE.Points(particleGeo, particleMat);
    rootGroup.add(particles);

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    let scrollProgress = Math.min(2, window.scrollY / 900);

    const onPointerMove = (e: PointerEvent) => {
      if (!isFinePointer) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerTarget.x = nx * 0.72;
      pointerTarget.y = -ny * 0.42;
    };

    const onScroll = () => {
      scrollProgress = Math.min(2, window.scrollY / 900);
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    let rafId: number | null = null;
    let isDisposed = false;
    const clock = new THREE.Clock();

    const updateNetworkLines = () => {
      const attr = lineGeo.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < connectionPairs.length; i++) {
        const [aIdx, bIdx] = connectionPairs[i];
        const pA = nodes[aIdx].mesh.position;
        const pB = nodes[bIdx].mesh.position;
        arr[i * 6] = pA.x;
        arr[i * 6 + 1] = pA.y;
        arr[i * 6 + 2] = pA.z;
        arr[i * 6 + 3] = pB.x;
        arr[i * 6 + 4] = pB.y;
        arr[i * 6 + 5] = pB.z;
      }
      attr.needsUpdate = true;
    };

    const renderFrame = (elapsed: number) => {
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.04;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.04;

      camera.position.x = pointerCurrent.x * 0.85;
      camera.position.y = 1.1 + pointerCurrent.y * 0.5 - scrollProgress * 0.65;
      camera.position.z = 16.5 - scrollProgress * 1.1;
      camera.lookAt(0, 0.2 - scrollProgress * 0.35, -5);

      for (const n of nodes) {
        n.mesh.position.y = n.basePos.y + Math.sin(elapsed * 0.42 + n.phase) * n.floatAmp;
        n.mesh.position.x = n.basePos.x + Math.cos(elapsed * 0.24 + n.phase) * 0.14;
        n.mesh.rotation.x += n.rotSpeed.x * 0.004;
        n.mesh.rotation.y += n.rotSpeed.y * 0.004;
      }

      const pAttr = particleGeo.getAttribute("position") as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        pArr[i * 3 + 1] += 0.003;
        pArr[i * 3] += Math.sin(elapsed * 0.28 + particleSeeds[i]) * 0.0016;
        if (pArr[i * 3 + 1] > 7.5) {
          pArr[i * 3 + 1] = -7.0;
        }
      }
      pAttr.needsUpdate = true;

      updateNetworkLines();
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
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reducedMotion) {
      renderFrame(1.4);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      isDisposed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      canvasEl.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  if (webglFailed) return null;

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}
