"use client";

import { useEffect, useRef } from "react";

interface StudentProfile3DCanvasProps {
  /** Normalized pointer offset [-1, 1] shared with 3D pass tilt */
  pointerRef?: React.MutableRefObject<{ x: number; y: number }>;
  isActiveMember?: boolean;
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

in vec3 aSeed;

uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uResolution;
uniform float uPointScale;

out float vColorMix;
out float vTwinkle;
out float vDepth;

void main() {
  // Parametric 3D orbital torus-wave geometry circling the student ID pass
  float angle = aSeed.x * 6.2831853 + uTime * (0.14 + aSeed.z * 0.10);
  float ringRadius = 0.72 + aSeed.y * 0.85;
  float waveZ = sin(angle * 3.0 + uTime * 0.7 + aSeed.y * 4.0) * 0.24;

  vec3 pos = vec3(
    cos(angle) * ringRadius * 1.45,
    sin(angle * 0.85 + aSeed.y * 2.0) * 0.52 + (aSeed.z - 0.5) * 0.85,
    sin(angle) * 0.65 + waveZ
  );

  // Smooth interactive 3D pitch & yaw from pointer movement
  float yaw = uPointer.x * 0.28;
  float pitch = uPointer.y * 0.22 + 0.18;

  float cy = cos(yaw);
  float sy = sin(yaw);
  vec2 xz = vec2(pos.x * cy - pos.z * sy, pos.x * sy + pos.z * cy);

  float cp = cos(pitch);
  float sp = sin(pitch);
  float yRot = pos.y * cp - xz.y * sp;
  float zRot = pos.y * sp + xz.y * cp;

  float aspect = max(0.55, uResolution.x / max(1.0, uResolution.y));
  float depth = zRot + 2.35;
  vec2 proj = vec2(xz.x / aspect, yRot) / max(0.45, depth * 0.56);

  gl_Position = vec4(proj.x, proj.y, clamp((depth - 0.6) / 3.8, -1.0, 1.0), 1.0);

  vColorMix = aSeed.y;
  vDepth = clamp(depth / 3.5, 0.0, 1.0);
  vTwinkle = pow(0.5 + 0.5 * sin(uTime * 2.2 + aSeed.x * 36.0), 3.0);

  gl_PointSize = clamp(uPointScale * (1.8 - vDepth * 0.65) + vTwinkle * 3.4, 2.0, 9.5);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in float vColorMix;
in float vTwinkle;
in float vDepth;

uniform float uActiveStatus;

out vec4 outColor;

void main() {
  vec2 centered = gl_PointCoord - vec2(0.5);
  float r = dot(centered, centered);
  if (r > 0.25) discard;

  // Subtle Sculptural White Accent Tones: Cobalt (#365CFF), Purple (#7551E8), Coral (#F18B82), Lime (#C9EA45)
  vec3 cCobalt = vec3(0.212, 0.361, 1.000); // #365CFF
  vec3 cPurple = vec3(0.459, 0.318, 0.910); // #7551E8
  vec3 cCoral  = vec3(0.945, 0.545, 0.510); // #F18B82
  vec3 cLime   = vec3(0.788, 0.918, 0.271); // #C9EA45

  vec3 primaryCol = mix(cCobalt, cPurple, smoothstep(0.0, 0.65, vColorMix));
  vec3 accentCol = mix(cCoral, cLime, uActiveStatus);
  vec3 col = mix(primaryCol, accentCol, smoothstep(0.72, 1.0, vColorMix));
  col = mix(col, vec3(0.78, 0.79, 0.81), vTwinkle * 0.35);

  float glow = exp(-r * 9.0);
  float alpha = clamp((0.18 + vTwinkle * 0.28) * (1.0 - smoothstep(0.55, 1.0, vDepth)) * glow, 0.0, 0.45);

  outColor = vec4(col, alpha);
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

export function StudentProfile3DCanvas({
  pointerRef,
  isActiveMember = true,
}: StudentProfile3DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStatusRef = useRef(isActiveMember ? 1 : 0);

  useEffect(() => {
    activeStatusRef.current = isActiveMember ? 1 : 0;
  }, [isActiveMember]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let isDisposed = false;
    let isVisible = typeof document !== "undefined" ? !document.hidden : true;
    const smoothPointer = { x: 0, y: 0 };

    const handleVisibility = () => {
      isVisible = !document.hidden;
    };
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    canvas.addEventListener("webglcontextlost", handleContextLost);

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
      depth: false,
    });

    if (!gl) {
      // Clean Canvas2D orbital fallback
      const ctx2d = canvas.getContext("2d");
      const pts = Array.from({ length: 64 }, (_, i) => ({
        angle: (i / 64) * Math.PI * 2,
        rad: 0.25 + ((i * 19) % 10) * 0.06,
        color: i % 4 === 0 ? "#F18B82" : i % 3 === 0 ? "#C9EA45" : i % 2 === 0 ? "#7551E8" : "#365CFF",
      }));

      const resize2d = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        ctx2d?.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize2d();
      window.addEventListener("resize", resize2d, { passive: true });

      const loop2d = (now: number) => {
        if (isDisposed) return;
        if (ctx2d && isVisible) {
          const rect = canvas.getBoundingClientRect();
          const t = prefersReducedMotion ? 0 : now * 0.0005;
          ctx2d.clearRect(0, 0, rect.width, rect.height);
          for (const p of pts) {
            const x = rect.width * (0.5 + Math.cos(p.angle + t) * p.rad);
            const y = rect.height * (0.5 + Math.sin((p.angle + t) * 0.9) * p.rad * 0.7);
            ctx2d.globalAlpha = 0.45;
            ctx2d.fillStyle = p.color;
            ctx2d.beginPath();
            ctx2d.arc(x, y, 2.2, 0, Math.PI * 2);
            ctx2d.fill();
          }
        }
        if (!prefersReducedMotion) rafId = requestAnimationFrame(loop2d);
      };
      loop2d(performance.now());

      return () => {
        isDisposed = true;
        cancelAnimationFrame(rafId);
        window.removeEventListener("resize", resize2d);
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const program = vs && fs ? gl.createProgram() : null;

    if (!program || !vs || !fs) {
      return () => {
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const count = typeof window !== "undefined" && window.innerWidth >= 768 ? 2200 : 850;
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Deterministic Halton-like distribution so orbital particles spread smoothly
      seeds[i * 3] = (i * 0.61803398875) % 1;
      seeds[i * 3 + 1] = ((i * 7919) % 997) / 997;
      seeds[i * 3 + 2] = ((i * 3571) % 613) / 613;
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

    const aSeedLoc = gl.getAttribLocation(program, "aSeed");
    gl.enableVertexAttribArray(aSeedLoc);
    gl.vertexAttribPointer(aSeedLoc, 3, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, "uTime");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uResolution = gl.getUniformLocation(program, "uResolution");
    const uPointScale = gl.getUniformLocation(program, "uPointScale");
    const uActiveStatus = gl.getUniformLocation(program, "uActiveStatus");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const handleResize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });

    const startTime = performance.now();

    const renderFrame = (now: number) => {
      if (isDisposed) return;

      if (isVisible) {
        const elapsed = prefersReducedMotion ? 0 : (now - startTime) * 0.001;
        const targetPtr = pointerRef?.current ?? { x: 0, y: 0 };
        smoothPointer.x += (targetPtr.x - smoothPointer.x) * 0.08;
        smoothPointer.y += (targetPtr.y - smoothPointer.y) * 0.08;

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform1f(uTime, elapsed);
        gl.uniform2f(uPointer, smoothPointer.x, smoothPointer.y);
        gl.uniform2f(uResolution, canvas.width, canvas.height);
        gl.uniform1f(uPointScale, window.innerWidth >= 768 ? 2.4 : 2.0);
        gl.uniform1f(uActiveStatus, activeStatusRef.current);

        gl.drawArrays(gl.POINTS, 0, count);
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
      document.removeEventListener("visibilitychange", handleVisibility);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [pointerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full block opacity-90"
    />
  );
}
