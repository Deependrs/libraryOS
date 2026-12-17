"use client";

import { useEffect, useRef } from "react";

export interface LayerState {
  seats: boolean;
  discovery: boolean;
  ledger: boolean;
}

interface LibraryWebGLCanvasProps {
  layers?: LayerState;
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 aPos;

uniform float uTime;
uniform float uScroll;
uniform vec2 uPointer;
uniform vec2 uResolution;
uniform float uPointBase;

out float vElev;
out float vDist;
out float vRidge;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * noise(p);
    p = rot * p * 2.02 + vec2(11.4, 7.8);
    amp *= 0.48;
  }
  return value;
}

void main() {
  vec2 worldXZ = aPos * vec2(2.6, 2.2);
  vec2 flow = worldXZ * 1.45 + vec2(uTime * 0.025, -uTime * 0.016);
  float h1 = fbm(flow);
  float h2 = 1.0 - abs(noise(flow * 1.9 + 3.2) * 2.0 - 1.0);
  float elev = (h1 * 0.72 + h2 * 0.28) - 0.34;

  // Original scroll-scrubbed 3D camera pitch & gentle rotation in both directions
  float pitch = mix(0.66, 1.16, clamp(uScroll, 0.0, 1.0));
  float yaw = (uPointer.x * 0.09) + (uScroll - 0.5) * 0.20;

  float cy = cos(yaw);
  float sy = sin(yaw);
  vec2 rotatedXZ = vec2(
    worldXZ.x * cy - worldXZ.y * sy,
    worldXZ.x * sy + worldXZ.y * cy
  );

  vec3 pos = vec3(rotatedXZ.x, elev * 0.90, rotatedXZ.y - 0.14 + uPointer.y * 0.07);

  float cp = cos(pitch);
  float sp = sin(pitch);
  float yRot = pos.y * cp - pos.z * sp;
  float zRot = pos.y * sp + pos.z * cp;

  float aspect = max(0.5, uResolution.x / max(1.0, uResolution.y));
  float depth = zRot + 2.55;
  vec2 proj = vec2(pos.x / aspect, yRot + 0.12) / max(0.45, depth * 0.54);

  gl_Position = vec4(proj.x, proj.y, clamp((depth - 0.8) / 4.2, -1.0, 1.0), 1.0);

  vElev = clamp((elev + 0.36) / 0.86, 0.0, 1.0);
  vDist = clamp(depth / 3.8, 0.0, 1.0);
  vRidge = h2;

  gl_PointSize = clamp(uPointBase * (1.60 - vDist * 0.62), 1.4, 3.3);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in float vElev;
in float vDist;
in float vRidge;

uniform float uSeatsMix;
uniform float uDiscoveryMix;
uniform float uLedgerMix;

out vec4 outColor;

void main() {
  vec2 centered = gl_PointCoord - vec2(0.5);
  float radial = dot(centered, centered);
  if (radial > 0.25) discard;

  // Original topographic iso-lines across the 3D terrain mesh
  float contourPhase = fract(vElev * 16.0);
  float isoLine = smoothstep(0.0, 0.10, contourPhase) * (1.0 - smoothstep(0.14, 0.24, contourPhase));

  // Vivid dark/saturated non-white dot colors so the 3D terrain mesh pops crisply on white #F8FAFC
  vec3 cDeepIndigo  = vec3(0.118, 0.161, 0.231); // #1E293B Rich Slate-Navy base valleys
  vec3 cRoyalBlue   = vec3(0.114, 0.306, 0.847); // #1D4ED8 Deep Electric Blue
  vec3 cDeepTeal    = vec3(0.039, 0.494, 0.459); // #0A7E75 Saturated Teal contour slope
  vec3 cCrimsonPeak = vec3(0.882, 0.114, 0.282); // #E11D48 Vivid Rose-Coral ridges

  float anyLayer = max(max(uSeatsMix, uDiscoveryMix), uLedgerMix);

  vec3 pointColor = cDeepIndigo;
  pointColor = mix(pointColor, cDeepTeal, uDiscoveryMix * smoothstep(0.22, 0.72, vElev) * 0.88);
  pointColor = mix(pointColor, cCrimsonPeak, uSeatsMix * smoothstep(0.56, 0.94, vElev) * 0.92);
  pointColor = mix(pointColor, cRoyalBlue, uLedgerMix * isoLine * (0.55 + 0.45 * vRidge));

  vec3 lineColor = mix(cRoyalBlue, cDeepTeal, uDiscoveryMix * 0.65);
  lineColor = mix(lineColor, cCrimsonPeak, uSeatsMix * smoothstep(0.60, 0.95, vElev));
  pointColor = mix(pointColor, lineColor, isoLine * 0.82);

  float edgeFade = 1.0 - smoothstep(0.58, 1.0, vDist);
  float activeAlpha = mix(0.28, 0.72, isoLine) * mix(0.45, 1.0, anyLayer);
  float alpha = clamp(activeAlpha * edgeFade * (1.0 - radial * 2.4), 0.0, 0.82);

  outColor = vec4(pointColor, alpha);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function draw2DFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scroll: number,
  layers: LayerState
) {
  ctx.clearRect(0, 0, w, h);
  const cols = 42;
  const rows = 26;
  const tiltOffset = (scroll - 0.5) * 60;

  for (let r = 0; r < rows; r++) {
    ctx.beginPath();
    const yBase = h * 0.2 + (r / rows) * h * 0.75 + tiltOffset * (r / rows - 0.5);
    for (let c = 0; c <= cols; c++) {
      const x = (c / cols) * w;
      const wave =
        Math.sin(c * 0.24 + r * 0.35 + scroll * 2.2) * 18 +
        Math.cos(c * 0.14 - r * 0.28) * 12;
      const y = yBase + wave;
      if (c === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const ratio = r / rows;
    if (layers.seats && ratio > 0.62) {
      ctx.strokeStyle = "rgba(225, 29, 72, 0.34)";
    } else if (layers.discovery && ratio > 0.32) {
      ctx.strokeStyle = "rgba(10, 126, 117, 0.34)";
    } else {
      ctx.strokeStyle = "rgba(29, 78, 216, 0.24)";
    }
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function LibraryWebGLCanvas({
  layers = { seats: true, discovery: true, ledger: true },
}: LibraryWebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetMixRef = useRef({ seats: 1, discovery: 1, ledger: 1 });

  useEffect(() => {
    targetMixRef.current = {
      seats: layers.seats ? 1 : 0,
      discovery: layers.discovery ? 1 : 0,
      ledger: layers.ledger ? 1 : 0,
    };
  }, [layers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let isDisposed = false;
    let isVisible = typeof document !== "undefined" ? !document.hidden : true;

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const mixCurrent = { ...targetMixRef.current };
    let scrollProgress = 0;

    const updateScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };

    const handleVisibility = () => {
      isVisible = !document.hidden;
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
      depth: false,
    });

    if (!gl) {
      const ctx2d = canvas.getContext("2d");
      const resize2d = () => {
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        if (ctx2d) {
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          draw2DFallback(ctx2d, window.innerWidth, window.innerHeight, scrollProgress, {
            seats: Boolean(targetMixRef.current.seats),
            discovery: Boolean(targetMixRef.current.discovery),
            ledger: Boolean(targetMixRef.current.ledger),
          });
        }
      };
      resize2d();
      window.addEventListener("resize", resize2d, { passive: true });

      const loop2d = () => {
        if (isDisposed) return;
        if (ctx2d && isVisible && !prefersReducedMotion) {
          draw2DFallback(ctx2d, window.innerWidth, window.innerHeight, scrollProgress, {
            seats: Boolean(targetMixRef.current.seats),
            discovery: Boolean(targetMixRef.current.discovery),
            ledger: Boolean(targetMixRef.current.ledger),
          });
        }
        if (!prefersReducedMotion) rafId = requestAnimationFrame(loop2d);
      };
      if (!prefersReducedMotion) rafId = requestAnimationFrame(loop2d);

      return () => {
        isDisposed = true;
        cancelAnimationFrame(rafId);
        window.removeEventListener("resize", resize2d);
        window.removeEventListener("scroll", updateScroll);
        window.removeEventListener("pointermove", handlePointerMove);
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const program = vs && fs ? gl.createProgram() : null;

    if (!program || !vs || !fs) {
      return () => {
        window.removeEventListener("scroll", updateScroll);
        window.removeEventListener("pointermove", handlePointerMove);
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const widthNow = window.innerWidth;
    const cols = widthNow >= 1024 ? 420 : widthNow >= 768 ? 280 : 130;
    const rows = widthNow >= 1024 ? 360 : widthNow >= 768 ? 240 : 130;
    const totalPoints = cols * rows;

    const positions = new Float32Array(totalPoints * 2);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const y = (r / (rows - 1)) * 2 - 1;
      for (let c = 0; c < cols; c++) {
        const x = (c / (cols - 1)) * 2 - 1;
        positions[idx++] = x;
        positions[idx++] = y;
      }
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const aPosLoc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, "uTime");
    const uScroll = gl.getUniformLocation(program, "uScroll");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uResolution = gl.getUniformLocation(program, "uResolution");
    const uPointBase = gl.getUniformLocation(program, "uPointBase");
    const uSeatsMix = gl.getUniformLocation(program, "uSeatsMix");
    const uDiscoveryMix = gl.getUniformLocation(program, "uDiscoveryMix");
    const uLedgerMix = gl.getUniformLocation(program, "uLedgerMix");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const handleResize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    let smoothScroll = scrollProgress;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      if (isDisposed) return;

      if (isVisible) {
        const elapsedSec = prefersReducedMotion ? 0 : (now - startTime) * 0.001;

        pointer.x += (pointer.tx - pointer.x) * 0.06;
        pointer.y += (pointer.ty - pointer.y) * 0.06;
        smoothScroll += (scrollProgress - smoothScroll) * 0.1;

        mixCurrent.seats += (targetMixRef.current.seats - mixCurrent.seats) * 0.08;
        mixCurrent.discovery +=
          (targetMixRef.current.discovery - mixCurrent.discovery) * 0.08;
        mixCurrent.ledger += (targetMixRef.current.ledger - mixCurrent.ledger) * 0.08;

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform1f(uTime, elapsedSec);
        gl.uniform1f(uScroll, prefersReducedMotion ? 0.15 : smoothScroll);
        gl.uniform2f(uPointer, pointer.x, pointer.y);
        gl.uniform2f(uResolution, canvas.width, canvas.height);
        gl.uniform1f(uPointBase, window.innerWidth >= 1024 ? 1.95 : 1.65);
        gl.uniform1f(uSeatsMix, mixCurrent.seats);
        gl.uniform1f(uDiscoveryMix, mixCurrent.discovery);
        gl.uniform1f(uLedgerMix, mixCurrent.ledger);

        gl.drawArrays(gl.POINTS, 0, totalPoints);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(performance.now());

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibility);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full block opacity-95" />
    </div>
  );
}
