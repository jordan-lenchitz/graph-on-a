import express from 'express';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { server as wisp, logging as wispLogging } from '@mercuryworkshop/wisp-js/server';

// Configure self-hosted Wisp server with strict SSRF & private-network blocking.
// Note: v86's WispNetworkAdapter sends raw IPv4 literals in CONNECT frames, so
// allow_direct_ip must remain true while private/loopback/link-local ranges are blocked.
wispLogging.set_level(wispLogging.WARN);
wisp.options.allow_direct_ip = true;
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
wisp.options.allow_tcp_streams = true;
wisp.options.allow_udp_streams = true;
wisp.options.stream_limit_total = 64;
wisp.options.stream_limit_per_host = 16;
wisp.options.port_blacklist = [25, 465, 587];
wisp.options.hostname_blacklist = [
  /^metadata(\.google\.internal)?$/i,
  /\.internal$/i,
  /\.local$/i,
  /^localhost$/i,
  /^169\.254\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^0\./,
];

function isAllowedWispOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'jordanlenchitz.xyz' || host === 'www.jordanlenchitz.xyz') {
      return parsed.protocol === 'https:';
    }
    if (host.endsWith('.run.app')) {
      return parsed.protocol === 'https:';
    }
    if (host === 'localhost' || host === '127.0.0.1') {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    if (!process.env.K_SERVICE && host.endsWith('.cloudshell.dev')) {
      return parsed.protocol === 'https:';
    }
    return false;
  } catch {
    return false;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());

app.use('/vm', express.static(path.join(__dirname, 'dist', 'vm'), {
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));

app.use(express.static(path.join(__dirname, 'dist')));

function getServiceRegion() {
  const serviceName = process.env.K_SERVICE || 'local';
  if (serviceName.endsWith('-us')) return 'us-central1';
  if (serviceName.endsWith('-eu')) return 'europe-west4';
  if (serviceName.endsWith('-as')) return 'asia-east1';
  if (serviceName.endsWith('-af')) return 'africa-south1';
  if (serviceName.endsWith('-au')) return 'australia-southeast2';
  return 'local';
}

function getEdgePop(req) {
  const cfRay = req.headers['cf-ray'];
  if (typeof cfRay === 'string' && cfRay.includes('-')) {
    return cfRay.split('-').pop().toLowerCase();
  }
  return 'direct-origin';
}

const WHOAMI_CACHE_TTL_MS = 10 * 60 * 1000;
const WHOAMI_CACHE_MAX = 500;
const whoamiCache = new Map();

function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let ip = raw.trim();
  if (ip.startsWith('[') && ip.includes(']')) {
    ip = ip.slice(1, ip.indexOf(']'));
  } else if (ip.includes('.') && ip.includes(':') && net.isIP(ip) === 0) {
    ip = ip.split(':')[0];
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return net.isIP(ip) ? ip : '';
}

function isPrivateOrLocalIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '127.0.0.1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  const lower = ip.toLowerCase();
  return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:');
}

function extractClientIp(req) {
  const candidates = [];
  for (const header of ['cf-connecting-ip', 'true-client-ip', 'x-real-ip']) {
    const val = req.headers[header];
    if (typeof val === 'string') candidates.push(val);
  }
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') {
    for (const part of xff.split(',')) {
      candidates.push(part);
    }
  }
  if (req.socket?.remoteAddress) {
    candidates.push(req.socket.remoteAddress);
  }

  const normalized = candidates.map(normalizeIp).filter(Boolean);
  return normalized.find(ip => !isPrivateOrLocalIp(ip)) || normalized[0] || '';
}

async function lookupIpMeta(ip) {
  if (!ip || isPrivateOrLocalIp(ip)) return {};

  const cached = whoamiCache.get(ip);
  if (cached && Date.now() - cached.ts < WHOAMI_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) return {};
    const json = await response.json();
    if (!json || json.success === false) return {};

    const rawAsn = json.connection?.asn;
    const asn = rawAsn
      ? String(rawAsn).toUpperCase().startsWith('AS')
        ? String(rawAsn)
        : `AS${rawAsn}`
      : null;

    const data = {
      isp: json.connection?.isp || null,
      org: json.connection?.org || null,
      asn,
      city: json.city || null,
      region: json.region || null,
      country: json.country || null,
      postal: json.postal || null,
      timezone: json.timezone?.id || null,
    };

    if (whoamiCache.size >= WHOAMI_CACHE_MAX) {
      const oldestKey = whoamiCache.keys().next().value;
      if (oldestKey) whoamiCache.delete(oldestKey);
    }
    whoamiCache.set(ip, { ts: Date.now(), data });
    return data;
  } catch {
    return {};
  }
}

app.get('/infra/whoami', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = extractClientIp(req);
  const ipFamily = net.isIPv4(ip) ? 'IPv4' : net.isIPv6(ip) ? 'IPv6' : 'unknown';
  const meta = await lookupIpMeta(ip);

  res.json({
    ip: ip || null,
    ip_version: ipFamily,
    isp: meta.isp || null,
    org: meta.org || null,
    asn: meta.asn || null,
    city: meta.city || null,
    region: meta.region || null,
    country: meta.country || null,
    postal: meta.postal || null,
    timezone: meta.timezone || null,
    cf_country: typeof req.headers['cf-ipcountry'] === 'string' ? req.headers['cf-ipcountry'] : null,
    cf_ray: typeof req.headers['cf-ray'] === 'string' ? req.headers['cf-ray'] : null,
  });
});

app.get('/infra/region', (req, res) => {
  res.json({
    region: getServiceRegion(),
    pop: getEdgePop(req),
    status: 'Stable',
    target: 'n/a'
  });
});

app.get('/infra/debug', (req, res) => {
  const serviceName = process.env.K_SERVICE || 'local';

  res.json({
    service_name: serviceName,
    revision: process.env.K_REVISION || 'local-revision',
    region: getServiceRegion(),
    status: 'Stable',
    target: 'n/a',
    uptime: process.uptime(),
    memory_usage: process.memoryUsage(),
    timestamp: new Date().toISOString(),
    headers: req.headers,
    obscure_telemetry: {
      pid: process.pid,
      ppid: process.ppid,
      node_version: process.version,
      v8_pointer_compression: process.config.variables.v8_enable_pointer_compression,
      architecture: process.arch,
      platform: process.platform,
      cpu_usage_us: process.cpuUsage(),
      resource_usage: process.resourceUsage ? process.resourceUsage() : 'unsupported',
      crypto_fips: process.config.variables.node_use_openssl ? 'true' : 'false',
      sandbox_id: process.env.SANDBOX_ID || 'unknown',
      k_configuration: process.env.K_CONFIGURATION || 'unknown'
    }
  });
});

app.post('/infra/failover', (req, res) => {
  res.status(501).json({
    error: 'Edge failover is managed by chaos-edge-worker (Cloudflare Worker + KV) on jordanlenchitz.xyz.'
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const server = app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  // Only allow exact /wisp/ trailing-slash path (disables non-slash wsproxy mode).
  if (pathname !== '/wisp/') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  if (!isAllowedWispOrigin(req.headers.origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  wisp.routeRequest(req, socket, head);
});
