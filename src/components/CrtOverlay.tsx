import React, { useEffect, useRef } from 'react';

interface CrtOverlayProps {
  isPanicked: boolean;
  degaussNonce: number;
}

const CRT_VERTEX_SRC = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const CRT_FRAGMENT_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_panic;
uniform float u_degauss;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = v_uv;
  vec2 centered = uv * 2.0 - 1.0;

  // 1. Subtle phosphor scanlines + aperture grille
  float scanline = 0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159);
  float grille = 0.5 + 0.5 * sin(gl_FragCoord.x * 2.1);
  float darkScan = scanline * 0.18 + grille * 0.03;

  // 2. Curved CRT tube corner vignette
  vec2 curved = centered * centered;
  float edgeDist = length(centered * vec2(1.0, 0.92));
  float vignette = smoothstep(0.68, 1.42, edgeDist) * 0.58;
  float bezel = smoothstep(0.96, 1.01, max(curved.x, curved.y)) * 0.42;

  // 3. Slow vertical refresh hum bar
  float humPos = fract(u_time * 0.14);
  float hum = exp(-abs(uv.y - humPos) * 28.0) * 0.07;

  // 4. Cosmic-ray bit-flip streaks & phosphor sparks
  float tick = floor(u_time * (14.0 + u_panic * 18.0));
  float rowId = floor(gl_FragCoord.y * 0.35);
  float rowRand = hash12(vec2(rowId, tick));
  float streakThreshold = mix(0.9965, 0.975, u_panic);
  float isStreak = step(streakThreshold, rowRand);

  float xStart = hash12(vec2(rowId + 17.0, tick));
  float xLen = 0.04 + 0.22 * hash12(vec2(rowId + 43.0, tick));
  float inSegment = step(xStart, uv.x) * step(uv.x, xStart + xLen);
  float bitFlip = isStreak * inSegment;

  // Single-pixel cosmic ray scintillation
  vec2 cell = floor(gl_FragCoord.xy * 0.5);
  float spark = step(mix(0.99985, 0.9985, u_panic), hash12(cell + tick * 7.13));

  vec3 bitFlipCol = mix(vec3(0.0, 1.0, 0.85), vec3(1.0, 0.18, 0.3), hash12(vec2(tick, rowId)));
  if (u_panic > 0.5) {
    bitFlipCol = mix(bitFlipCol, vec3(1.0, 0.12, 0.16), 0.7);
  }

  // 5. Degauss magnetic interference wave
  float degaussAlpha = 0.0;
  vec3 degaussCol = vec3(0.0);
  if (u_degauss > 0.001) {
    float waveR = (1.0 - u_degauss) * 1.65;
    float d = abs(length(centered) - waveR);
    float ring = exp(-d * 14.0) * u_degauss;
    float wobble = sin(uv.y * 45.0 + u_time * 32.0) * 0.5 + 0.5;
    degaussCol = vec3(
      0.5 + 0.5 * sin(d * 25.0 + 0.0),
      0.5 + 0.5 * sin(d * 25.0 + 2.09),
      0.5 + 0.5 * sin(d * 25.0 + 4.18)
    ) * (0.7 + 0.3 * wobble);
    degaussAlpha = ring * 0.55;
  }

  // Composite dark scan/vignette + bright phosphor/cosmic/degauss layers
  float darkAlpha = clamp(darkScan + vignette + bezel, 0.0, 0.72);
  vec3 brightCol =
    vec3(0.12, 0.95, 0.45) * hum +
    bitFlipCol * (bitFlip * 0.75 + spark * 0.95) +
    degaussCol * degaussAlpha;
  float brightAlpha = clamp(hum + bitFlip * 0.5 + spark * 0.75 + degaussAlpha, 0.0, 0.85);

  float outAlpha = clamp(darkAlpha + brightAlpha * (1.0 - darkAlpha * 0.5), 0.0, 0.85);
  vec3 outRgb = brightCol;

  fragColor = vec4(outRgb, outAlpha);
}
`;

function createCrtShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('CRT shader creation failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s) || 'CRT shader compile error';
    gl.deleteShader(s);
    throw new Error(info);
  }
  return s;
}

export const CrtOverlay: React.FC<CrtOverlayProps> = ({ isPanicked, degaussNonce }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panicRef = useRef(isPanicked);
  const degaussRef = useRef(0.0);

  useEffect(() => {
    panicRef.current = isPanicked;
  }, [isPanicked]);

  useEffect(() => {
    if (degaussNonce > 0) {
      degaussRef.current = 1.0;
    }
  }, [degaussNonce]);

  useEffect(() => {
    const onFailover = () => {
      degaussRef.current = 1.0;
    };
    window.addEventListener('infra-failover-triggered', onFailover);
    return () => window.removeEventListener('infra-failover-triggered', onFailover);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;

    let program: WebGLProgram | null = null;
    let vs: WebGLShader | null = null;
    let fs: WebGLShader | null = null;
    let vao: WebGLVertexArrayObject | null = null;

    try {
      vs = createCrtShader(gl, gl.VERTEX_SHADER, CRT_VERTEX_SRC);
      fs = createCrtShader(gl, gl.FRAGMENT_SHADER, CRT_FRAGMENT_SRC);
      program = gl.createProgram();
      if (!program) return;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
      vao = gl.createVertexArray();
    } catch {
      return;
    }

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uPanic = gl.getUniformLocation(program, 'u_panic');
    const uDegauss = gl.getUniformLocation(program, 'u_degauss');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 0.85);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothPanic = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const targetPanic = panicRef.current ? 1.0 : 0.0;
      smoothPanic += (targetPanic - smoothPanic) * Math.min(1, dt * 4.0);
      degaussRef.current = Math.max(0, degaussRef.current - dt * 0.72);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uPanic, smoothPanic);
      gl.uniform1f(uDegauss, degaussRef.current);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (vao) gl.deleteVertexArray(vao);
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 9998,
      }}
    />
  );
};
