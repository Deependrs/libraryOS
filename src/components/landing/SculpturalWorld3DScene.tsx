"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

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
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 16,
  });
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(23, 26, 35, 0.14)");
  grad.addColorStop(0.5, "rgba(23, 26, 35, 0.05)");
  grad.addColorStop(1, "rgba(247, 247, 245, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function smoothWindow(x: number, start: number, fadeIn: number, holdEnd: number, fadeOut: number) {
  const enter = Math.min(1, Math.max(0, (x - start) / Math.max(0.001, fadeIn)));
  const exit = 1 - Math.min(1, Math.max(0, (x - holdEnd) / Math.max(0.001, fadeOut)));
  return enter * exit;
}

export function SculpturalWorld3DScene() {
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

    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) {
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
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf7f7f5, 0.02);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || width) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    camera.position.set(0, 1.3, 18.5);

    // Bright Gallery Studio Area-Light Illumination
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe8e8e6, 2.3);
    scene.add(hemiLight);

    const softStudioKey = new THREE.DirectionalLight(0xffffff, 1.48);
    softStudioKey.position.set(10, 16, 12);
    scene.add(softStudioKey);

    const softFillLight = new THREE.DirectionalLight(0xe8e8e6, 0.92);
    softFillLight.position.set(-12, 8, 8);
    scene.add(softFillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.78);
    rimLight.position.set(0, -4, -10);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const disposables: Array<{ dispose: () => void }> = [];

    // Shared Matte Ceramic, Soft-Touch Porcelain, Satin Plastic & Controlled Gloss Materials
    const porcelainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.02,
    });
    const ceramicGreyMat = new THREE.MeshStandardMaterial({
      color: 0xe8e8e6,
      roughness: 0.76,
      metalness: 0.03,
    });
    const silverSatinMat = new THREE.MeshStandardMaterial({
      color: 0xc8c9ce,
      roughness: 0.45,
      metalness: 0.08,
    });
    const frostedSurfaceMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.02,
      transmission: 0.24,
      thickness: 0.5,
      transparent: true,
      opacity: 0.9,
    });
    const glossyCobaltMat = new THREE.MeshPhysicalMaterial({
      color: 0x365cff,
      roughness: 0.2,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const glossyPurpleMat = new THREE.MeshPhysicalMaterial({
      color: 0x7551e8,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
    });
    const satinLimeMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9ea45,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.55,
    });
    const satinCoralMat = new THREE.MeshPhysicalMaterial({
      color: 0xf18b82,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.5,
    });
    const satinPinkMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9a8c9,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.45,
    });

    const glossyOrangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf39a43,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.85,
    });
    const satinSkyBlueMat = new THREE.MeshPhysicalMaterial({
      color: 0x62b9f0,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.7,
    });

    disposables.push(
      porcelainMat,
      ceramicGreyMat,
      silverSatinMat,
      frostedSurfaceMat,
      glossyCobaltMat,
      glossyPurpleMat,
      glossyOrangeMat,
      satinSkyBlueMat,
      satinLimeMat,
      satinCoralMat,
      satinPinkMat
    );

    // 1. White Studio Horizon Plane + Contact Shadows
    const floorGeo = new THREE.PlaneGeometry(76, 56);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf7f7f5,
      roughness: 0.92,
      metalness: 0.0,
    });
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.5, 5.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex ?? undefined,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    disposables.push(floorGeo, floorMat, shadowGeo, shadowMat);
    if (shadowTex) disposables.push(shadowTex);

    const studioFloor = new THREE.Mesh(floorGeo, floorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.set(0, -5.6, -6);
    rootGroup.add(studioFloor);

    const shadowPositions: Array<[number, number, number, number]> = [
      [-6.8, -5.56, -4.5, 1.3],
      [6.9, -5.56, -4.8, 1.3],
      [0, -5.56, -3.5, 2.3],
      [-3.5, -5.56, -8.5, 1.0],
      [3.6, -5.56, -8.8, 1.0],
    ];
    for (const [sx, sy, sz, sc] of shadowPositions) {
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(sx, sy, sz);
      sh.scale.set(sc, sc, 1);
      rootGroup.add(sh);
    }

    // 2. InstancedMesh: Floating Porcelain Spheres
    const sphereGeo = new THREE.SphereGeometry(0.55, 24, 24);
    disposables.push(sphereGeo);
    const sphereCount = isTablet ? 14 : 20;
    const spheresInstanced = new THREE.InstancedMesh(sphereGeo, porcelainMat, sphereCount);
    rootGroup.add(spheresInstanced);

    interface InstanceTransformSeed {
      discoveryPos: THREE.Vector3;
      organizedPos: THREE.Vector3;
      networkPos: THREE.Vector3;
      quietPos: THREE.Vector3;
      scale: number;
      phase: number;
    }
    const sphereSeeds: InstanceTransformSeed[] = [];
    for (let i = 0; i < sphereCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const colIdx = i % 5;
      const rowIdx = Math.floor(i / 5);
      const angle = (i / sphereCount) * Math.PI * 2;
      sphereSeeds.push({
        discoveryPos: new THREE.Vector3(
          side * (3.9 + ((i * 1.38) % 7.2)),
          -2.4 + ((i * 1.25) % 6.2),
          -2.0 - ((i * 1.1) % 8.5)
        ),
        organizedPos: new THREE.Vector3(-6.4 + colIdx * 3.2, -1.7 + rowIdx * 1.6, -6.5),
        networkPos: new THREE.Vector3(
          Math.cos(angle) * 7.4,
          Math.sin(angle * 2) * 2.2,
          -4.5 - (i % 4) * 1.5
        ),
        quietPos: new THREE.Vector3(
          side * (8.8 + (i % 3) * 1.4),
          -2.6 + ((i * 1.4) % 5.4),
          -7.5 - (i % 4) * 1.2
        ),
        scale: 0.42 + (i % 4) * 0.24,
        phase: i * 0.63,
      });
    }

    // 3. InstancedMesh: Architectural Ceramic Cylinders
    const cylGeo = new THREE.CylinderGeometry(0.45, 0.45, 2.35, 24);
    disposables.push(cylGeo);
    const cylCount = isTablet ? 10 : 14;
    const cylInstanced = new THREE.InstancedMesh(cylGeo, ceramicGreyMat, cylCount);
    rootGroup.add(cylInstanced);

    const cylSeeds: InstanceTransformSeed[] = [];
    for (let i = 0; i < cylCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      cylSeeds.push({
        discoveryPos: new THREE.Vector3(
          side * (4.9 + ((i * 1.3) % 6.5)),
          -3.4 + ((i * 0.9) % 4.5),
          -3.2 - ((i * 1.2) % 7.5)
        ),
        organizedPos: new THREE.Vector3(
          -6.5 + (i % 7) * 2.15,
          -2.8 + Math.floor(i / 7) * 2.8,
          -5.5
        ),
        networkPos: new THREE.Vector3(
          side * (5.6 + (i % 3) * 1.8),
          -2.6 + (i % 4) * 1.45,
          -4.8 - (i % 4) * 1.3
        ),
        quietPos: new THREE.Vector3(
          side * (9.2 + (i % 2) * 1.7),
          -2.9 + (i % 4) * 1.35,
          -7.8 - (i % 3) * 1.2
        ),
        scale: 0.65 + (i % 3) * 0.32,
        phase: i * 0.85,
      });
    }

    // 4. Sculptural Blocks, Hollow Frames, Torus Ring, Hero Platform & Connected Network Bridges
    const blockShape = createRoundedRectShape(2.4, 1.4, 0.28);
    const blockGeo = new THREE.ExtrudeGeometry(blockShape, {
      depth: 0.65,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    const hollowFrameGeo = createHollowFrameGeometry(2.8, 2.8, 0.45, 0.45, 0.42);
    const torusGeo = new THREE.TorusGeometry(1.2, 0.28, 20, 48);
    const pedestalGeo = new THREE.CylinderGeometry(1.15, 1.22, 2.8, 32);
    const bridgeGeo = new THREE.CylinderGeometry(0.11, 0.11, 4.6, 16);
    disposables.push(blockGeo, hollowFrameGeo, torusGeo, pedestalGeo, bridgeGeo);

    const leftHollowFrame = new THREE.Mesh(hollowFrameGeo, porcelainMat);
    leftHollowFrame.position.set(-7.2, 1.4, -3.5);
    leftHollowFrame.rotation.set(0.18, 0.42, -0.08);
    rootGroup.add(leftHollowFrame);

    const rightTorus = new THREE.Mesh(torusGeo, ceramicGreyMat);
    rightTorus.position.set(7.4, -0.6, -3.8);
    rightTorus.rotation.set(0.35, -0.45, 0.12);
    rootGroup.add(rightTorus);

    const upperHollowFrame = new THREE.Mesh(hollowFrameGeo, frostedSurfaceMat);
    upperHollowFrame.position.set(6.5, 3.3, -6.2);
    upperHollowFrame.scale.set(0.75, 0.75, 0.75);
    upperHollowFrame.rotation.set(-0.22, -0.35, 0.25);
    rootGroup.add(upperHollowFrame);

    // Floating Rectangular Platform beneath Hero Website Slab
    const heroBasePlatform = new THREE.Mesh(blockGeo, porcelainMat);
    heroBasePlatform.position.set(0, -3.7, -3.6);
    heroBasePlatform.scale.set(3.2, 0.5, 2.4);
    heroBasePlatform.rotation.set(-Math.PI / 2 + 0.08, 0, 0.04);
    rootGroup.add(heroBasePlatform);

    // Scene 5: Three Connected Sculptural Pedestals + Satin Connectors + Abstract Book Monoliths
    const pedestals: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ped = new THREE.Mesh(pedestalGeo, i === 1 ? porcelainMat : ceramicGreyMat);
      ped.position.set(-4.8 + i * 4.8, -5.4, -7.8);
      rootGroup.add(ped);
      pedestals.push(ped);
    }

    const connectors: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const conn = new THREE.Mesh(bridgeGeo, silverSatinMat);
      conn.rotation.z = Math.PI / 2;
      conn.position.set(-2.4 + i * 4.8, -5.0, -7.8);
      rootGroup.add(conn);
      connectors.push(conn);
    }

    // Abstract book-inspired sculptural slabs & ChapterAtoZ 3D Brand Emblem Sculpture
    const bookSlabLeft = new THREE.Mesh(blockGeo, frostedSurfaceMat);
    bookSlabLeft.position.set(-8.2, -0.4, -5.0);
    bookSlabLeft.scale.set(0.85, 1.35, 0.72);
    bookSlabLeft.rotation.set(0.2, 0.45, -0.18);
    rootGroup.add(bookSlabLeft);

    const bookSlabRight = new THREE.Mesh(blockGeo, porcelainMat);
    bookSlabRight.position.set(8.4, 0.8, -5.2);
    bookSlabRight.scale.set(0.9, 1.4, 0.7);
    bookSlabRight.rotation.set(-0.15, -0.48, 0.16);
    rootGroup.add(bookSlabRight);

    // ChapterAtoZ 3D Emblem (Stylized C-Curve Arch + Forward Progress Prism + Warm Orange Orb)
    const cazArchGeo = new THREE.TorusGeometry(1.15, 0.26, 20, 42, Math.PI * 1.45);
    const cazPrismGeo = new THREE.ConeGeometry(0.62, 1.05, 3);
    const cazOrbGeo = new THREE.SphereGeometry(0.26, 20, 20);
    disposables.push(cazArchGeo, cazPrismGeo, cazOrbGeo);

    const cazEmblemGroup = new THREE.Group();
    const cazArchMesh = new THREE.Mesh(cazArchGeo, glossyCobaltMat);
    cazArchMesh.rotation.z = Math.PI * 0.28;
    const cazPrismMesh = new THREE.Mesh(cazPrismGeo, satinSkyBlueMat);
    cazPrismMesh.rotation.z = -Math.PI / 2;
    cazPrismMesh.position.set(0.24, 0, 0.12);
    const cazOrbMesh = new THREE.Mesh(cazOrbGeo, glossyOrangeMat);
    cazOrbMesh.position.set(0.95, 0.92, 0.2);
    cazEmblemGroup.add(cazArchMesh, cazPrismMesh, cazOrbMesh);
    cazEmblemGroup.position.set(6.9, 3.35, -3.4);
    cazEmblemGroup.scale.setScalar(0.82);
    rootGroup.add(cazEmblemGroup);

    // 5. Controlled Playful Colourful Gloss & Satin Accents
    interface AccentPiece {
      mesh: THREE.Mesh;
      basePos: THREE.Vector3;
      ctaPos: THREE.Vector3;
      rotAxis: THREE.Vector3;
      phase: number;
      rotateSlowly: boolean;
    }

    const accentSphereGeo = new THREE.SphereGeometry(0.42, 24, 24);
    const accentPillGeo = new THREE.CapsuleGeometry(0.28, 0.75, 8, 18);
    const accentCubeGeo = new THREE.BoxGeometry(0.78, 0.78, 0.78);
    const accentRingGeo = new THREE.TorusGeometry(0.55, 0.16, 16, 36);
    disposables.push(accentSphereGeo, accentPillGeo, accentCubeGeo, accentRingGeo);

    const accentSpecs: Array<{
      geo: THREE.BufferGeometry;
      mat: THREE.Material;
      pos: [number, number, number];
      ctaPos: [number, number, number];
      scale?: number;
      rotate?: boolean;
    }> = [
      {
        geo: accentSphereGeo,
        mat: glossyCobaltMat,
        pos: [-6.4, 2.8, -2.6],
        ctaPos: [-5.2, 2.0, -3.2],
        scale: 1.15,
      },
      {
        geo: accentPillGeo,
        mat: glossyPurpleMat,
        pos: [6.8, 1.9, -2.9],
        ctaPos: [5.4, 1.8, -3.4],
        scale: 1.05,
        rotate: true,
      },
      {
        geo: accentCubeGeo,
        mat: satinLimeMat,
        pos: [-5.6, -2.2, -2.4],
        ctaPos: [-4.8, -1.6, -3.0],
        scale: 0.92,
        rotate: true,
      },
      {
        geo: accentRingGeo,
        mat: glossyOrangeMat,
        pos: [5.9, -2.5, -2.8],
        ctaPos: [5.0, -1.8, -3.2],
        scale: 0.92,
        rotate: true,
      },
      {
        geo: accentSphereGeo,
        mat: satinPinkMat,
        pos: [-2.8, 3.9, -4.8],
        ctaPos: [-2.4, 3.0, -4.4],
        scale: 0.85,
      },
      {
        geo: accentPillGeo,
        mat: glossyCobaltMat,
        pos: [3.4, 3.6, -5.6],
        ctaPos: [2.8, 2.8, -4.6],
        scale: 0.85,
        rotate: true,
      },
    ];

    const accents: AccentPiece[] = accentSpecs.map((spec, idx) => {
      const m = new THREE.Mesh(spec.geo, spec.mat);
      m.position.set(...spec.pos);
      if (spec.scale) m.scale.setScalar(spec.scale);
      m.rotation.set(idx * 0.4, idx * 0.55, 0.2);
      rootGroup.add(m);
      return {
        mesh: m,
        basePos: new THREE.Vector3(...spec.pos),
        ctaPos: new THREE.Vector3(...spec.ctaPos),
        rotAxis: new THREE.Vector3(0.08, 0.12, 0.05),
        phase: idx * 1.1,
        rotateSlowly: Boolean(spec.rotate),
      };
    });

    const dummy = new THREE.Object3D();
    const tempVec = new THREE.Vector3();
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    let scrollTarget = 0;
    let scrollCurrent = 0;

    const computeScrollProgress = () => {
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.min(1, Math.max(0, window.scrollY / docHeight));
    };
    scrollTarget = computeScrollProgress();
    scrollCurrent = scrollTarget;

    const onPointerMove = (e: PointerEvent) => {
      if (!isFinePointer) return;
      pointerTarget.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerTarget.y = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onScroll = () => {
      scrollTarget = computeScrollProgress();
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

    const renderFrame = (elapsed: number) => {
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.05;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.05;
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.06;

      // 8-scene choreography weights along vertical scroll
      const organizeWeight = smoothWindow(scrollCurrent, 0.11, 0.09, 0.26, 0.08);
      const networkWeight = smoothWindow(scrollCurrent, 0.27, 0.09, 0.44, 0.09);
      const pedestalRise = smoothWindow(scrollCurrent, 0.46, 0.08, 0.62, 0.09);
      const quietWeight = smoothWindow(scrollCurrent, 0.62, 0.09, 0.85, 0.08);
      const ctaWeight = Math.min(1, Math.max(0, (scrollCurrent - 0.86) / 0.12));

      // Gentle camera parallax & calm pull-back over Reviews/Pricing (quietWeight)
      camera.position.x = pointerCurrent.x * (1.1 - quietWeight * 0.45) + Math.sin(scrollCurrent * Math.PI * 2) * 0.6;
      camera.position.y = 1.3 + pointerCurrent.y * 0.55 - scrollCurrent * 1.65;
      camera.position.z = 18.5 - Math.sin(scrollCurrent * Math.PI) * 1.2 + quietWeight * 2.1 - ctaWeight * 1.8;
      camera.lookAt(0, -scrollCurrent * 1.1, -4.5);

      const motionDamp = 1 - quietWeight * 0.45;

      // Spheres transition: scattered -> organized -> connected network -> quiet outer frame
      for (let i = 0; i < sphereCount; i++) {
        const s = sphereSeeds[i];
        tempVec
          .copy(s.discoveryPos)
          .lerp(s.organizedPos, organizeWeight)
          .lerp(s.networkPos, networkWeight)
          .lerp(s.quietPos, quietWeight);

        tempVec.y += Math.sin(elapsed * 0.52 + s.phase) * 0.2 * motionDamp;
        tempVec.x += Math.cos(elapsed * 0.32 + s.phase) * 0.11 * motionDamp;

        dummy.position.copy(tempVec);
        dummy.scale.setScalar(s.scale * (1 - quietWeight * 0.15));
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        spheresInstanced.setMatrixAt(i, dummy.matrix);
      }
      spheresInstanced.instanceMatrix.needsUpdate = true;

      // Architectural Ceramic Cylinders
      for (let i = 0; i < cylCount; i++) {
        const c = cylSeeds[i];
        tempVec
          .copy(c.discoveryPos)
          .lerp(c.organizedPos, organizeWeight)
          .lerp(c.networkPos, networkWeight)
          .lerp(c.quietPos, quietWeight);

        tempVec.y += Math.cos(elapsed * 0.44 + c.phase) * 0.16 * motionDamp;

        dummy.position.copy(tempVec);
        dummy.scale.setScalar(c.scale * (1 - quietWeight * 0.15));
        dummy.rotation.set(
          Math.sin(c.phase) * 0.18 * (1 - organizeWeight),
          elapsed * 0.04 + c.phase,
          Math.cos(c.phase) * 0.16 * (1 - organizeWeight)
        );
        dummy.updateMatrix();
        cylInstanced.setMatrixAt(i, dummy.matrix);
      }
      cylInstanced.instanceMatrix.needsUpdate = true;

      // Flanking hollow frames & torus
      leftHollowFrame.position.y = 1.4 + Math.sin(elapsed * 0.45) * 0.22 * motionDamp;
      leftHollowFrame.rotation.z = -0.08 + Math.sin(elapsed * 0.25) * 0.05;

      rightTorus.position.y = -0.6 + Math.cos(elapsed * 0.42) * 0.22 * motionDamp + ctaWeight * 1.1;
      rightTorus.rotation.y = -0.45 + elapsed * 0.08;

      upperHollowFrame.position.y = 3.3 + Math.sin(elapsed * 0.38 + 1.2) * 0.18 * motionDamp;

      heroBasePlatform.position.y = -3.7 + Math.sin(elapsed * 0.5) * 0.08 - scrollCurrent * 0.85;

      // Scene 5 connected pedestals & horizontal bridges + abstract book slabs
      for (let i = 0; i < pedestals.length; i++) {
        pedestals[i].position.y = -5.4 + pedestalRise * (1.85 + i * 0.32);
      }
      for (let i = 0; i < connectors.length; i++) {
        connectors[i].position.y = -4.9 + pedestalRise * 2.1;
      }

      bookSlabLeft.position.y = -0.4 + Math.sin(elapsed * 0.4 + 0.6) * 0.2 * motionDamp;
      bookSlabLeft.rotation.y = 0.45 + networkWeight * 0.25;
      bookSlabRight.position.y = 0.8 + Math.cos(elapsed * 0.44 + 1.1) * 0.2 * motionDamp;
      bookSlabRight.rotation.y = -0.48 - networkWeight * 0.25;

      cazEmblemGroup.position.y = 3.35 + Math.sin(elapsed * 0.5 + 0.4) * 0.22 * motionDamp - scrollCurrent * 0.7;
      cazEmblemGroup.rotation.y = -0.35 + pointerCurrent.x * 0.28 + Math.sin(elapsed * 0.35) * 0.15;
      cazEmblemGroup.rotation.x = 0.12 + pointerCurrent.y * 0.14;

      // Glossy & Satin Accent Sculptures converge gently for Scene 8 Final CTA
      for (const acc of accents) {
        tempVec.copy(acc.basePos).lerp(acc.ctaPos, ctaWeight);
        acc.mesh.position.x = tempVec.x;
        acc.mesh.position.z = tempVec.z;
        acc.mesh.position.y =
          tempVec.y + Math.sin(elapsed * 0.58 + acc.phase) * 0.22 * motionDamp - scrollCurrent * 0.55;
        if (acc.rotateSlowly) {
          acc.mesh.rotation.x += acc.rotAxis.x * 0.018 * motionDamp;
          acc.mesh.rotation.y += acc.rotAxis.y * 0.022 * motionDamp;
        }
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
      setWebglFailed(true);
    };

    canvasEl.addEventListener("webglcontextlost", onContextLost);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reducedMotion) {
      renderFrame(0.8);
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

      for (const item of disposables) item.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) container.removeChild(canvasEl);
    };
  }, []);

  if (webglFailed) return null;

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}
