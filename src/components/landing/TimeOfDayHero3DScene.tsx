"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Moon, Sun, Sunrise } from "lucide-react";

export type DayPhase = "MORNING" | "AFTERNOON" | "NIGHT";

interface PhaseContent {
  phase: DayPhase;
  badge: string;
  motto: string;
  isDarkSky: boolean;
  topColor: string;
  midColor: string;
  orbColor: string;
  accentColor: string;
  particleColor: string;
}

const PHASE_META: Record<DayPhase, PhaseContent> = {
  MORNING: {
    phase: "MORNING",
    badge: "Morning Sanctuary",
    motto: "Quiet mornings build unstoppable minds — start today with clarity.",
    isDarkSky: false,
    topColor: "#FFF3D8",
    midColor: "#EBF5FF",
    orbColor: "#F39A43",
    accentColor: "#365CFF",
    particleColor: "#F59E0B",
  },
  AFTERNOON: {
    phase: "AFTERNOON",
    badge: "Afternoon Momentum",
    motto: "Discipline outlasts mood — stay anchored and finish every chapter.",
    isDarkSky: false,
    topColor: "#EAF2FF",
    midColor: "#F2EFFF",
    orbColor: "#365CFF",
    accentColor: "#7551E8",
    particleColor: "#365CFF",
  },
  NIGHT: {
    phase: "NIGHT",
    badge: "Night Focus",
    motto: "While the world slows down, calm late hours turn quiet effort into results.",
    isDarkSky: true,
    topColor: "#141B33",
    midColor: "#252958",
    orbColor: "#FFC37A",
    accentColor: "#62B9F0",
    particleColor: "#FFE6A8",
  },
};

export function detectCurrentDayPhase(): DayPhase {
  try {
    const istHourStr = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    const h = Number(istHourStr);
    if (h >= 5 && h < 12) return "MORNING";
    if (h >= 12 && h < 18) return "AFTERNOON";
    return "NIGHT";
  } catch {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return "MORNING";
    if (h >= 12 && h < 18) return "AFTERNOON";
    return "NIGHT";
  }
}

const SKY_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;

  void main() {
    float wave = sin(vUv.x * 3.2 + uTime * 0.25) * 0.04 + cos(vUv.x * 5.1 - uTime * 0.18) * 0.02;
    float mixFactor = smoothstep(0.18, 0.96, clamp(vUv.y + wave, 0.0, 1.0));
    vec3 sky = mix(uMidColor, uTopColor, mixFactor);

    // Subtle executive aurora ribbon across upper sky
    float ribbon = exp(-pow((vUv.y - 0.68 - sin(vUv.x * 3.6 + uTime * 0.35) * 0.07) * 5.5, 2.0));
    sky = mix(sky, uAccentColor, ribbon * 0.11);

    // Dissolve smoothly into #F7F7F5 Pearl White across the bottom 38%
    vec3 pearl = vec3(0.969, 0.969, 0.961);
    float pearlBlend = 1.0 - smoothstep(0.08, 0.56, vUv.y);
    sky = mix(sky, pearl, pearlBlend);

    float alpha = smoothstep(0.0, 0.28, vUv.y) * 0.96;
    gl_FragColor = vec4(sky, alpha);
  }
`;

export function TimeOfDayBackdropCanvas({ phase }: { phase: DayPhase }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const phaseRef = useRef<DayPhase>(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const width = container.clientWidth || window.innerWidth;
    const height = Math.max(460, container.clientHeight || 560);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isFinePointer = window.matchMedia("(pointer: fine)").matches;
    const lowPower =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;

    if (lowPower) {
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, height), 0.1, 60);
    camera.position.set(0, 0.3, 12);

    const disposables: Array<{ dispose: () => void }> = [];

    const skyUniforms = {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(PHASE_META[phaseRef.current].topColor) },
      uMidColor: { value: new THREE.Color(PHASE_META[phaseRef.current].midColor) },
      uAccentColor: { value: new THREE.Color(PHASE_META[phaseRef.current].accentColor) },
    };
    const skyGeo = new THREE.PlaneGeometry(38, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const skyPlane = new THREE.Mesh(skyGeo, skyMat);
    skyPlane.position.set(0, 0.8, -8);
    scene.add(skyPlane);

    const hemi = new THREE.HemisphereLight("#FFFFFF", "#DCE8FA", 1.75);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight("#FFFFFF", 1.25);
    keyLight.position.set(4, 7, 7);
    scene.add(keyLight);
    const celestialLight = new THREE.PointLight(PHASE_META[phaseRef.current].orbColor, 1.8, 28);
    celestialLight.position.set(-6.0, 2.8, 1.5);
    scene.add(celestialLight);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Subtle Peripheral Translucent Celestial Sphere & Architectural Glass Rings
    const celestialGeo = new THREE.SphereGeometry(1.05, 28, 28);
    const celestialMat = new THREE.MeshStandardMaterial({
      color: PHASE_META[phaseRef.current].orbColor,
      emissive: PHASE_META[phaseRef.current].orbColor,
      emissiveIntensity: 0.48,
      roughness: 0.25,
      transparent: true,
      opacity: 0.85,
    });
    const celestialOrb = new THREE.Mesh(celestialGeo, celestialMat);
    celestialOrb.position.set(-6.4, 2.35, -3.5);
    worldGroup.add(celestialOrb);

    const haloGeo = new THREE.TorusGeometry(2.35, 0.04, 16, 56);
    const haloMat = new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      roughness: 0.12,
      transmission: 0.55,
      transparent: true,
      opacity: 0.58,
    });
    const leftHalo = new THREE.Mesh(haloGeo, haloMat);
    leftHalo.position.set(-6.4, 2.35, -3.6);
    leftHalo.rotation.set(0.85, 0.45, 0);
    const rightHalo = new THREE.Mesh(haloGeo, haloMat);
    rightHalo.scale.setScalar(0.85);
    rightHalo.position.set(6.4, 2.1, -3.2);
    rightHalo.rotation.set(-0.7, -0.5, 0.25);
    worldGroup.add(leftHalo, rightHalo);

    // Fine Ambient Light Motes
    const moteCount = 42;
    const moteGeo = new THREE.SphereGeometry(0.042, 8, 8);
    const moteMat = new THREE.MeshBasicMaterial({
      color: PHASE_META[phaseRef.current].particleColor,
      transparent: true,
      opacity: 0.55,
    });
    const motesInst = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    worldGroup.add(motesInst);

    const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
      x: -10.5 + ((i * 2.13) % 21.0),
      y: -0.5 + ((i * 0.83) % 4.5),
      z: -4.2 + ((i * 0.59) % 3.0),
      speed: 0.16 + (i % 5) * 0.07,
      phase: i * 0.7,
      scale: 0.5 + (i % 4) * 0.24,
    }));

    disposables.push(
      skyGeo,
      skyMat,
      celestialGeo,
      celestialMat,
      haloGeo,
      haloMat,
      moteGeo,
      moteMat
    );

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (!isFinePointer || e.pointerType === "touch") return;
      pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(460, container.clientHeight || 560);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const targetTop = new THREE.Color();
    const targetMid = new THREE.Color();
    const targetOrb = new THREE.Color();
    const targetAcc = new THREE.Color();
    const targetPart = new THREE.Color();

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    let rafId: number | null = null;
    let isDisposed = false;

    const animate = () => {
      if (isDisposed) return;
      if (typeof document !== "undefined" && document.hidden) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }

      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const activeMeta = PHASE_META[phaseRef.current];

      const lerpAmt = Math.min(1, dt * 3.0);
      targetTop.set(activeMeta.topColor);
      targetMid.set(activeMeta.midColor);
      targetOrb.set(activeMeta.orbColor);
      targetAcc.set(activeMeta.accentColor);
      targetPart.set(activeMeta.particleColor);

      skyUniforms.uTime.value = elapsed;
      skyUniforms.uTopColor.value.lerp(targetTop, lerpAmt);
      skyUniforms.uMidColor.value.lerp(targetMid, lerpAmt);
      skyUniforms.uAccentColor.value.lerp(targetAcc, lerpAmt);

      celestialMat.color.lerp(targetOrb, lerpAmt);
      celestialMat.emissive.lerp(targetOrb, lerpAmt);
      celestialLight.color.lerp(targetOrb, lerpAmt);
      moteMat.color.lerp(targetPart, lerpAmt);

      const desiredOrbX =
        phaseRef.current === "MORNING" ? -6.4 : phaseRef.current === "AFTERNOON" ? -2.2 : 6.1;
      const desiredOrbY =
        phaseRef.current === "MORNING" ? 2.1 : phaseRef.current === "AFTERNOON" ? 2.85 : 2.35;
      celestialOrb.position.x += (desiredOrbX - celestialOrb.position.x) * lerpAmt;
      celestialOrb.position.y += (desiredOrbY - celestialOrb.position.y) * lerpAmt;
      leftHalo.position.x = celestialOrb.position.x;
      leftHalo.position.y = celestialOrb.position.y;

      if (!reducedMotion) {
        leftHalo.rotation.y += dt * 0.22;
        rightHalo.rotation.y -= dt * 0.18;

        for (let i = 0; i < moteCount; i++) {
          const m = moteSeeds[i];
          const driftY = ((m.y + elapsed * m.speed + 1.0) % 4.5) - 0.5;
          dummy.position.set(m.x + Math.sin(elapsed * 0.6 + m.phase) * 0.28, driftY, m.z);
          dummy.scale.setScalar(m.scale);
          dummy.updateMatrix();
          motesInst.setMatrixAt(i, dummy.matrix);
        }
        motesInst.instanceMatrix.needsUpdate = true;
      }

      worldGroup.rotation.y += (pointerX * 0.05 - worldGroup.rotation.y) * 0.05;
      worldGroup.rotation.x += (-pointerY * 0.03 - worldGroup.rotation.x) * 0.05;

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const meta = PHASE_META[phase];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[520px] sm:h-[600px] overflow-hidden z-0"
      style={
        webglFailed
          ? {
              background: `linear-gradient(180deg, ${meta.topColor} 0%, ${meta.midColor} 58%, #F7F7F5 100%)`,
            }
          : undefined
      }
    >
      {!webglFailed && <div ref={hostRef} className="h-full w-full" />}
    </div>
  );
}

export function DayPhaseMotivationStrip({
  phase,
  onSelectPhase,
}: {
  phase: DayPhase;
  onSelectPhase: (p: DayPhase) => void;
}) {
  const meta = PHASE_META[phase];
  const PhaseIcon = phase === "MORNING" ? Sunrise : phase === "AFTERNOON" ? Sun : Moon;

  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] backdrop-blur-md transition-colors ${
            meta.isDarkSky
              ? "border-white/25 bg-white/12 text-white"
              : "border-[#E5E5E2] bg-white/90 text-[#365CFF] shadow-2xs"
          }`}
        >
          <PhaseIcon className="h-3.5 w-3.5" />
          {meta.badge}
        </span>
        <p
          className={`text-xs sm:text-sm font-semibold tracking-tight transition-colors ${
            meta.isDarkSky ? "text-white/92" : "text-[#202B50]"
          }`}
        >
          {meta.motto}
        </p>
      </div>

      <div
        className={`inline-flex self-start sm:self-auto items-center gap-1 rounded-full border p-0.5 text-[11px] font-bold backdrop-blur-md shrink-0 ${
          meta.isDarkSky
            ? "border-white/25 bg-white/10 text-white/80"
            : "border-[#E5E5E2] bg-white/85 text-[#646A75]"
        }`}
      >
        {(["MORNING", "AFTERNOON", "NIGHT"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onSelectPhase(p)}
            className={`rounded-full px-2.5 py-0.5 transition ${
              phase === p
                ? "bg-[#365CFF] text-white shadow-2xs"
                : meta.isDarkSky
                  ? "hover:text-white"
                  : "hover:text-[#171A23]"
            }`}
          >
            {p === "MORNING" ? "Morning" : p === "AFTERNOON" ? "Afternoon" : "Night"}
          </button>
        ))}
      </div>
    </div>
  );
}
