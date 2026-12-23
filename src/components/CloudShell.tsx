import React, { useState, useEffect, useRef } from 'react';
import { WasmVM } from './WasmVM';
import { calculate_sha257sum } from '../utils/sha257';
import {
  type RegionInfraResponse,
  type DebugInfraResponse,
  pick,
  randInt,
  DEPLOYED_REGIONS,
  NON_DEPLOYED_DADA_REGIONS,
  CLOUD_SEED_METRICS,
  CLOUD_SEED_AGENTS,
  CLOUD_SEED_ANOMALIES,
  QUOTA_SMASH_SKUS,
  QUOTA_SMASH_TIERS,
  QUOTA_SMASH_SIGNOFFS,
  TOASTER_ART_VARIANTS,
  KERNEL_LEAK_TAGS,
  KERNEL_LEAK_WARNINGS,
  NEURAL_SLOP_MODELS,
  NEURAL_SLOP_OPTIMIZERS,
  NEURAL_SLOP_CONCEPTS,
  GC_ARTIFACTS,
  VOID_PING_HOSTS,
  VOID_PING_NOTES,
  ENTROPY_SYNC_OUTCOMES,
} from '../utils/cloudShellFlavor';
import CloudShellRaw from './CloudShell.tsx?raw';
import SystemCorePanelRaw from './SystemCorePanel.tsx?raw';
import ChaosPanelRaw from './ChaosPanel.tsx?raw';
import NerdHomeRaw from '../NerdHome.tsx?raw';
import Sha257Raw from '../utils/sha257.ts?raw';
import QuineCodeBlockRaw from './QuineCodeBlock.tsx?raw';
import BgpWormholePanelRaw from './BgpWormholePanel.tsx?raw';
import CrtOverlayRaw from './CrtOverlay.tsx?raw';
import ReadntmeRaw from '../../public/readntme.txt?raw';
import type { WormholeScene } from './BgpWormholePanel';
import './CloudShell.css';

interface CloudShellProps {
  onClose: () => void;
  onSlopChange?: (speed: number) => void;
  onVmStart?: (requestedHostname?: string) => string | void;
  onShowOsi?: () => void;
  onShowOpenStack?: () => void;
  onShowHorse?: () => void;
  onShowSondheim?: () => void;
  onOsiPanic?: () => void;
  onRestoreAfterPanic?: () => void;
  onSpawnCowardly?: () => void;
  onContainCowardly?: () => void;
  onShowRecursive?: () => void;
  onClearRecursive?: () => void;
  onShowBouncingSlop?: () => void;
  onHideBouncingSlop?: () => void;
  onShowWormhole?: (scene?: WormholeScene) => void;
  onHideWormhole?: () => void;
  onShowCrt?: () => void;
  onHideCrt?: () => void;
  onDegaussCrt?: () => void;
  initialCommand?: string;
}

const QUINE_FILES: Record<string, { path: string; source: string; aliases: string[] }> = {
  'cloudshell.tsx': {
    path: 'src/components/CloudShell.tsx',
    source: CloudShellRaw,
    aliases: ['self', 'shell', 'cloudshell', 'cloudshell.tsx'],
  },
  'systemcorepanel.tsx': {
    path: 'src/components/SystemCorePanel.tsx',
    source: SystemCorePanelRaw,
    aliases: ['core', 'vm', 'system', 'systemcorepanel', 'systemcorepanel.tsx'],
  },
  'chaospanel.tsx': {
    path: 'src/components/ChaosPanel.tsx',
    source: ChaosPanelRaw,
    aliases: ['chaos', 'worker', 'chaospanel', 'chaospanel.tsx'],
  },
  'nerdhome.tsx': {
    path: 'src/NerdHome.tsx',
    source: NerdHomeRaw,
    aliases: ['home', 'nerd', 'nerdhome', 'nerdhome.tsx'],
  },
  'sha257.ts': {
    path: 'src/utils/sha257.ts',
    source: Sha257Raw,
    aliases: ['sha257', 'crypto', 'hash', 'sha257.ts'],
  },
  'quinecodeblock.tsx': {
    path: 'src/components/QuineCodeBlock.tsx',
    source: QuineCodeBlockRaw,
    aliases: ['quineblock', 'quinecodeblock', 'quinecodeblock.tsx'],
  },
  'bgpwormholepanel.tsx': {
    path: 'src/components/BgpWormholePanel.tsx',
    source: BgpWormholePanelRaw,
    aliases: ['wormhole', 'shader', 'glsl', 'bgpwormholepanel', 'bgpwormholepanel.tsx'],
  },
  'crtoverlay.tsx': {
    path: 'src/components/CrtOverlay.tsx',
    source: CrtOverlayRaw,
    aliases: ['crt', 'cosmic_rays', 'crtoverlay', 'crtoverlay.tsx'],
  },
  'readntme.txt': {
    path: 'public/readntme.txt',
    source: ReadntmeRaw,
    aliases: ['readntme', 'readntme.txt', 'subdomains', 'readme'],
  },
};

function resolveQuineFile(query?: string) {
  if (!query) return QUINE_FILES['cloudshell.tsx'];
  const q = query.toLowerCase().trim();
  for (const entry of Object.values(QUINE_FILES)) {
    if (entry.aliases.includes(q) || entry.path.toLowerCase() === q) {
      return entry;
    }
  }
  return null;
}

type CommandHandler = (args: string[], print: (content: React.ReactNode) => void, finish: () => void) => void | Promise<void>;

interface WhoamiServerResponse {
  ip: string | null;
  ip_version: 'IPv4' | 'IPv6' | 'unknown';
  isp: string | null;
  org: string | null;
  asn: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  postal: string | null;
  timezone: string | null;
  cf_country: string | null;
  cf_ray: string | null;
}

interface NavigatorUADataLike {
  brands?: Array<{ brand: string; version: string }>;
  mobile?: boolean;
  platform?: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function detectClientEnvironment() {
  const ua = navigator.userAgent || 'unknown';
  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUADataLike }).userAgentData;

  let browser = 'unknown browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Chrome\/|CriOS\//i.test(ua)) browser = 'Google Chrome / Chromium';
  else if (/Safari\//i.test(ua)) browser = 'Apple Safari';

  const brandHint = uaData?.brands?.find(
    b => !/not.?a.?brand/i.test(b.brand) && !/chromium/i.test(b.brand)
  );
  if (brandHint) {
    browser = `${brandHint.brand} ${brandHint.version}`;
  }

  let os = uaData?.platform || '';
  if (!os) {
    if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/CrOS/i.test(ua)) os = 'ChromeOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';
    else os = 'unknown OS';
  }

  let formFactor: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    formFactor = 'tablet';
  } else if (uaData?.mobile || /Mobi|iPhone|iPod|Android/i.test(ua)) {
    formFactor = 'mobile';
  }

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  const language = navigator.language || 'unknown';
  const viewport = `${window.innerWidth}x${window.innerHeight}`;

  return { ua, browser, os, formFactor, timezone, language, viewport };
}

type FloatRect = { x: number; y: number; width: number; height: number };

function clampFloatRect(rect: FloatRect): FloatRect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.max(Math.min(340, vw - 16), Math.min(rect.width, vw - 16));
  const height = Math.max(Math.min(220, vh - 16), Math.min(rect.height, vh - 16));
  const x = Math.max(8, Math.min(rect.x, Math.max(8, vw - width - 8)));
  const y = Math.max(8, Math.min(rect.y, Math.max(8, vh - 44)));
  return { x, y, width, height };
}

function getDefaultFloatRect(): FloatRect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(820, Math.max(340, Math.round(vw * 0.85)));
  const height = Math.min(520, Math.max(240, Math.round(vh * 0.68)));
  return clampFloatRect({
    x: Math.round((vw - width) / 2),
    y: Math.round(Math.max(24, (vh - height) / 2)),
    width,
    height,
  });
}

export const CloudShell: React.FC<CloudShellProps> = ({
  onClose,
  onSlopChange,
  onVmStart,
  onShowOsi,
  onShowOpenStack,
  onShowHorse,
  onShowSondheim,
  onOsiPanic,
  onRestoreAfterPanic,
  onSpawnCowardly,
  onContainCowardly,
  onShowRecursive,
  onClearRecursive,
  onShowBouncingSlop,
  onHideBouncingSlop,
  onShowWormhole,
  onHideWormhole,
  onShowCrt,
  onHideCrt,
  onDegaussCrt,
  initialCommand,
}) => {
  const [history, setHistory] = useState<(React.ReactNode)[]>([
    'welcome to the jordan lenchitz cloud shell.',
    '---------------------------------------------------------------------------------',
    'initializing quantum hyper-threading (14/14 cores online)...',
    'bypassing the mainframe using html and sheer willpower...',
    'loading recursive slop modules....................... [ok]',
    'warning: cowardly button containment breached.',
    'downloading more ram... 100% complete. (you now have 512 pb)',
    'reticulating splines...',
    'provisioning 10,000 serverless servers (actually just a guy named dave)... [done]',
    'establishing connection to the osi layer 7 "silly wholesome stupid" protocol...',
    '---------------------------------------------------------------------------------',
    'type "help" to summon the void and "exit" to return to it.',
    'provisioning 10000% real production environment...',
  ]);
  const [input, setInput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [shellHeight, setShellHeight] = useState(67);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isFloating, setIsFloating] = useState(false);
  const [floatRect, setFloatRect] = useState<FloatRect | null>(null);
  const [bpLevel, setBpLevel] = useState(0);
  const [isWaitingForPassword, setIsWaitingForPassword] = useState(false);
  const [onPasswordSubmit, setOnPasswordSubmit] = useState<((val: string) => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const floatDragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const floatResizeRef = useRef<{ active: boolean; startX: number; startY: number; origW: number; origH: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origW: 0,
    origH: 0,
  });

  const enterFloatMode = () => {
    setFloatRect(prev => clampFloatRect(prev ?? getDefaultFloatRect()));
    setIsFloating(true);
    setIsMinimized(false);
  };

  const exitFloatMode = () => {
    setIsFloating(false);
  };

  useEffect(() => {
    if (!isFloating) return;
    const handleViewportResize = () => {
      setFloatRect(prev => (prev ? clampFloatRect(prev) : getDefaultFloatRect()));
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, [isFloating]);

  const emitVmOffline = () => {
    window.postMessage({
      type: 'wasm-vm-telemetry',
      stage: 'offline',
      ip: '0.0.0.0',
      gateway: null,
      cores: 0,
      ram: '0mb',
    }, '*');
  };

  const handleClose = () => {
    emitVmOffline();
    onClose();
  };

  useEffect(() => {
    return () => {
      emitVmOffline();
      document.body.classList.remove('panic-shake');
    };
  }, []);

  useEffect(() => {
    if (!isMinimized && !isExecuting) {
      inputRef.current?.focus();
    }
  }, [isMinimized, isExecuting]);

  const _BP = [
    "WyI9PT0gXHUyNmExIFNNQVNILU1PTiBCQVRUTEUgUEFTUzogU0VBU09OIDEgKE5JTlRFTkRPIFNMT1ApIFx1MjZhMSA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IFwicGlrYWNodV9tYWluXCIgdGl0bGUiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGhvbG9ncmFwaGljIG1ldy10d28gc3RvY2sgb3B0aW9uIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBtYXN0ZXIgYmFsbCAoY29udGFpbnMgYSBndXkgbmFtZWQgZGF2ZSkiLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGtpcmJ5LWZsYXZvcmVkIHJlY3Vyc2l2ZSBzbG9wIiwgInRpZXIgNSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gNjAlICAtIElOIFBST0dSRVNTOiBtYXJpbydzIGJyb3dzZXIgaGlzdG9yeSAocmVkYWN0ZWQpIiwgInRpZXIgNiAgW1x1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gMCUgICAtIExPQ0tFRDogXCJtaXNzaW5nX25vXCIgZ29sZGVuIHNraW4iLCAiLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tIiwgImNhdGNoICdlbSBhbGwgb3Igc21hc2ggJ2VtIGFsbCBmb3IgJDAuMDAuIEtFRVAgR1JJTkRJTkchIl0=",
    "WyI9PT0gXHUyNmExIFNNQVNILU1PTiBCQVRUTEUgUEFTUzogU0VBU09OIDEgKENPTlRJTlVFRCkgXHUyNmExID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogXCJwaWthY2h1X21haW5cIiB0aXRsZSIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogaG9sb2dyYXBoaWMgbWV3LXR3byBzdG9jayBvcHRpb24iLCAidGllciAzICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG1hc3RlciBiYWxsIChjb250YWlucyBhIGd1eSBuYW1lZCBkYXZlKSIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDoga2lyYnktZmxhdm9yZWQgcmVjdXJzaXZlIHNsb3AiLCAidGllciA1ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG1hcmlvJ3MgYnJvd3NlciBoaXN0b3J5IChyZWRhY3RlZCkiLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXSA1MCUgICAtIElOIFBST0dSRVNTOiBcIm1pc3Npbmdfbm9cIiBnb2xkZW4gc2tpbiIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiQUxNT1NUIFRIRVJFLi4uIl0=",
    "WyI9PT0gXHUyNmExIFNFQVNPTiAxIFdSQVAtVVA6IFRIRSBGSU5BTCBTTE9QIFx1MjZhMSA9PT0iLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IFwibWlzc2luZ19ub1wiIGdvbGRlbiBza2luIiwgInRpZXIgNyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiAxLXdheSB0aWNrZXQgdG8gdGhlIGZpbmFsIGRlc3RpbmF0aW9uIChubyBpdGVtcykiLCAidGllciA4ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHdpaSBzcG9ydHMgYm93bGluZyBiYWxsICgxLjJwYiBzaXplKSIsICJTRUFTT04gMSBDT01QTEVURS4gUExFQVNFIFBBWSAkMC4wMCBUTyBVTkxPQ0sgU0VBU09OIDIuIiwgIk1BTkRBVE9SWSBNSUNST1RSQU5TQUNUSU9OIElOSVRJQVRFRC4uLiBbT0tdIiwgIlJFV0FSRDogMXggVklSVFVBTCBIVUcgRlJPTSBSRUNVUlNJVkUgS0lSQlkiXQ==",
    "WyI9PT0gXHVkODNkXHVkZDI1IFNNQVNILU1PTiBCQVRUTEUgUEFTUzogU0VBU09OIDIgKElDRSBDTElNQkVSIEVYVFJFTUUpIFx1ZDgzZFx1ZGQyNSA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IFwicGl4ZWxfcGlvbmVlclwiIGJhZGdlIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBpbmZpbml0ZSByZWNvdmVyeSBoYWNrIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gNjAlICAtIElOIFBST0dSRVNTOiBsdWlnaSdzIG1hbnNpb24gZGVlZCAoaGF1bnRlZCkiLCAiS0VFUCBHUklORElORyBUSEUgSUNFIE1PVU5UQUlOISJd",
    "WyI9PT0gXHVkODNkXHVkZDI1IFNNQVNILU1PTiBCQVRUTEUgUEFTUzogU0VBU09OIDIgKElDRSBDTElNQkVSIEVYVFJFTUUpIFx1ZDgzZFx1ZGQyNSA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IFwicGl4ZWxfcGlvbmVlclwiIGJhZGdlIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBpbmZpbml0ZSByZWNvdmVyeSBoYWNrIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBsdWlnaSdzIG1hbnNpb24gZGVlZCAoaGF1bnRlZCkiLCAiVUxUSU1BVEUgUkVXQVJEIChMRVZFTCAxMDApOiBiZWNvbWluZyBhIGNsb3VkIHJ1biBpbnN0YW5jZSAocGVybWFuZW50KSJd",
    "WyI9PT0gXHVkODNjXHVkZjVjIFNISU5PQkkgQkFUVExFIFBBU1M6IFNFQVNPTiAzIChISURERU4gTEVBRikgXHVkODNjXHVkZjVjID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogXCJyYW1lbl9lbmpveWVyXCIgdGl0bGUiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHRhY3RpY2FsIGhlYWRiYW5kICh3b3JuIG9uIHRoaWdoKSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogdGFsayBubyBqdXRzdSBtaWNyb3Bob25lIiwgInRpZXIgNCAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzd2luZyBzZXQgKHNhZCBtdXNpYyBwbGF5cykiLCAidGllciA1ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHJhc2VuZ2FuIHdhdGVyIGJhbGxvb24iLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXSA2MCUgIC0gSU4gUFJPR1JFU1M6IGZvcmJpZGRlbiBqdXRzdSBzY3JvbGwgKHBkZiBmb3JtYXQpIiwgInRpZXIgNyAgW1x1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gMCUgICAtIExPQ0tFRDogc2hhcmluZ2FuIGNvbnRhY3QgbGVuc2VzIiwgIkRPTidUIEdJVkUgVVAgWU9VUiBOSU5KQSBXQVkuLi4iXQ==",
    "WyI9PT0gXHVkODNjXHVkZjVjIFNISU5PQkkgQkFUVExFIFBBU1M6IFNFQVNPTiAzIChISURERU4gTEVBRikgXHVkODNjXHVkZjVjID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogXCJyYW1lbl9lbmpveWVyXCIgdGl0bGUiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHRhY3RpY2FsIGhlYWRiYW5kICh3b3JuIG9uIHRoaWdoKSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogdGFsayBubyBqdXRzdSBtaWNyb3Bob25lIiwgInRpZXIgNCAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzd2luZyBzZXQgKHNhZCBtdXNpYyBwbGF5cykiLCAidGllciA1ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHJhc2VuZ2FuIHdhdGVyIGJhbGxvb24iLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGZvcmJpZGRlbiBqdXRzdSBzY3JvbGwgKHBkZiBmb3JtYXQpIiwgInRpZXIgNyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gNjAlICAgLSBJTiBQUk9HUkVTUzogc2hhcmluZ2FuIGNvbnRhY3QgbGVuc2VzIiwgIkpVU1QgQSBMSVRUTEUgTU9SRSBDSEFLUkEuLi4iXQ==",
    "WyI9PT0gXHVkODNjXHVkZjVjIFNISU5PQkkgQkFUVExFIFBBU1M6IFNFQVNPTiAzIChISURERU4gTEVBRikgXHVkODNjXHVkZjVjID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogXCJyYW1lbl9lbmpveWVyXCIgdGl0bGUiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHRhY3RpY2FsIGhlYWRiYW5kICh3b3JuIG9uIHRoaWdoKSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogdGFsayBubyBqdXRzdSBtaWNyb3Bob25lIiwgInRpZXIgNCAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzd2luZyBzZXQgKHNhZCBtdXNpYyBwbGF5cykiLCAidGllciA1ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHJhc2VuZ2FuIHdhdGVyIGJhbGxvb24iLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGZvcmJpZGRlbiBqdXRzdSBzY3JvbGwgKHBkZiBmb3JtYXQpIiwgInRpZXIgNyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAgIC0gVU5MT0NLRUQ6IHNoYXJpbmdhbiBjb250YWN0IGxlbnNlcyIsICJVTFRJTUFURSBSRVdBUkQgKExFVkVMIDEwMCk6IGluZmluaXRlIHRzdWt1eW9taSAoQ2xvdWQgUnVuIHNjYWxlKSJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgMS83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDEiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgMi83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDIiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgMy83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciAzICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDMiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgNC83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDQiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgNS83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciA1ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDUiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgNi83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciA2ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDYiLCAiUFJPR1JFU1NJTkcgVE8gTkVYVCBESU1FTlNJT04uLi4gUExFQVNFIFJVTiBgYmF0dGxlX3Bhc3NgIEFHQUlOLiJd",
    "WyI9PT0gXHVkODNjXHVkZjBjIEZSQUNUQUwgQkFUVExFIFBBU1M6IFNFQVNPTiA0IFBBUlQgNy83IFx1ZDgzY1x1ZGYwYyA9PT0iLCAidGllciA3ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGRpbWVuc2lvbmFsIGZyYWdtZW50IDciLCAiU0VBU09OIDQgQ09NUExFVEUhIFJVTiBgYmF0dGxlX3Bhc3NgIEZPUiBTRUFTT04gNS4iXQ==",
    "WyI9PT0gXHVkODNlXHVkZGUwIEdBTEFYWSBCUkFJTiBCQVRUTEUgUEFTUzogU0VBU09OIDUgKFRIRSBBV0FLRU5JTkcpIFx1ZDgzZVx1ZGRlMCA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG9tbmlzY2llbnQgY29uc29sZSBhd2FyZW5lc3MiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHJvb3QgYWNjZXNzIHRvIHRoZSBzaW11bGF0aW9uIiwgIlVMVElNQVRFIFJFV0FSRCAoTEVWRUwgMTAwKTogYXNjZW5kaW5nIHBhc3QgdGhlIGNsb3VkIl0=",
    "WyI9PT0gXHUyNjM4XHVmZTBmIEtVQkVSTkVURVMgREVQTE9ZTUVOVCBCQVRUTEUgUEFTUzogU0VBU09OIDYgKFlBTUwgT1ZFUkxPQUQpIFx1MjYzOFx1ZmUwZiA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGNyYXNobG9vcGJhY2tvZmYgYmFkZ2UiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG9vbWtpbGxlZCByZXBsaWNhIHNldCIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogaGVsbSBjaGFydCB3aXRoIDQ3IG5lc3RlZCB2YWx1ZXMueWFtbCBmaWxlcyIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDYwJSAgLSBJTiBQUk9HUkVTUzogY3VybCAtayBodHRwczovL2t1YmVybmV0ZXMuZGVmYXVsdC5zdmMiLCAidGllciA1ICBbXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXSAwJSAgIC0gTE9DS0VEOiByYXcgY2x1c3Rlci1hZG1pbiB0b2tlbiBsZWFrZWQgb24gc3RhY2tvdmVyZmxvdyIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiUE9EIFBFTkRJTkcuLi4gS0VFUCBSVU5OSU5HLiJd",
    "WyI9PT0gXHUyNjM4XHVmZTBmIEtVQkVSTkVURVMgREVQTE9ZTUVOVCBCQVRUTEUgUEFTUzogU0VBU09OIDYgKFlBTUwgT1ZFUkxPQUQpIFx1MjYzOFx1ZmUwZiA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGNyYXNobG9vcGJhY2tvZmYgYmFkZ2UiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG9vbWtpbGxlZCByZXBsaWNhIHNldCIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogaGVsbSBjaGFydCB3aXRoIDQ3IG5lc3RlZCB2YWx1ZXMueWFtbCBmaWxlcyIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGN1cmwgLWsgaHR0cHM6Ly9rdWJlcm5ldGVzLmRlZmF1bHQuc3ZjIiwgInRpZXIgNSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gNjAlICAgLSBJTiBQUk9HUkVTUzogcmF3IGNsdXN0ZXItYWRtaW4gdG9rZW4gbGVha2VkIG9uIHN0YWNrb3ZlcmZsb3ciLCAiLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tIiwgIllBTUwgSU5ERU5UQVRJT04gRVJST1IuLi4gS0VFUCBGSVhJTkcuIl0=",
    "WyI9PT0gXHUyNjM4XHVmZTBmIEtVQkVSTkVURVMgREVQTE9ZTUVOVCBCQVRUTEUgUEFTUzogU0VBU09OIDYgKFlBTUwgT1ZFUkxPQUQpIFx1MjYzOFx1ZmUwZiA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IGNyYXNobG9vcGJhY2tvZmYgYmFkZ2UiLCAidGllciAyICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IG9vbWtpbGxlZCByZXBsaWNhIHNldCIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogaGVsbSBjaGFydCB3aXRoIDQ3IG5lc3RlZCB2YWx1ZXMueWFtbCBmaWxlcyIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGN1cmwgLWsgaHR0cHM6Ly9rdWJlcm5ldGVzLmRlZmF1bHQuc3ZjIiwgInRpZXIgNSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAgIC0gVU5MT0NLRUQ6IHJhdyBjbHVzdGVyLWFkbWluIHRva2VuIGxlYWtlZCBvbiBzdGFja292ZXJmbG93IiwgIi0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSIsICJVTFRJTUFURSBSRVdBUkQgKExFVkVMIDEwMCk6IGRlbGV0aW5nIHByb2R1Y3Rpb24gbmFtZXNwYWNlIGF0IDQ6NTUgUE0gb24gRnJpZGF5Il0=",
    "WyI9PT0gXHVkODNlXHVkZDE2IEdQVS1QT09SIEFJIEJBVFRMRSBQQVNTOiBTRUFTT04gNyAoTExNIEZJTkUtVFVOSU5HKSBcdWQ4M2VcdWRkMTYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBwcm9tcHQtZW5naW5lZXIgY2VydGlmaWNhdGUgKHByaW50ZWQgb24gbmFwa2luKSIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogMS1wYXJhbWV0ZXIgdHJhbnNmb3JtZXIgKHByZWRpY3RzIG9ubHkgXCJzbG9wXCIpIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBydW5fY29tbWFuZCBleGVjdXRpb24gcGVybWlzc2lvbiBncmFudCIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDYwJSAgLSBJTiBQUk9HUkVTUzogYTEwMCBjbHVzdGVyIHJlbnQgaW52b2ljZSAoJDQ1MiwwMDAuMDApIiwgInRpZXIgNSAgW1x1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gMCUgICAtIExPQ0tFRDogbG9jYWwgbGxhbWEgcnVubmluZyBhdCAwLjAyIHRva2Vucy9zZWMiLCAiLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tIiwgIk9VVCBPRiBWUkFNLi4uIFJFU1RBUlRJTkcuLi4iXQ==",
    "WyI9PT0gXHVkODNlXHVkZDE2IEdQVS1QT09SIEFJIEJBVFRMRSBQQVNTOiBTRUFTT04gNyAoTExNIEZJTkUtVFVOSU5HKSBcdWQ4M2VcdWRkMTYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBwcm9tcHQtZW5naW5lZXIgY2VydGlmaWNhdGUgKHByaW50ZWQgb24gbmFwa2luKSIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogMS1wYXJhbWV0ZXIgdHJhbnNmb3JtZXIgKHByZWRpY3RzIG9ubHkgXCJzbG9wXCIpIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBydW5fY29tbWFuZCBleGVjdXRpb24gcGVybWlzc2lvbiBncmFudCIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGExMDAgY2x1c3RlciByZW50IGludm9pY2UgKCQ0NTIsMDAwLjAwKSIsICJ0aWVyIDUgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDYwJSAgIC0gSU4gUFJPR1JFU1M6IGxvY2FsIGxsYW1hIHJ1bm5pbmcgYXQgMC4wMiB0b2tlbnMvc2VjIiwgIi0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSIsICJFUE9DSCAxLzEwMDAwMDAuLi4iXQ==",
    "WyI9PT0gXHVkODNlXHVkZDE2IEdQVS1QT09SIEFJIEJBVFRMRSBQQVNTOiBTRUFTT04gNyAoTExNIEZJTkUtVFVOSU5HKSBcdWQ4M2VcdWRkMTYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBwcm9tcHQtZW5naW5lZXIgY2VydGlmaWNhdGUgKHByaW50ZWQgb24gbmFwa2luKSIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogMS1wYXJhbWV0ZXIgdHJhbnNmb3JtZXIgKHByZWRpY3RzIG9ubHkgXCJzbG9wXCIpIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBydW5fY29tbWFuZCBleGVjdXRpb24gcGVybWlzc2lvbiBncmFudCIsICJ0aWVyIDQgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGExMDAgY2x1c3RlciByZW50IGludm9pY2UgKCQ0NTIsMDAwLjAwKSIsICJ0aWVyIDUgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgICAtIFVOTE9DS0VEOiBsb2NhbCBsbGFtYSBydW5uaW5nIGF0IDAuMDIgdG9rZW5zL3NlYyIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiVUxUSU1BVEUgUkVXQVJEIChMRVZFTCAxMDApOiBzZW50aWVudCBjaGF0IGFzc2lzdGFudCB3aG8gcmVmdXNlcyB0byBjb2RlIGFuZCB3cml0ZXMgcG9lbXMgaW5zdGVhZCJd",
    "WyI9PT0gXHVkODNkXHVkY2RmIExFR0FDWSBNQUlORlJBTUUgQkFUVExFIFBBU1M6IFNFQVNPTiA4IChDT0JPTCBNRUxURE9XTikgXHVkODNkXHVkY2RmID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogcHVuY2ggY2FyZCBlbXVsYXRvciIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogeTJrIGNvbXBsaWFuY2UgY2VydGlmaWNhdGUgKHNpZ25lZCBpbiAyMDI2KSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDYwJSAgLSBJTiBQUk9HUkVTUzogZ3JlZW4gc2NyZWVuIGNydCBtb25pdG9yIHNoYWRvdyIsICJ0aWVyIDQgIFtcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDAlICAgLSBMT0NLRUQ6IGluZGV4IGNhcmQgd2l0aCByb290IHBhc3N3b3JkIChsb3N0IGJlaGluZCBmaWxpbmcgY2FiaW5ldCkiLCAiLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tIiwgIldBSVRJTkcgT04gVEFQRSBEUklWRS4uLiJd",
    "WyI9PT0gXHVkODNkXHVkY2RmIExFR0FDWSBNQUlORlJBTUUgQkFUVExFIFBBU1M6IFNFQVNPTiA4IChDT0JPTCBNRUxURE9XTikgXHVkODNkXHVkY2RmID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogcHVuY2ggY2FyZCBlbXVsYXRvciIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogeTJrIGNvbXBsaWFuY2UgY2VydGlmaWNhdGUgKHNpZ25lZCBpbiAyMDI2KSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGdyZWVuIHNjcmVlbiBjcnQgbW9uaXRvciBzaGFkb3ciLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXSA2MCUgICAtIElOIFBST0dSRVNTOiBpbmRleCBjYXJkIHdpdGggcm9vdCBwYXNzd29yZCAobG9zdCBiZWhpbmQgZmlsaW5nIGNhYmluZXQpIiwgIi0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSIsICJQVU5DSElORyBDQVJEUy4uLiJd",
    "WyI9PT0gXHVkODNkXHVkY2RmIExFR0FDWSBNQUlORlJBTUUgQkFUVExFIFBBU1M6IFNFQVNPTiA4IChDT0JPTCBNRUxURE9XTikgXHVkODNkXHVkY2RmID09PSIsICJ0aWVyIDEgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogcHVuY2ggY2FyZCBlbXVsYXRvciIsICJ0aWVyIDIgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgLSBVTkxPQ0tFRDogeTJrIGNvbXBsaWFuY2UgY2VydGlmaWNhdGUgKHNpZ25lZCBpbiAyMDI2KSIsICJ0aWVyIDMgIFtcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhcdTI1ODhdIDEwMCUgIC0gVU5MT0NLRUQ6IGdyZWVuIHNjcmVlbiBjcnQgbW9uaXRvciBzaGFkb3ciLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlICAgLSBVTkxPQ0tFRDogaW5kZXggY2FyZCB3aXRoIHJvb3QgcGFzc3dvcmQgKGxvc3QgYmVoaW5kIGZpbGluZyBjYWJpbmV0KSIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiVUxUSU1BVEUgUkVXQVJEIChMRVZFTCAxMDApOiBhIHBlbnNpb24gcGxhbiB0aGF0IGFjdHVhbGx5IHBheXMgb3V0IGluIHBoeXNpY2FsIGdvbGQgY29pbnMiXQ==",
    "WyI9PT0gXHUyNmQzXHVmZTBmIFdFQjMgREVDRU5UUkFMSVpFRCBCQVRUTEUgUEFTUzogU0VBU09OIDkgKFJVR1BVTEwgU0lNVUxBVE9SKSBcdTI2ZDNcdWZlMGYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBqcGVnIG9mIGEgYm9yZWQgZXF1aW5lIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzbWFydCBjb250cmFjdCB3aXRoIHJlZW50cmFuY3kgYnVnIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU5MVx1MjU5MVx1MjU5MVx1MjU5MV0gNjAlICAtIElOIFBST0dSRVNTOiBkaXNjb3JkIG1vZGVyYXRvciB0aXRsZSAodW5wYWlkKSIsICJ0aWVyIDQgIFtcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFcdTI1OTFdIDAlICAgLSBMT0NLRUQ6IGNvbGQgd2FsbGV0IHNlZWQgcGhyYXNlIG1lbW9yaXplZCBpbiBhbmNpZW50IEFyYW1haWMiLCAiLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tIiwgIlBFTkRJTkcgQkxPQ0sgQ09ORklSTUFUSU9OLi4uIl0=",
    "WyI9PT0gXHUyNmQzXHVmZTBmIFdFQjMgREVDRU5UUkFMSVpFRCBCQVRUTEUgUEFTUzogU0VBU09OIDkgKFJVR1BVTEwgU0lNVUxBVE9SKSBcdTI2ZDNcdWZlMGYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBqcGVnIG9mIGEgYm9yZWQgZXF1aW5lIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzbWFydCBjb250cmFjdCB3aXRoIHJlZW50cmFuY3kgYnVnIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAgLSBVTkxPQ0tFRDogZGlzY29yZCBtb2RlcmF0b3IgdGl0bGUgKHVucGFpZCkiLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTkxXHUyNTkxXHUyNTkxXHUyNTkxXSA2MCUgICAtIElOIFBST0dSRVNTOiBjb2xkIHdhbGxldCBzZWVkIHBocmFzZSBtZW1vcml6ZWQgaW4gYW5jaWVudCBBcmFtYWljIiwgIi0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSIsICJHQVMgRkVFUyBUT08gSElHSCwgUExFQVNFIFdBSVQuLi4iXQ==",
    "WyI9PT0gXHUyNmQzXHVmZTBmIFdFQjMgREVDRU5UUkFMSVpFRCBCQVRUTEUgUEFTUzogU0VBU09OIDkgKFJVR1BVTEwgU0lNVUxBVE9SKSBcdTI2ZDNcdWZlMGYgPT09IiwgInRpZXIgMSAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBqcGVnIG9mIGEgYm9yZWQgZXF1aW5lIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzbWFydCBjb250cmFjdCB3aXRoIHJlZW50cmFuY3kgYnVnIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAgLSBVTkxPQ0tFRDogZGlzY29yZCBtb2RlcmF0b3IgdGl0bGUgKHVucGFpZCkiLCAidGllciA0ICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlICAgLSBVTkxPQ0tFRDogY29sZCB3YWxsZXQgc2VlZCBwaHJhc2UgbWVtb3JpemVkIGluIGFuY2llbnQgQXJhbWFpYyIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiVUxUSU1BVEUgUkVXQVJEIChMRVZFTCAxMDApOiAkMC4wMDAwMDAwMDAwMDAwMDAwMDQgd29ydGggb2YgZ2FzIGZlZSByZWJhdGUiXQ==",
    "WyI9PT0gXHVkODNjXHVkZmRjXHVmZTBmIFRIRSBTSU5HVUxBUklUWSBCQVRUTEUgUEFTUzogU0VBU09OIDEwIChTUkUgUEFSQURJU0UpIFx1ZDgzY1x1ZGZkY1x1ZmUwZiA9PT0iLCAidGllciAxICBbXHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XHUyNTg4XSAxMDAlIC0gVU5MT0NLRUQ6IHB1cmUgcGxhaW4gdGV4dCBjb25zb2xlIiwgInRpZXIgMiAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBiYWNrZ3JvdW5kIGNvbG9yIHNldCB0byBwdXJlIHBsYWluIHdoaXRlIiwgInRpZXIgMyAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBzbG9wIGxldmVsIHJlZHVjZWQgdG8gMC4wMDAlIiwgInRpZXIgNCAgW1x1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OFx1MjU4OF0gMTAwJSAtIFVOTE9DS0VEOiBwZXJmZWN0IHNpbGVuY2UgKG5vIG1vcmUgYWxlcnRzKSIsICItLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0iLCAiVUxUSU1BVEUgUkVXQVJEIChMRVZFTCAxMDApOiBjb2RlIHRoYXQgd3JpdGVzIGl0c2VsZiBhbmQgaW1tZWRpYXRlbHkgcmV0aXJlcyB0aGUgYXV0aG9yIl0="
  ];

  useEffect(() => {
    if (inputRef.current && !isExecuting) inputRef.current.focus();
  }, [isExecuting, isWaitingForPassword]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTo({
        top: bodyRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [history]);

  const startDrag = (startY: number) => {
    const startHeight = shellHeight;

    const handleMove = (clientY: number) => {
      const deltaY = startY - clientY;
      const vhPx = window.innerHeight * 0.01;
      const deltaVh = deltaY / vhPx;
      setShellHeight(Math.max(10, Math.min(100, startHeight + deltaVh)));
    };

    const handleMouseMove = (moveEvent: MouseEvent) => handleMove(moveEvent.clientY);
    const handleTouchMove = (moveEvent: TouchEvent) => handleMove(moveEvent.touches[0].clientY);

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    const handleTouchEnd = () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    startDrag(e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    startDrag(e.touches[0].clientY);
  };

  const print = (content: React.ReactNode) => {
    setHistory(prev => [...prev, content]);
  };

  const commands: Record<string, CommandHandler> = {
    help: (_args, print, finish) => {
      const helpItems: Array<{ cmd: string; color: string; desc: string }> = [
        { cmd: 'quine [module]', color: '#00ffff', desc: 'outputs and sha257sums the live running source code (self/vm/chaos/home/sha257).' },
        { cmd: 'ls / cat <file>', color: '#7fff00', desc: 'lets you inspect the live virtual quine filesystem.' },
        { cmd: 'sondheim', color: '#c084fc', desc: 'summons the absurdist stupid hub v3 (sondheim inside).' },
        { cmd: 'slop_hop', color: '#f472b6', desc: 'summons and jumps straight to the sondheim stupid hub.' },
        { cmd: 'battle_pass', color: '#facc15', desc: 'checks your current season progress (greg approved).' },
        { cmd: 'osi', color: '#38bdf8', desc: 'spawns the colorful 7 layer osi absurdity panel.' },
        { cmd: 'telemetry', color: '#4ade80', desc: 'opens the openstack cluster telemetry debug window.' },
        { cmd: 'vm', color: '#a3e635', desc: 'provisions an ephemeral webassembly vm.' },
        { cmd: 'float / dock', color: '#8ab4f8', desc: 'toggles cloud shell between a floating draggable window and bottom drawer.' },
        { cmd: 'wormhole [scene]', color: '#00eaff', desc: 'opens the webgl2 3d raymarcher (bgp / monolith / slop / clear).' },
        { cmd: 'crt [off|degauss]', color: '#4ade80', desc: 'toggles the webgl2 crt + cosmic-ray bit-flip viewport overlay.' },
        { cmd: 'horse', color: '#fb923c', desc: 'fires up the equine categorization engine (100% urine free).' },
        { cmd: 'cowardly', color: '#f87171', desc: 'spawns the cowardly button in the viewport (or "cowardly clear" to contain it again).' },
        { cmd: 'recursive', color: '#38bdf8', desc: 'spawns the 15-layer fractal recursive background (or "recursive clear" to collapse).' },
        { cmd: 'sliding_slop', color: '#fb7185', desc: 'summons the sliding slopn\'t marquee in the viewport (or "sliding_slop clear" to banish).' },
        { cmd: 'slopctl', color: '#2dd4bf', desc: 'tunes the sliding slopn\'t marquee speed.' },
        { cmd: 'quota_smash', color: '#fbbf24', desc: 'maximizes gcp billing via recursive serverless invocations.' },
        { cmd: 'osi_panic', color: '#ff5252', desc: 'simulates bgp route flapping directly in the virtual dom.' },
        { cmd: 'tritone_sub', color: '#e879f9', desc: 'calculates the optimal chromatic tritone substitution vamp.' },
        { cmd: 'kernel_leak', color: '#ef4444', desc: 'drains browser memory straight into the console for no reason.' },
        { cmd: 'cloud_seed', color: '#60a5fa', desc: 'spins up a weather powered load balancer.' },
        { cmd: 'neural_slop', color: '#a78bfa', desc: 'fine tunes a 1 parameter llm on current page rotation.' },
        { cmd: 'garbage_collect', color: '#34d399', desc: 'sweeps the recursive layers for loose bits.' },
        { cmd: 'void_ping', color: '#818cf8', desc: 'sends an icmp packet to a nonexistent dimension.' },
        { cmd: 'entropy_sync', color: '#22d3ee', desc: 'syncs jitter with the cosmic microwave background.' },
        { cmd: 'root_access', color: '#fdba74', desc: 'grants full administrative privileges over a virtual toaster.' },
        { cmd: 'whoami', color: '#4ade80', desc: 'learn about who you are (in this cloud shell).' },
      ];
      print([
        <div key="header">available commands:</div>,
        ...helpItems.map(({ cmd, color, desc }) => (
          <div key={cmd} style={{ paddingLeft: '12px' }}>
            <span style={{ color, fontWeight: 'bold', display: 'inline-block', minWidth: '17ch', marginRight: '1ch' }}>
              {cmd}
            </span>
            <span>{desc}</span>
          </div>
        )),
      ]);
      finish();
    },
    ls: (_args, print, finish) => {
      print(<div className="text-cyan">quine:///workspace/src (live vite ?raw reflection):</div>);
      Object.entries(QUINE_FILES).forEach(([name, meta]) => {
        const bytes = new TextEncoder().encode(meta.source).length;
        const lines = meta.source.split('\n').length;
        print(
          <div key={name}>
            &nbsp;&nbsp;-r--r--r-- 1 quine slop {String(bytes).padStart(6, ' ')}B ({String(lines).padStart(3, ' ')}L) <span className="text-green">{name}</span> <span className="text-muted">({meta.path})</span>
          </div>
        );
      });
      finish();
    },
    cat: async (args, print, finish) => {
      if (!args[0]) {
        print('usage: cat <filename> (try "ls" to list live quine files)');
        finish();
        return;
      }
      const target = resolveQuineFile(args[0]);
      if (!target) {
        print(<div className="text-red">cat: {args[0]}: no such file in quine reflection table (try "ls")</div>);
        finish();
        return;
      }
      const hash = await calculate_sha257sum(target.source);
      print(<div className="text-cyan">=== {target.path} (sha257sum: {hash.slice(0, 24)}...) ===</div>);
      print(
        <pre style={{ maxHeight: '300px', overflowY: 'auto', background: '#111', padding: '10px', border: '1px solid #333', color: '#0f0', fontSize: '0.8rem', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
          {target.source}
        </pre>
      );
      finish();
    },
    quine: async (args, print, finish) => {
      const target = resolveQuineFile(args[0]);
      if (!target) {
        print(<div className="text-red">quine: unknown module "{args[0]}". available: self, vm, chaos, home, sha257, quineblock, readntme</div>);
        finish();
        return;
      }
      print(`[quine] reflecting live runtime AST & raw source for ${target.path}...`);
      await new Promise(r => setTimeout(r, 300));
      const hash = await calculate_sha257sum(target.source);
      const lines = target.source.split('\n').length;
      const bytes = new TextEncoder().encode(target.source).length;
      print(
        <div className="text-cyan">
          quine_target: {target.path} ({lines} lines, {bytes} bytes)<br/>
          fixed_point_status: VERIFIED (Kleene Second Recursion Theorem holds)<br/>
          sha257sum: <span className="text-purple">{hash}</span>
        </div>
      );
      print(
        <pre style={{ maxHeight: '320px', overflowY: 'auto', background: '#0a0a0a', padding: '10px', border: '1px dashed #00ffff', color: '#00ff00', fontSize: '0.78rem', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
          {target.source}
        </pre>
      );
      finish();
    },
    clear: () => {
      setHistory([]);
    },
    exit: () => {
      handleClose();
    },
    battle_pass: async (_args, print, finish) => {
      const idx = Math.min(bpLevel, _BP.length - 1);
      try {
        const lines = JSON.parse(atob(_BP[idx]));
        for (const line of lines) {
          await new Promise(r => setTimeout(r, 200));
          print(line);
        }
        setBpLevel(prev => prev + 1);
      } catch {
        print("error: battle pass module corrupted. please buy more slop.");
      }
      finish();
    },
    osi: async (_args, print, finish) => {
      print('[osi] initializing silly wholesome stupid protocol...');
      await new Promise(r => setTimeout(r, 600));
      if (onShowOsi) onShowOsi();
      print(<div className="text-purple">success: osi absurdity panel spawned at viewport coordinates (20, 100).</div>);
      finish();
    },
    telemetry: async (_args, print, finish) => {
      print('[telemetry] connecting to node-01 clusters...');
      await new Promise(r => setTimeout(r, 800));
      if (onShowOpenStack) onShowOpenStack();
      print(<div className="text-green">success: openstack telemetry window spawned at (20, 450).</div>);
      finish();
    },
    horse: async (_args, print, finish) => {
      print('[horse] initializing equine categorization engine...');
      await new Promise(r => setTimeout(r, 600));
      if (onShowHorse) onShowHorse();
      print(<div className="text-orange">success: equine categorization engine v2000 active. (100% urine free)</div>);
      finish();
    },
    cowardly: async (args, print, finish) => {
      const sub = args[0]?.toLowerCase();
      if (sub === 'clear' || sub === 'contain' || sub === 'off' || sub === 'reset') {
        if (onContainCowardly) onContainCowardly();
        print(<div className="text-green">[cowardly] containment field restored. cowardly button(s) re-contained.</div>);
        finish();
        return;
      }
      print('[cowardly] disabling containment field...');
      await new Promise(r => setTimeout(r, 300));
      if (onSpawnCowardly) onSpawnCowardly();
      print(<div className="text-red">warning: cowardly button containment breached!</div>);
      print(<div className="text-orange">success: "CATCH ME IFF YOU CATCH ME AND" is loose in the viewport. (run "cowardly clear" to re-contain)</div>);
      finish();
    },
    spawn_cowardly: async (args, print, finish) => commands.cowardly(args, print, finish),
    cowardly_button: async (args, print, finish) => commands.cowardly(args, print, finish),
    recursive: async (args, print, finish) => {
      const sub = args[0]?.toLowerCase();
      if (sub === 'clear' || sub === 'contain' || sub === 'off' || sub === 'reset') {
        if (onClearRecursive) onClearRecursive();
        print(<div className="text-green">[recursive] fractal layers collapsed. recursion depth reset to 0/15.</div>);
        finish();
        return;
      }
      print('[recursive] unfolding 15-layer spatial recursion matrix...');
      await new Promise(r => setTimeout(r, 300));
      if (onShowRecursive) onShowRecursive();
      print(<div className="text-cyan">success: recursive background active (hover layers to increase recursion depth; run "recursive clear" to collapse).</div>);
      finish();
    },
    recursivesite: async (args, print, finish) => commands.recursive(args, print, finish),
    recursive_site: async (args, print, finish) => commands.recursive(args, print, finish),
    sliding_slop: async (args, print, finish) => {
      const sub = args[0]?.toLowerCase();
      if (sub === 'clear' || sub === 'contain' || sub === 'off' || sub === 'reset') {
        if (onHideBouncingSlop) onHideBouncingSlop();
        print(<div className="text-green">[sliding_slop] slopn't marquee banished back to 300vh.</div>);
        finish();
        return;
      }
      print('[sliding_slop] elevating slopn\'t marquee from 300vh into active viewport...');
      await new Promise(r => setTimeout(r, 300));
      if (onShowBouncingSlop) onShowBouncingSlop();
      print(<div className="text-orange">success: sliding slopn't marquee active at 18vh. (use "slopctl &lt;sec&gt;" to tune speed or "sliding_slop clear" to banish)</div>);
      finish();
    },
    slidingslop: async (args, print, finish) => commands.sliding_slop(args, print, finish),
    bouncing_slop: async (args, print, finish) => commands.sliding_slop(args, print, finish),
    bouncingslop: async (args, print, finish) => commands.sliding_slop(args, print, finish),
    wormhole: async (args, print, finish) => {
      const sub = args[0]?.toLowerCase();
      if (sub === 'clear' || sub === 'off' || sub === 'close' || sub === 'hide') {
        if (onHideWormhole) onHideWormhole();
        print(<div className="text-green">[wormhole] webgl2 raymarcher collapsed. gpu context released.</div>);
        finish();
        return;
      }
      let targetScene: WormholeScene | undefined;
      if (sub === 'bgp' || sub === 'tunnel' || sub === 'wormhole') targetScene = 'bgp';
      else if (sub === 'monolith' || sub === 'rack' || sub === 'rack3d' || sub === 'cloud') targetScene = 'monolith';
      else if (sub === 'slop' || sub === 'menger' || sub === 'fractal') targetScene = 'slop';
      else if (sub) {
        print('usage: wormhole [bgp|monolith|slop|clear]');
        finish();
        return;
      }
      print(`[wormhole] compiling glsl es 3.00 raymarcher (scene: ${targetScene || 'bgp'})...`);
      await new Promise(r => setTimeout(r, 220));
      if (onShowWormhole) onShowWormhole(targetScene);
      print(
        <div className="text-cyan">
          success: webgl2 3d shader panel active (drag to orbit/steer, scroll to warp; run &quot;wormhole clear&quot; to close).
        </div>
      );
      finish();
    },
    shader: async (args, print, finish) => commands.wormhole(args, print, finish),
    rack3d: async (_args, print, finish) => commands.wormhole(['monolith'], print, finish),
    crt: async (args, print, finish) => {
      const sub = args[0]?.toLowerCase();
      if (sub === 'off' || sub === 'clear' || sub === 'close' || sub === 'disable') {
        if (onHideCrt) onHideCrt();
        print(<div className="text-green">[crt] phosphor scanline &amp; cosmic-ray overlay disabled.</div>);
        finish();
        return;
      }
      if (sub === 'degauss' || sub === 'deg' || sub === 'zap') {
        if (onDegaussCrt) onDegaussCrt();
        print(<div className="text-cyan">[crt] *BZZZT-THUNK* magnetic degauss coil fired across viewport.</div>);
        finish();
        return;
      }
      print('[crt] warming up cathode ray tube & cosmic-ray bit-flip detector...');
      await new Promise(r => setTimeout(r, 220));
      if (onShowCrt) onShowCrt();
      print(
        <div className="text-green">
          success: webgl2 crt overlay active (try &quot;crt degauss&quot; or &quot;crt off&quot;; cosmic rays spike during osi_panic).
        </div>
      );
      finish();
    },
    cosmic_rays: async (args, print, finish) => commands.crt(args, print, finish),
    degauss: async (_args, print, finish) => commands.crt(['degauss'], print, finish),
    float: (_args, print, finish) => {
      enterFloatMode();
      print(<div className="text-cyan">[cloud shell] detached into floating draggable window (drag header, resize bottom-right corner, or run &quot;dock&quot;).</div>);
      finish();
    },
    popout: (args, print, finish) => commands.float(args, print, finish),
    undock: (args, print, finish) => commands.float(args, print, finish),
    dock: (_args, print, finish) => {
      exitFloatMode();
      print(<div className="text-green">[cloud shell] docked back to bottom drawer.</div>);
      finish();
    },
    osi_panic: async (_args, print, finish) => {
      print('[osi_panic] CRITICAL: BGP ROUTE FLAPPING DETECTED ON LAYER 3.');
      await new Promise(r => setTimeout(r, 300));
      print('re-calculating spanning tree... [FAILED]');
      print('recursive loop detected in vlan 42.');
      
      document.body.classList.add('panic-shake');
      if (onOsiPanic) onOsiPanic();
      
      const flood = [
        'bgp_update: withdrawal 10.0.0.0/8 as_path: {666, 1337}',
        'bgp_update: withdrawal 172.16.0.0/12 as_path: {666, 1337}',
        'bgp_update: withdrawal 192.168.0.0/16 as_path: {666, 1337}',
        'ospf_neighbor_change: down (dead timer expired)',
        'isis_adj_change: down (adj filter mismatch)',
        'icmp_redirect: source 0.0.0.0 -> target void',
        'critical: layer 1 hyper-spectral reality de-syncing...'
      ];
      
      for (const line of flood) {
        await new Promise(r => setTimeout(r, 150));
        print(<div className="text-red">{line}</div>);
      }
      
      await new Promise(r => setTimeout(r, 1000));
      document.body.classList.remove('panic-shake');
      print(<div className="text-green">recovery: bgp route dampening applied. virtual dom stabilized.</div>);
      print(<div className="text-cyan">tip: run "restore_after_panic" to reset the ui / background and re-contain the cowardly button.</div>);
      finish();
    },
    restore_after_panic: async (_args, print, finish) => {
      print('[restore_after_panic] re-establishing cowardly button containment...');
      await new Promise(r => setTimeout(r, 200));
      document.body.classList.remove('panic-shake');
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      if (onRestoreAfterPanic) onRestoreAfterPanic();
      print('[restore_after_panic] clearing panic slopn\'t marquee & background layers...');
      await new Promise(r => setTimeout(r, 200));
      print(<div className="text-green">success: ui and background restored to nominal state.</div>);
      finish();
    },
    sondheim: async (_args, print, finish) => {
      print('[sondheim] cueing additive 12/8 vamp... summoning absurdist stupid hub v3...');
      if (onShowSondheim) onShowSondheim();
      await new Promise(r => setTimeout(r, 350));
      const el = document.getElementById('stupid-hub-bottom');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      print(<div className="text-purple">success: sondheim stupid hub v3 spawned in viewport.</div>);
      finish();
    },
    slop_hop: async (_args, print, finish) => {
      print('[slop_hop] initiating high-velocity descent to sondheim hub...');
      if (onShowSondheim) onShowSondheim();
      await new Promise(r => setTimeout(r, 350));
      const el = document.getElementById('stupid-hub-bottom');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        print(<div className="text-green">success: target acquired. sondheim hub active.</div>);
      } else {
        print(<div className="text-purple">sondheim hub summoned.</div>);
      }
      finish();
    },
    vm: async (args, print, finish) => {
      print('booting v86 x86-to-wasm jit engine...');
      const vmHostname = onVmStart ? (onVmStart(args[0]) || undefined) : undefined;
      print('provisioning ephemeral webassembly vm...');
      print(<div className="text-green">success: environment attached. entering wasm vm...</div>);
      print(
        <WasmVM
          imagePath=""
          hostname={vmHostname}
          onExit={() => {
            print(<div className="text-muted">[vm] exited wasm vm session. returned to cloud shell.</div>);
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
        />
      );
      finish();
    },
    ydb: async (args, print, finish) => commands.vm(args, print, finish),

    quota_smash: async (_args, print, finish) => {
      print('[quota smash] initializing architecture expansion...');
      const regionInfo = await fetchJsonWithTimeout<RegionInfraResponse>('/infra/region', 1800);
      const activeRegion = regionInfo?.region || 'local';
      await new Promise(r => setTimeout(r, 350));
      print(`[quota smash] deployment target: global (5 active failover regions + ${randInt(18, 34)} imaginary zones)`);
      for (const r of DEPLOYED_REGIONS) {
        await new Promise(res => setTimeout(res, 180));
        const tier = pick(QUOTA_SMASH_TIERS);
        const originTag = r === activeRegion ? ' (ACTIVE ORIGIN — ALREADY MELTING)' : '';
        print(`[quota smash] region: ${r}${originTag} -> tier: ${tier} (smashing quota...)`);
      }
      print('[quota smash] load balancer: global premium (anycast ipv6/ipv4 enabled)');
      const shuffledSkus = [...QUOTA_SMASH_SKUS].sort(() => Math.random() - 0.5).slice(0, 3);
      for (const sku of shuffledSkus) {
        await new Promise(res => setTimeout(res, 160));
        print(`[quota smash] ${sku}`);
      }
      await new Promise(r => setTimeout(r, 500));
      const burn = (1_200_000_000 + Math.random() * 8_600_000_000).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      print(<div className="text-purple" style={{ fontWeight: 'bold' }}>theoretical maximum burn: ${burn} / month.</div>);
      print(<div className="text-green">{pick(QUOTA_SMASH_SIGNOFFS)}</div>);
      finish();
    },
    tritone_sub: async (_args, print, finish) => {
      const timestamp = Date.now();
      const roots = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];
      const extensions = ['maj7', '7', 'm7', 'dim7', 'aug7'];
      
      const genProg = () => {
        const r1 = roots[Math.floor(Math.random() * roots.length)];
        const r2 = roots[Math.floor(Math.random() * roots.length)];
        const e1 = extensions[Math.floor(Math.random() * extensions.length)];
        const e2 = extensions[Math.floor(Math.random() * extensions.length)];
        return `${r1}${e1} | ${r2}${e2}`;
      };

      const secA = `${genProg()} | ${genProg()}`;
      const secB = `${genProg()} | ${genProg()}`;
      const secC = `${genProg()} | ${genProg()}`;
      const fullProg = `section a: ${secA}\nsection b: ${secB}\nsection c: ${secC}`;
      
      print(`[tritone] calculating unique chromatic substitution for timestamp: ${timestamp}...`);
      await new Promise(r => setTimeout(r, 600));
      
      const hash = await calculate_sha257sum(fullProg + timestamp);
      
      print(<div className="text-cyan">
        vamp result:<br/>
        &nbsp;&nbsp;section a: {secA}<br/>
        &nbsp;&nbsp;section b: {secB}<br/>
        &nbsp;&nbsp;section c: {secC}
      </div>);
      
      print(<div className="text-purple" style={{ fontSize: '0.8rem', marginTop: '5px' }}>
        SHA257SUM: {hash}<br/>
        (PROVEN UNIQUE VIA 35-ROUND RECURSIVE SALT INTERLEAVING)
      </div>);
      
      print('[tritone] voice-leading: chromatic descent established.');
      finish();
    },
    slopctl: (args, print, finish) => {
      const speed = parseFloat(args[0]);
      if (isNaN(speed)) {
        print('usage: slopctl <speed_in_seconds>');
        print('current slop collision physics tuned to 15s/rotation.');
      } else {
        if (onSlopChange) onSlopChange(speed);
        if (onShowBouncingSlop) onShowBouncingSlop();
        print(`[slop] collision physics re-tuned to ${speed}s. recursion stability: nominal.`);
      }
      finish();
    },

    kernel_leak: async (_args, print, finish) => {
      print('[kernel_leak] initializing memory siphon...');
      const debugInfo = await fetchJsonWithTimeout<DebugInfraResponse>('/infra/debug', 1500);
      const perfMem = (performance as Performance & { memory?: { usedJSHeapSize?: number; jsHeapSizeLimit?: number } }).memory;
      if (debugInfo?.memory_usage?.rss || perfMem?.usedJSHeapSize) {
        const parts: string[] = [];
        if (debugInfo?.memory_usage?.rss) {
          parts.push(`origin rss: ${(debugInfo.memory_usage.rss / 1048576).toFixed(1)}MB`);
        }
        if (debugInfo?.memory_usage?.heapUsed) {
          parts.push(`origin heap: ${(debugInfo.memory_usage.heapUsed / 1048576).toFixed(1)}MB`);
        }
        if (debugInfo?.obscure_telemetry?.pid) {
          parts.push(`pid: ${debugInfo.obscure_telemetry.pid}`);
        }
        if (perfMem?.usedJSHeapSize) {
          parts.push(`browser heap: ${(perfMem.usedJSHeapSize / 1048576).toFixed(1)}MB`);
        }
        print(<div className="text-cyan">[kernel_leak] live target: {parts.join(' | ')}</div>);
      }
      await new Promise(r => setTimeout(r, 300));
      const lines = randInt(28, 38);
      for (let i = 0; i < lines; i++) {
        await new Promise(r => setTimeout(r, 35));
        const addr = Math.floor(Math.random() * 0xFFFFFFFF).toString(16).padStart(8, '0');
        const data = Array.from({ length: 4 }, () => Math.floor(Math.random() * 0xFFFF).toString(16).padStart(4, '0')).join(' ');
        const ascii = Math.random() < 0.22
          ? `  |${pick(KERNEL_LEAK_TAGS)}|`
          : `  |${Array.from({ length: 8 }, () => String.fromCharCode(randInt(33, 126))).join('')}|`;
        print(
          <div className="text-red" style={{ fontSize: '0.8rem', opacity: 0.8 + Math.random() * 0.2 }}>
            LEAK at 0x{addr.toUpperCase()}: {data.toUpperCase()}{ascii}
          </div>
        );
      }
      print('[kernel_leak] browser memory successfully drained into console.');
      print(`[kernel_leak] ${pick(KERNEL_LEAK_WARNINGS)}`);
      finish();
    },

    cloud_seed: async (_args, print, finish) => {
      print('[cloud_seed] initializing weather-based load balancer...');
      const regionInfo = await fetchJsonWithTimeout<RegionInfraResponse>('/infra/region', 1800);
      const activeRegion = regionInfo?.region || 'local';
      const pop = regionInfo?.pop && regionInfo.pop !== 'direct-origin' ? ` (edge: ${regionInfo.pop})` : '';
      await new Promise(r => setTimeout(r, 500));
      const humidity = randInt(62, 99);
      const metric = pick(CLOUD_SEED_METRICS);
      print(`sampling ${metric} in ${activeRegion}${pop}... ${humidity}% (slop saturation)`);
      await new Promise(r => setTimeout(r, 700));
      print(`seeding cloud run instances with ${pick(CLOUD_SEED_AGENTS)}...`);
      await new Promise(r => setTimeout(r, 850));
      print('precipitation-based auto-scaling active.');
      const dadaRegion = pick(NON_DEPLOYED_DADA_REGIONS);
      const anomaly = pick(CLOUD_SEED_ANOMALIES)(dadaRegion);
      print(<div className="text-cyan">success: {anomaly}</div>);
      finish();
    },

    neural_slop: async (_args, print, finish) => {
      const modelName = pick(NEURAL_SLOP_MODELS);
      const optimizer = pick(NEURAL_SLOP_OPTIMIZERS);
      const concept = pick(NEURAL_SLOP_CONCEPTS);
      const domNodes = document.querySelectorAll('*').length;
      const scrollY = Math.round(window.scrollY);
      print(`[neural_slop] fine-tuning 1-parameter llm (parameter name: "${modelName}")...`);
      print(`[neural_slop] corpus: ${domNodes} dom nodes | scrollY: ${scrollY}px | shell history: ${history.length} lines`);
      await new Promise(r => setTimeout(r, 450));
      let loss = 0.85 + Math.random() * 0.25;
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 260));
        loss = Math.max(0.001, loss * (0.62 + Math.random() * 0.16) + Math.random() * 0.08);
        print(`epoch ${i + 1}/8 - loss: ${loss.toFixed(6)} (optimizer: ${optimizer})`);
      }
      const confidence = (1.1 + Math.random() * 6.8).toFixed(1);
      print(
        <div className="text-purple">
          training complete. "{modelName}" now understands the concept of "{concept}" with {confidence}% confidence.
        </div>
      );
      finish();
    },

    garbage_collect: async (_args, print, finish) => {
      const layers = ['physical', 'data-link', 'network', 'transport', 'session', 'presentation', 'application', 'absurdity'];
      const domNodes = document.querySelectorAll('*').length;
      print(`[garbage_collect] scanning ${domNodes} live dom nodes and ${history.length} terminal entries...`);
      for (const layer of layers) {
        print(`sweeping layer: ${layer}...`);
        await new Promise(r => setTimeout(r, 240));
        const dots = '#'.repeat(10);
        print(`[${layer}] [${dots}] 100% (recovered ${pick(GC_ARTIFACTS)})`);
      }
      print(
        <div className="text-green">
          garbage collection finished. {domNodes} dom nodes remain; recursive layers are now clinically clean.
        </div>
      );
      finish();
    },

    void_ping: async (args, print, finish) => {
      const target = args[0]?.trim() || pick(VOID_PING_HOSTS);
      print(`PING ${target} (0.0.0.0): 56 data bytes`);
      const rtts: number[] = [];
      for (let i = 0; i < 4; i++) {
        await new Promise(r => setTimeout(r, 600));
        const rtt = Number((Math.random() * 4800 + 12).toFixed(1));
        rtts.push(rtt);
        print(`64 bytes from ${target}: icmp_seq=${i} ttl=0 time=${rtt.toFixed(1)}ms (${pick(VOID_PING_NOTES)})`);
      }
      const min = Math.min(...rtts).toFixed(1);
      const max = Math.max(...rtts).toFixed(1);
      const total = rtts.reduce((a, b) => a + b, 0);
      const avg = (total / rtts.length).toFixed(1);
      print(`--- ${target} ping statistics ---`);
      print(`4 packets transmitted, 4 received, 0% packet loss, time ${Math.round(total)}ms`);
      print(`rtt min/avg/max = ${min}/${avg}/${max} ms`);
      finish();
    },

    entropy_sync: async (_args, print, finish) => {
      print('[entropy_sync] listening for the cosmic microwave background... [ok]');
      const regionInfo = await fetchJsonWithTimeout<RegionInfraResponse>('/infra/region', 1500);
      await new Promise(r => setTimeout(r, 850));
      const randBuf = new Uint32Array(2);
      crypto.getRandomValues(randBuf);
      const entropyHex = Array.from(randBuf, n => n.toString(16).padStart(8, '0')).join('');
      const now = Date.now();
      const perfFrac = (performance.now() % 1).toFixed(6);
      const delta = (Math.sin(now) * 42).toFixed(4);
      const popLabel = regionInfo?.pop && regionInfo.pop !== 'direct-origin' ? regionInfo.pop : 'local-oscillator';
      print(`current timestamp: ${now} (sub-ms drift: ${perfFrac}ms | edge: ${popLabel})`);
      print(`csprng sample: 0x${entropyHex} | cosmic jitter delta: ${delta}ms`);
      print(<div className="text-cyan">sync status: {pick(ENTROPY_SYNC_OUTCOMES)}</div>);
      finish();
    },

    root_access: async (_args, print, finish) => {
      print('requesting administrative privileges over virtual_toaster_01...');
      await new Promise(r => setTimeout(r, 500));
      print('please enter the secret crumb-management password.');

      const enteredPassword = await new Promise<string>(resolve => {
        setIsWaitingForPassword(true);
        setOnPasswordSubmit(() => (val: string) => {
          resolve(val);
        });
        setIsExecuting(false);
      });

      setIsExecuting(true);
      setOnPasswordSubmit(null);
      const lowerPw = enteredPassword.trim().toLowerCase();
      if (!lowerPw) {
        print('bold move: passwordless sourdough authentication accepted.');
      } else if (/sourdough|bread|toast|crumb|bagel|rye/.test(lowerPw)) {
        print('master baker credentials recognized. upgrading to artisanal root...');
      } else if (['admin', 'password', '1234', 'root', 'qwerty'].includes(lowerPw)) {
        print('classic passphrase. auditing skipped out of respect for tradition...');
      } else {
        print(`verifying ${enteredPassword.length}-char passphrase with the sourdough-authority...`);
      }
      await new Promise(r => setTimeout(r, 850));
      const variant = pick(TOASTER_ART_VARIANTS);
      print(<div className="text-green">access granted. you are now the toaster king ({variant.label} edition).</div>);
      print(<pre className="text-orange" style={{ lineHeight: '1', fontSize: '10px' }}>{variant.art}</pre>);
      print(`toast_level: ${pick(variant.levels)}`);
      finish();
    },

    whoami: async (_args, print, finish) => {
      print(<div className="text-green" style={{ fontWeight: 'bold' }}>website visitor</div>);
      print(<div className="text-muted">probing edge headers, ip stack, and client fingerprint...</div>);

      const [serverInfo, v4Probe, v6Probe] = await Promise.all([
        fetchJsonWithTimeout<WhoamiServerResponse>('/infra/whoami', 2500),
        fetchJsonWithTimeout<{ ip?: string }>('https://api.ipify.org?format=json', 1500),
        fetchJsonWithTimeout<{ ip?: string }>('https://api6.ipify.org?format=json', 1500),
      ]);

      const ipv4 = v4Probe?.ip || (serverInfo?.ip_version === 'IPv4' ? serverInfo.ip : null);
      const ipv6 = v6Probe?.ip || (serverInfo?.ip_version === 'IPv6' ? serverInfo.ip : null);

      let stackLabel = 'unknown (masked or unreachable)';
      if (ipv4 && ipv6) stackLabel = 'both (dual-stack IPv4 + IPv6)';
      else if (ipv4) stackLabel = 'v4 (IPv4 only)';
      else if (ipv6) stackLabel = 'v6 (IPv6 only)';

      const ipDisplay = [ipv4, ipv6].filter(Boolean).join(' | ') || serverInfo?.ip || 'unavailable';

      const ispDisplay = [serverInfo?.isp, serverInfo?.org && serverInfo.org !== serverInfo.isp ? serverInfo.org : null]
        .filter(Boolean)
        .join(' / ') || 'unavailable';
      const asnDisplay = serverInfo?.asn || 'unavailable';

      const geoParts = [
        serverInfo?.city,
        serverInfo?.region,
        serverInfo?.country || serverInfo?.cf_country,
      ].filter(Boolean);
      const geoDisplay = geoParts.length > 0 ? geoParts.join(', ') : 'unavailable';
      const zipDisplay = serverInfo?.postal || 'unavailable';

      const client = detectClientEnvironment();
      const rows: Array<{ label: string; value: string; wrap?: boolean }> = [
        { label: 'ip address:', value: `${ipDisplay} (stack: ${stackLabel})` },
        { label: 'internet provider:', value: `${ispDisplay} (ASN: ${asnDisplay})` },
        { label: 'location / zip:', value: `${geoDisplay} | zip: ${zipDisplay}` },
        { label: 'visiting from:', value: `${client.browser} on ${client.os} (${client.formFactor})` },
        { label: 'user-agent:', value: client.ua, wrap: true },
        { label: 'locale / time zone / viewport:', value: `${client.language} | ${serverInfo?.timezone || client.timezone} | ${client.viewport}` },
      ];

      print(
        <div style={{ lineHeight: 1.55, marginTop: '4px' }}>
          <div className="text-cyan">
            as far as we can tell (so possibly just what your VPN wants us to believe):
          </div>
          <div style={{ paddingLeft: '12px' }}>
            {rows.map(({ label, value, wrap }) => (
              <div key={label}>
                <span className="text-orange">{label}</span>{' '}
                <span style={wrap ? { wordBreak: 'break-all' } : undefined}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      );
      finish();
    }
  };

  const runCommand = async (fullCmd: string) => {
    const trimmed = fullCmd.trim().toLowerCase();
    if (!trimmed) return;

    const [cmdName, ...args] = trimmed.split(' ');
    setHistory(prev => [...prev, <div key={Date.now()}><span className="prompt">website visitor@cloud shell:~$ </span>{trimmed}</div>]);

    const handler = commands[cmdName];
    if (handler) {
      if (cmdName !== 'clear') {
        setIsExecuting(true);
        await handler(args, print, () => setIsExecuting(false));
      } else {
        handler(args, print, () => {});
      }
    } else {
      print(`bash: ${cmdName}: command not found`);
    }
  };

  const hasRunInitialRef = useRef(false);
  const runCommandRef = useRef(runCommand);
  useEffect(() => {
    runCommandRef.current = runCommand;
  });

  useEffect(() => {
    if (!initialCommand || hasRunInitialRef.current) return;
    hasRunInitialRef.current = true;
    runCommandRef.current(initialCommand);
  }, [initialCommand]);

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isExecuting) return;

    if (e.key === 'Enter') {
      e.preventDefault();

      if (isWaitingForPassword) {
        setHistory(prev => [...prev, <div key={Date.now()}><span className="prompt">password: </span>{input.split('').map(() => '*').join('')}</div>]);
        const capturedInput = input;
        setInput('');
        setIsWaitingForPassword(false);
        if (onPasswordSubmit) onPasswordSubmit(capturedInput);
        return;
      }

      const fullCmd = input.trim().toLowerCase();
      if (!fullCmd) return;

      setCommandHistory(prev => [fullCmd, ...prev]);
      setHistoryIndex(-1);
      setInput('');

      await runCommand(fullCmd);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length > 0 && historyIndex < commandHistory.length - 1) {
        const newIndex = historyIndex + 1;
        setHistoryIndex(newIndex);
        setInput(commandHistory[newIndex]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setInput(commandHistory[newIndex]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInput('');
      }
    }
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFloating || !e.isPrimary) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, .cloud-shell-controls')) return;
    const current = floatRect ?? getDefaultFloatRect();
    floatDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x,
      origY: current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floatDragRef.current.active || !e.isPrimary) return;
    const dx = e.clientX - floatDragRef.current.startX;
    const dy = e.clientY - floatDragRef.current.startY;
    setFloatRect(prev => {
      const base = prev ?? getDefaultFloatRect();
      return clampFloatRect({
        ...base,
        x: floatDragRef.current.origX + dx,
        y: floatDragRef.current.origY + dy,
      });
    });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floatDragRef.current.active) return;
    floatDragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }
  };

  const handleHeaderDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, .cloud-shell-controls')) return;
    if (isFloating) {
      exitFloatMode();
    } else {
      enterFloatMode();
    }
  };

  const handleCornerResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFloating || !e.isPrimary) return;
    e.stopPropagation();
    const current = floatRect ?? getDefaultFloatRect();
    floatResizeRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origW: current.width,
      origH: current.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCornerResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floatResizeRef.current.active || !e.isPrimary) return;
    const dx = e.clientX - floatResizeRef.current.startX;
    const dy = e.clientY - floatResizeRef.current.startY;
    setFloatRect(prev => {
      const base = prev ?? getDefaultFloatRect();
      return clampFloatRect({
        ...base,
        width: floatResizeRef.current.origW + dx,
        height: floatResizeRef.current.origH + dy,
      });
    });
  };

  const handleCornerResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floatResizeRef.current.active) return;
    floatResizeRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }
  };

  const containerStyle: React.CSSProperties | undefined = isFloating && floatRect
    ? {
        left: `${floatRect.x}px`,
        top: `${floatRect.y}px`,
        width: `${floatRect.width}px`,
        height: isMinimized ? 'auto' : `${floatRect.height}px`,
      }
    : isMinimized
      ? undefined
      : { height: `calc(var(--vh, 1vh) * ${shellHeight})` };

  return (
    <div
      className={`cloud-shell-container ${isFloating ? 'cloud-shell-floating' : ''} ${isMinimized ? 'cloud-shell-minimized' : ''}`}
      style={containerStyle}
    >
      {!isFloating && (
        <div
          className="cloud-shell-resizer"
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
        />
      )}
      <div
        className="cloud-shell-header"
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        onDoubleClick={handleHeaderDoubleClick}
        title={isFloating ? 'drag to move · double-click to dock' : 'double-click to float'}
      >
        <span>jordan lenchitz cloud shell - https://jordanlenchitz.xyz</span>
        <div className="cloud-shell-controls">
          <button
            type="button"
            onClick={() => (isFloating ? exitFloatMode() : enterFloatMode())}
            className="cloud-shell-ctrl-btn cloud-shell-float-btn"
            title={isFloating ? 'dock cloud shell to bottom' : 'pop out cloud shell as floating window'}
            aria-label={isFloating ? 'dock cloud shell to bottom' : 'pop out cloud shell as floating window'}
          >
            {isFloating ? '⬓' : '⧉'}
          </button>
          <button
            type="button"
            onClick={() => setIsMinimized(prev => !prev)}
            className="cloud-shell-ctrl-btn"
            title={isMinimized ? 'expand cloud shell' : 'minimize cloud shell'}
            aria-label={isMinimized ? 'expand cloud shell' : 'minimize cloud shell'}
          >
            {isMinimized ? '+' : '−'}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="cloud-shell-ctrl-btn close-btn"
            title="close cloud shell"
            aria-label="close cloud shell"
          >
            ×
          </button>
        </div>
      </div>
      <div ref={bodyRef} className="cloud-shell-body" onClick={() => !isExecuting && inputRef.current?.focus()}>
        {history.map((line, i) => (
          <div key={i}>{typeof line === 'string' ? <div>{line}</div> : line}</div>
        ))}
        {(!isExecuting || isWaitingForPassword) && (
          <div className="input-line">
            <span className="prompt">{isWaitingForPassword ? 'password: ' : 'website visitor@cloud shell:~$ '}</span>
            <input 
              ref={inputRef}
              type={isWaitingForPassword ? 'password' : 'text'} 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              autoFocus
            />
          </div>
        )}
        {isExecuting && !isWaitingForPassword && <div className="cursor-blink">█</div>}
      </div>
      {isFloating && !isMinimized && (
        <div
          className="cloud-shell-corner-resizer"
          onPointerDown={handleCornerResizeDown}
          onPointerMove={handleCornerResizeMove}
          onPointerUp={handleCornerResizeUp}
          onPointerCancel={handleCornerResizeUp}
          title="drag to resize"
        />
      )}
    </div>
  );
};
