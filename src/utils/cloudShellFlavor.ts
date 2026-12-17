export interface RegionInfraResponse {
  region?: string;
  pop?: string;
  status?: string;
}

export interface DebugInfraResponse {
  service_name?: string;
  region?: string;
  uptime?: number;
  memory_usage?: {
    rss?: number;
    heapUsed?: number;
    heapTotal?: number;
  };
  obscure_telemetry?: {
    pid?: number;
    node_version?: string;
  };
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export const DEPLOYED_REGIONS = [
  'us-central1',
  'europe-west4',
  'asia-east1',
  'africa-south1',
  'australia-southeast2',
] as const;

export const NON_DEPLOYED_DADA_REGIONS = [
  'europe-west3',
  'southamerica-east1',
  'me-central2',
  'northamerica-northeast2',
  'asia-south2',
  'europe-north1',
  'us-west4',
] as const;

export const CLOUD_SEED_METRICS = [
  'barometric slop',
  'relative humidity',
  'cumulonimbus latency',
  'tropospheric jitter',
  'container dew point',
] as const;

export const CLOUD_SEED_AGENTS = [
  'liquid nitrogen and recursive intent',
  'silver iodide and unvalidated YAML',
  'artisanal dry ice and BGP route hints',
  'condensed cold-start logs and sheer optimism',
  'ionized Kubernetes manifests',
] as const;

export const CLOUD_SEED_ANOMALIES = [
  (r: string) => `local rain of containers detected in ${r}.`,
  (r: string) => `unscheduled hailstorm of cold-start pods reported over ${r}.`,
  (r: string) => `dense fog advisory: 14,000 orphaned ingress controllers drifting across ${r}.`,
  (r: string) => `microburst of ephemeral load balancers spotted in ${r}.`,
  (r: string) => `drizzle of 502 Bad Gateways turning to sleet in ${r}.`,
] as const;

export const QUOTA_SMASH_SKUS = [
  'serverless: 10,000 concurrent invocations per region (recursive).',
  'compute: 512 TPU v5p pods idling on hello-world.',
  'db: spanner (enterprise plus, 100 nodes per region).',
  'analytics: bigquery omni federated to a raspberry pi on mars.',
  'security: cloud armor ruleset blocking cosmic rays.',
  'storage: 40 PB of multi-region archive buckets containing one .txt file.',
] as const;

export const QUOTA_SMASH_TIERS = [
  'enterprise plus',
  'ultra-maximum',
  'unlimited (violated)',
  'billing-alert-ignored',
] as const;

export const QUOTA_SMASH_SIGNOFFS = [
  'compliance status: 100% redundant. 100% absurd.',
  'finops status: CFO has entered the chat.',
  'sustainability status: single-handedly warming a small fjord.',
  'sla status: 99.999999% guaranteed to trigger a fraud call.',
] as const;

export const TOASTER_ART_VARIANTS = [
  {
    label: 'STALE',
    levels: ['burnt (default)', 'carbonized', 'quantum_rye'],
    art: `
   .----------------.
   | [            ] |
   |  [          ]  |
   |   [        ]   |
   |    --------    |
   |   |        |   |
   |   |  STALE |   |
   |   |________|   |
    \\______________/
       ||      ||`,
  },
  {
    label: 'CRUMB',
    levels: ['crumb_overflow', 'lightly_charred', 'bagel_mode'],
    art: `
   .----------------.
   |  ~  ~  ~  ~  ~ |
   | [====]  [====] |
   |  .----------.  |
   |  |  CRUMB   |  |
   |  |  DAEMON  |  |
   |  '----------'  |
    \\______________/
       ||      ||`,
  },
  {
    label: 'SOURDOUGH',
    levels: ['artisanal_char', 'fermented_root', 'sourdough_max'],
    art: `
   .----------------.
   | ((  STEAM   )) |
   | [####]  [####] |
   |  .----------.  |
   |  |  TOAST   |  |
   |  |  ROOT 0  |  |
   |  '----------'  |
    \\______________/
       ||      ||`,
  },
] as const;

export const KERNEL_LEAK_TAGS = [
  'DEADBEEF',
  'SLOP....',
  'DAVE....',
  'GREG....',
  'YAML_ERR',
  'BGP_FLAP',
  'CRUMB...',
  '0xC0FFEE',
] as const;

export const KERNEL_LEAK_WARNINGS = [
  'status: web-worker starvation imminent.',
  'status: garbage collector filed a restraining order.',
  'status: browser tab now legally classified as a space heater.',
  'status: v8 heap politely asking you to stop.',
] as const;

export const NEURAL_SLOP_MODELS = [
  'greg',
  'dave',
  'slop-0.0001b',
  'tiny-sondheim',
  'micro-bgp',
] as const;

export const NEURAL_SLOP_OPTIMIZERS = [
  'slop-sgd',
  'adamw-ish',
  'vibes-descent',
  'gradient-shrug',
] as const;

export const NEURAL_SLOP_CONCEPTS = [
  'yesterday',
  'object permanence',
  'why bgp flaps at 3am',
  'the difference between 404 and 418',
  'sourdough starter thermodynamics',
] as const;

export const GC_ARTIFACTS = [
  '3 orphaned <div> tags',
  '1 unclosed websocket to 1998',
  '0.004kb of pure hubris',
  '2 stale DNS records for geocities',
  '7 stray semicolons',
  '1 forgotten console.log("here")',
  '42 bytes of recursive lint',
  '1 dangling pointer to the void',
  '0.009kb of uncached vibes',
  '2 ghosted event listeners',
] as const;

export const VOID_PING_HOSTS = [
  'dim-4.void.local',
  'null-island.void.local',
  'layer-8.void.local',
  'entropy-0.void.local',
] as const;

export const VOID_PING_NOTES = [
  'echo from the heat death of the universe',
  'routed through a closed-loop wormhole',
  'ttl expired in 1997',
  'answered by a guy named dave',
  'reflected off an unallocated ipv6 /32',
  'bounced through osi layer 8',
] as const;

export const ENTROPY_SYNC_OUTCOMES = [
  'local jitter is now quantum-entangled with the big bang.',
  'clock drift phase-locked to Voyager 1 telemetry.',
  'entropy pool synchronized with a microwave in Iowa.',
  'browser timer aligned with background pulsar PSR B1919+21.',
] as const;
