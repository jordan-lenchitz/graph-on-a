import React, { useEffect, useRef, useState } from 'react';
import { DraggablePanel } from './DraggablePanel';
import { QuineCodeBlock } from './QuineCodeBlock';
import BgpWormholePanelRaw from './BgpWormholePanel.tsx?raw';
import './BgpWormholePanel.css';

export type WormholeScene = 'bgp' | 'monolith' | 'slop';
type ColorMode = 'auto' | 'r' | 'o' | 'y' | 'g' | 'b' | 'i' | 'v' | 'rainbow';
type QualityMode = 'lo' | 'med' | 'hi';

const COLOR_SWATCHES: Array<{
  id: ColorMode;
  label: string;
  title: string;
  hex: string;
  rgb?: [number, number, number];
}> = [
  { id: 'auto', label: 'auto', title: 'follow active gcp region', hex: '#00eaff' },
  { id: 'r', label: 'r', title: 'red', hex: '#ff2e3b', rgb: [1.0, 0.18, 0.23] },
  { id: 'o', label: 'o', title: 'orange', hex: '#ff8811', rgb: [1.0, 0.53, 0.07] },
  { id: 'y', label: 'y', title: 'yellow', hex: '#ffe135', rgb: [1.0, 0.88, 0.21] },
  { id: 'g', label: 'g', title: 'green', hex: '#00ff66', rgb: [0.0, 1.0, 0.4] },
  { id: 'b', label: 'b', title: 'blue', hex: '#00b4ff', rgb: [0.0, 0.71, 1.0] },
  { id: 'i', label: 'i', title: 'indigo', hex: '#6366f1', rgb: [0.39, 0.4, 0.95] },
  { id: 'v', label: 'v', title: 'violet', hex: '#d946ef', rgb: [0.85, 0.27, 0.94] },
  { id: 'rainbow', label: '∞', title: 'roygbiv cycle', hex: '#ff00ff' },
];

const QUALITY_SCALE: Record<QualityMode, number> = {
  lo: 0.5,
  med: 0.75,
  hi: 1.0,
};

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  const sector = Math.floor(h * 6) % 6;
  if (sector === 0) { r = c; g = x; }
  else if (sector === 1) { r = x; g = c; }
  else if (sector === 2) { g = c; b = x; }
  else if (sector === 3) { g = x; b = c; }
  else if (sector === 4) { r = x; b = c; }
  else { r = c; b = x; }
  return [r + m, g + m, b + m];
}

function resolveColorRgb(mode: ColorMode, region: string, elapsed: number): [number, number, number] {
  if (mode === 'auto') return regionToRgb(region);
  if (mode === 'rainbow') return hslToRgb((elapsed * 0.12) % 1, 0.95, 0.55);
  const found = COLOR_SWATCHES.find((s) => s.id === mode);
  return found?.rgb ?? regionToRgb(region);
}

interface BgpWormholePanelProps {
  scene: WormholeScene;
  onSceneChange: (scene: WormholeScene) => void;
  activeRegion: string;
  isPanicked: boolean;
  maxDepth: number;
  onClose: () => void;
}

const SCENE_INDEX: Record<WormholeScene, number> = {
  bgp: 0,
  monolith: 1,
  slop: 2,
};

const SCENE_LABELS: Record<WormholeScene, string> = {
  bgp: 'bgp_wormhole',
  monolith: 'cloud_monolith',
  slop: 'menger_slop',
};

function regionToRgb(region: string): [number, number, number] {
  const r = region.toLowerCase();
  if (r.includes('us-')) return [0.0, 0.92, 1.0];
  if (r.includes('europe-')) return [0.16, 1.0, 0.5];
  if (r.includes('asia-')) return [0.86, 0.3, 1.0];
  if (r.includes('africa-')) return [1.0, 0.62, 0.1];
  if (r.includes('australia-')) return [1.0, 0.28, 0.56];
  return [0.0, 1.0, 0.55];
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform vec2 u_orbit;
uniform float u_speed;
uniform int u_scene;
uniform vec3 u_accent;
uniform float u_panic;
uniform float u_failover;
uniform float u_depth;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// Scene 0: Infinite twisted BGP wormhole tunnel with packet rings
vec2 tunnelCenter(float z, vec2 mouse) {
  return vec2(
    sin(z * 0.18) * 1.45 + mouse.x * 0.9 * sin(z * 0.07),
    cos(z * 0.14) * 1.15 + mouse.y * 0.7 * cos(z * 0.09)
  );
}

float mapBgp(vec3 p, out float glowId) {
  vec2 c = tunnelCenter(p.z, u_mouse);
  vec3 q = p;
  q.xy -= c;
  q.xy *= rot(p.z * 0.16 + u_time * 0.22);

  float angle = atan(q.y, q.x);
  float r = length(q.xy);

  // Ribbed outer BGP conduit wall
  float ridges = 0.11 * sin(angle * 8.0 + p.z * 0.6) + 0.08 * sin(p.z * 2.4);
  float wall = 2.05 - r + ridges;

  // Periodic packet rings flying through the tunnel
  vec3 rp = q;
  rp.z = mod(rp.z + 1.5, 3.0) - 1.5;
  float ring = sdTorus(rp.xzy, vec2(1.42 + 0.12 * sin(p.z * 0.5), 0.045));

  // Floating packet shards
  vec3 sp = q;
  sp.xy *= rot(floor((p.z + 1.5) / 3.0) * 0.8);
  sp.z = mod(sp.z + 0.75, 1.5) - 0.75;
  sp.xy = abs(sp.xy) - vec2(0.72, 0.52);
  float shard = sdBox(sp, vec3(0.05, 0.05, 0.22));

  float d = min(wall, min(ring, shard));
  glowId = (ring < wall || shard < wall) ? 1.0 : 0.0;
  return d;
}

// Scene 1: Cloud Run obsidian monolith + orbiting container pods
float mapMonolith(vec3 p, out float matId) {
  vec3 mp = p;
  mp.y -= sin(u_time * 1.1) * 0.14;
  mp.xz *= rot(u_time * 0.28);

  // Central server monolith with carved rack-unit slots
  float body = sdRoundBox(mp, vec3(0.72, 1.55, 0.34), 0.06);
  float slots = abs(fract(mp.y * 5.0) - 0.5) - 0.08;
  float monolith = max(body, -max(slots, abs(mp.x) - 0.56));

  // Energy containment ring
  vec3 rp = p;
  rp.xy *= rot(0.35 + sin(u_time * 0.6) * 0.15);
  rp.xz *= rot(u_time * 0.5);
  float ring = sdTorus(rp, vec2(1.65, 0.025));

  // Orbiting Cloud Run container pods (bounding-sphere culled for speed)
  float pods = 1e5;
  float podBound = length(p) - 2.15;
  if (podBound < 0.35) {
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float a = u_time * (0.55 + 0.08 * fi) + fi * 1.0472;
      vec3 podPos = vec3(
        cos(a) * (1.55 + 0.25 * sin(u_time + fi)),
        sin(a * 1.5 + fi) * 0.95,
        sin(a) * (1.55 + 0.25 * cos(u_time + fi))
      );
      vec3 pp = p - podPos;
      pp.xz *= rot(u_time * 1.2 + fi);
      pods = min(pods, sdRoundBox(pp, vec3(0.16), 0.03));
    }
  } else {
    pods = podBound;
  }

  // Reflective floor plane
  float floorD = p.y + 2.05;

  float d = monolith;
  matId = 0.0;
  if (pods < d) { d = pods; matId = 1.0; }
  if (ring < d) { d = ring; matId = 2.0; }
  if (floorD < d) { d = floorD; matId = 3.0; }
  return d;
}

// Scene 2: Infinite 3D Recursive Menger Sponge
float mapMenger(vec3 p) {
  vec3 q = p;
  q.xy *= rot(u_time * 0.12 + u_orbit.x * 0.5);
  q = mod(q + 1.5, 3.0) - 1.5;

  float d = sdBox(q, vec3(1.0));
  float s = 1.0;
  for (int m = 0; m < 4; m++) {
    vec3 a = mod(q * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    d = max(d, c);
  }
  return d;
}

float mapScene(vec3 p, out float meta) {
  meta = 0.0;
  if (u_scene == 0) return mapBgp(p, meta);
  if (u_scene == 1) return mapMonolith(p, meta);
  return mapMenger(p);
}

vec3 calcNormal(vec3 p) {
  float m;
  vec2 e = vec2(0.0025, -0.0025);
  return normalize(
    e.xyy * mapScene(p + e.xyy, m) +
    e.yyx * mapScene(p + e.yyx, m) +
    e.yxy * mapScene(p + e.yxy, m) +
    e.xxx * mapScene(p + e.xxx, m)
  );
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);

  // Panic shake & chromatic offset
  float shake = u_panic * 0.014;
  uv += vec2(sin(u_time * 57.0), cos(u_time * 63.0)) * shake;

  vec3 accent = mix(u_accent, vec3(1.0, 0.12, 0.16), u_panic * 0.85);
  accent = mix(accent, vec3(1.0, 0.96, 0.82), u_failover * 0.7);
  vec3 secondary = vec3(accent.b, accent.r * 0.75, accent.g * 0.95);

  vec3 ro, rd;
  if (u_scene == 0) {
    float z = u_time * u_speed * 2.5 + u_failover * 6.0;
    ro = vec3(tunnelCenter(z, u_mouse), z);
    vec3 ta = vec3(tunnelCenter(z + 2.2, u_mouse), z + 2.2);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    rd = normalize(uv.x * uu + uv.y * vv + 1.35 * ww);
  } else if (u_scene == 1) {
    float yaw = u_orbit.x * 2.2 + u_mouse.x * 0.45;
    float pitch = clamp(u_orbit.y * 1.4 + u_mouse.y * 0.25 + 0.18, -0.55, 0.95);
    float dist = 4.6 - clamp(u_speed - 1.0, -0.8, 1.5) * 0.55;
    ro = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)) * dist;
    vec3 ta = vec3(0.0, -0.05, 0.0);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    rd = normalize(uv.x * uu + uv.y * vv + 1.55 * ww);
  } else {
    float fly = u_time * u_speed * 0.85;
    ro = vec3(0.25 * sin(fly * 0.7) + u_mouse.x * 0.4, 0.25 * cos(fly * 0.6) + u_mouse.y * 0.4, fly);
    vec3 ta = ro + vec3(sin(u_orbit.x) * 0.6, sin(u_orbit.y) * 0.5, 1.8);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    rd = normalize(uv.x * uu + uv.y * vv + 1.4 * ww);
  }

  float t = 0.0;
  float maxT = (u_scene == 1) ? 18.0 : 26.0;
  float glow = 0.0;
  float hitMeta = 0.0;
  bool hit = false;

  for (int i = 0; i < 52; i++) {
    vec3 p = ro + rd * t;
    float d = mapScene(p, hitMeta);
    glow += exp(-abs(d) * (u_scene == 0 ? 5.2 : 8.0)) * 0.034;
    if (d < 0.0025 + t * 0.0018) {
      hit = true;
      break;
    }
    t += d * 0.92;
    if (t > maxT) break;
  }

  vec3 col = vec3(0.015, 0.02, 0.032) + accent * 0.03 * (1.0 - length(uv));

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    vec3 lightDir = normalize(vec3(0.6, 0.9, -0.5));
    float diff = max(dot(n, lightDir), 0.0);
    float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    if (u_scene == 0) {
      float grid = smoothstep(0.92, 0.99, abs(sin(p.z * 3.0))) + smoothstep(0.94, 0.99, abs(sin(atan(p.y, p.x) * 8.0)));
      vec3 base = mix(vec3(0.04, 0.06, 0.09), accent, hitMeta * 0.85 + grid * 0.35);
      col = base * (0.3 + 0.8 * diff) + accent * fresnel * 0.95;
    } else if (u_scene == 1) {
      if (hitMeta > 2.5) {
        // Reflective grid floor
        vec2 g = abs(fract(p.xz * 0.85 - 0.5) - 0.5) / max(fwidth(p.xz * 0.85), vec2(0.001));
        float line = 1.0 - min(min(g.x, g.y), 1.0);
        col = vec3(0.02, 0.03, 0.04) + accent * line * 0.45 * exp(-t * 0.14);
      } else if (hitMeta > 1.5) {
        col = accent * 1.65;
      } else if (hitMeta > 0.5) {
        col = mix(vec3(0.08, 0.1, 0.14), secondary, 0.55) * (0.35 + diff) + accent * fresnel * 1.1;
      } else {
        float led = smoothstep(0.42, 0.49, abs(fract(p.y * 5.0) - 0.5));
        float spec = pow(max(dot(reflect(-lightDir, n), -rd), 0.0), 28.0);
        col = vec3(0.04, 0.05, 0.07) * (0.4 + diff) + accent * (fresnel * 1.2 + led * 0.55) + vec3(0.8) * spec * 0.5;
      }
    } else {
      float ao = exp(-t * 0.07);
      float depthTint = clamp(u_depth, 0.0, 1.0);
      vec3 base = mix(vec3(0.05, 0.08, 0.11), secondary, depthTint * 0.55 + 0.15);
      col = base * (0.25 + 0.9 * diff) * ao + accent * fresnel * 0.9;
    }

    // Distance fog
    float fog = 1.0 - exp(-t * t * (u_scene == 1 ? 0.0045 : 0.0028));
    col = mix(col, vec3(0.015, 0.02, 0.035), clamp(fog, 0.0, 1.0));
  }

  col += accent * glow * (0.7 + 0.5 * u_failover + 0.35 * u_panic);

  // Subtle scanline & vignette
  float scan = 0.95 + 0.05 * sin(gl_FragCoord.y * 1.8);
  col *= scan;
  col *= smoothstep(1.35, 0.25, length(uv));

  // Tone map + gamma
  col = col / (1.0 + col);
  col = pow(max(col, 0.0), vec3(0.4545));

  fragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

const QUINE_SNIPPET = `// WebGL2 GLSL ES 3.00 raymarcher (zero dependencies, adaptive cone-epsilon)
for (int i = 0; i < 52; i++) {
  vec3 p = ro + rd * t;
  float d = mapScene(p, hitMeta);
  glow += exp(-abs(d) * 5.2) * 0.034;
  if (d < 0.0025 + t * 0.0018) { hit = true; break; }
  t += d * 0.92;
}
// Uniforms driven by live site telemetry + ROYGBIV picker:
// u_accent <- active GCP region or ROYGBIV / rainbow cycle
// u_panic  <- osi_panic state | u_failover <- GiantRedButton warp burst`;

export const BgpWormholePanel: React.FC<BgpWormholePanelProps> = ({
  scene,
  onSceneChange,
  activeRegion,
  isPanicked,
  maxDepth,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fps, setFps] = useState(60);
  const [gpuRenderer, setGpuRenderer] = useState('probing webgl2...');
  const [speedDisplay, setSpeedDisplay] = useState(1.0);
  const [colorMode, setColorMode] = useState<ColorMode>('auto');
  const [quality, setQuality] = useState<QualityMode>('med');
  const [webglError, setWebglError] = useState<string | null>(null);

  const sceneRef = useRef<WormholeScene>(scene);
  const regionRef = useRef<string>(activeRegion);
  const panicRef = useRef<boolean>(isPanicked);
  const depthRef = useRef<number>(maxDepth);
  const colorModeRef = useRef<ColorMode>(colorMode);
  const qualityRef = useRef<QualityMode>(quality);
  const resizeFnRef = useRef<(() => void) | null>(null);

  const targetMouseRef = useRef({ x: 0, y: 0 });
  const smoothMouseRef = useRef({ x: 0, y: 0 });
  const orbitRef = useRef({ x: 0.35, y: 0.15 });
  const draggingRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const speedRef = useRef(1.0);
  const failoverBurstRef = useRef(0.0);

  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

  useEffect(() => {
    regionRef.current = activeRegion;
  }, [activeRegion]);

  useEffect(() => {
    panicRef.current = isPanicked;
  }, [isPanicked]);

  useEffect(() => {
    depthRef.current = maxDepth;
  }, [maxDepth]);

  useEffect(() => {
    colorModeRef.current = colorMode;
  }, [colorMode]);

  useEffect(() => {
    qualityRef.current = quality;
    resizeFnRef.current?.();
  }, [quality]);

  useEffect(() => {
    const onFailover = () => {
      failoverBurstRef.current = 1.0;
    };
    window.addEventListener('infra-failover-triggered', onFailover);
    return () => window.removeEventListener('infra-failover-triggered', onFailover);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      setWebglError('WebGL2 context unavailable in this browser.');
      return;
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      const renderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
      setGpuRenderer(typeof renderer === 'string' ? renderer.slice(0, 48) : 'webgl2 gpu');
    } else {
      const renderer = gl.getParameter(gl.RENDERER);
      setGpuRenderer(typeof renderer === 'string' ? renderer.slice(0, 48) : 'webgl2 gpu');
    }

    let program: WebGLProgram | null = null;
    let vs: WebGLShader | null = null;
    let fs: WebGLShader | null = null;
    let vao: WebGLVertexArrayObject | null = null;

    try {
      vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      program = gl.createProgram();
      if (!program) throw new Error('Failed to create WebGL2 program');
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program link failed');
      }
      vao = gl.createVertexArray();
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : String(err));
      return;
    }

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uOrbit = gl.getUniformLocation(program, 'u_orbit');
    const uSpeed = gl.getUniformLocation(program, 'u_speed');
    const uScene = gl.getUniformLocation(program, 'u_scene');
    const uAccent = gl.getUniformLocation(program, 'u_accent');
    const uPanic = gl.getUniformLocation(program, 'u_panic');
    const uFailover = gl.getUniformLocation(program, 'u_failover');
    const uDepth = gl.getUniformLocation(program, 'u_depth');

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const scale = QUALITY_SCALE[qualityRef.current];
      const w = Math.max(1, Math.floor(rect.width * scale));
      const h = Math.max(1, Math.floor(rect.height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resizeFnRef.current = resize;

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCount = 0;
    let fpsWindowStart = lastTime;

    const currentAccent: [number, number, number] = [...regionToRgb(regionRef.current)];
    let currentPanic = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      frameCount++;
      if (now - fpsWindowStart >= 500) {
        setFps(Math.round((frameCount * 1000) / (now - fpsWindowStart)));
        frameCount = 0;
        fpsWindowStart = now;
      }

      // Smoothly interpolate mouse, region accent, panic, and failover burst
      smoothMouseRef.current.x += (targetMouseRef.current.x - smoothMouseRef.current.x) * Math.min(1, dt * 6);
      smoothMouseRef.current.y += (targetMouseRef.current.y - smoothMouseRef.current.y) * Math.min(1, dt * 6);

      const targetAccent = resolveColorRgb(colorModeRef.current, regionRef.current, elapsed);
      const lerpRate = colorModeRef.current === 'rainbow' ? 12.0 : 5.5;
      for (let i = 0; i < 3; i++) {
        currentAccent[i] += (targetAccent[i] - currentAccent[i]) * Math.min(1, dt * lerpRate);
      }

      const targetPanic = panicRef.current ? 1.0 : 0.0;
      currentPanic += (targetPanic - currentPanic) * Math.min(1, dt * 4.0);
      failoverBurstRef.current = Math.max(0, failoverBurstRef.current - dt * 0.75);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uMouse, smoothMouseRef.current.x, smoothMouseRef.current.y);
      gl.uniform2f(uOrbit, orbitRef.current.x, orbitRef.current.y);
      gl.uniform1f(uSpeed, speedRef.current);
      gl.uniform1i(uScene, SCENE_INDEX[sceneRef.current]);
      gl.uniform3f(uAccent, currentAccent[0], currentAccent[1], currentAccent[2]);
      gl.uniform1f(uPanic, currentPanic);
      gl.uniform1f(uFailover, failoverBurstRef.current);
      gl.uniform1f(uDepth, Math.min(1, depthRef.current / 15));

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      resizeFnRef.current = null;
      ro?.disconnect();
      if (vao) gl.deleteVertexArray(vao);
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    draggingRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    targetMouseRef.current = { x: nx, y: ny };

    if (draggingRef.current.active) {
      const dx = e.clientX - draggingRef.current.lastX;
      const dy = e.clientY - draggingRef.current.lastY;
      orbitRef.current.x += dx * 0.008;
      orbitRef.current.y = Math.max(-0.9, Math.min(0.9, orbitRef.current.y + dy * 0.006));
      draggingRef.current.lastX = e.clientX;
      draggingRef.current.lastY = e.clientY;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const next = Math.max(0.25, Math.min(3.5, speedRef.current + (e.deltaY < 0 ? 0.2 : -0.2)));
    speedRef.current = Number(next.toFixed(2));
    setSpeedDisplay(speedRef.current);
  };

  const handleResetView = () => {
    orbitRef.current = { x: 0.35, y: 0.15 };
    targetMouseRef.current = { x: 0, y: 0 };
    speedRef.current = 1.0;
    setSpeedDisplay(1.0);
  };

  return (
    <DraggablePanel id="bgp-wormhole-panel" className="wormhole-panel" onClose={onClose}>
      <div className="panel-header bg-darker wormhole-header">
        <span className="dot cyan-dot"></span>
        <span>webgl2_raymarcher // {SCENE_LABELS[scene]}</span>
        <span className="header-right text-cyan">{fps} fps</span>
      </div>

      <div className="panel-content wormhole-content">
        <div className="wormhole-toolbar">
          <div className="wormhole-scene-tabs">
            {(['bgp', 'monolith', 'slop'] as WormholeScene[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`wormhole-tab-btn ${scene === key ? 'active' : ''}`}
                onClick={() => onSceneChange(key)}
              >
                {SCENE_LABELS[key]}
              </button>
            ))}
          </div>
          <div className="wormhole-right-controls">
            <div className="wormhole-quality-tabs" title="render resolution scale (lower = higher fps)">
              {(['lo', 'med', 'hi'] as QualityMode[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`wormhole-q-btn ${quality === q ? 'active' : ''}`}
                  onClick={() => setQuality(q)}
                >
                  {q}
                </button>
              ))}
            </div>
            <button type="button" className="wormhole-reset-btn" onClick={handleResetView}>
              [reset]
            </button>
          </div>
        </div>

        <div className="wormhole-color-row" role="group" aria-label="ROYGBIV color picker">
          <span className="wormhole-color-label">color:</span>
          {COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              title={swatch.title}
              className={`wormhole-swatch ${swatch.id === 'rainbow' ? 'rainbow' : ''} ${colorMode === swatch.id ? 'active' : ''}`}
              style={
                swatch.id === 'auto' || swatch.id === 'rainbow'
                  ? undefined
                  : { '--swatch-color': swatch.hex } as React.CSSProperties
              }
              onClick={() => setColorMode(swatch.id)}
            >
              {swatch.label}
            </button>
          ))}
        </div>

        <div className="wormhole-viewport">
          {webglError ? (
            <div className="wormhole-fallback">
              <div className="text-red">webgl2 init failed: {webglError}</div>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              className="wormhole-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onWheel={handleCanvasWheel}
            />
          )}
          <div className="wormhole-hud-overlay">
            <span>region: {activeRegion}</span>
            <span>warp: {speedDisplay.toFixed(2)}x</span>
            <span>{isPanicked ? 'status: BGP_PANIC' : 'glsl 300 es'}</span>
          </div>
        </div>

        <div className="wormhole-meta">
          <span title={gpuRenderer}>gpu: {gpuRenderer}</span>
          <span className="text-muted">drag: orbit/steer · scroll: warp</span>
        </div>

        <QuineCodeBlock
          summary="how_does_this_webgl2_shader_work.glsl"
          snippet={QUINE_SNIPPET}
          rawSource={BgpWormholePanelRaw}
          rawFilename="src/components/BgpWormholePanel.tsx"
          color="#00eaff"
        />
      </div>
    </DraggablePanel>
  );
};
