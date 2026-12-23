import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { CowardlyButton } from './components/CowardlyButton';
import { RecursiveSite } from './components/RecursiveSite';
import { BouncingSlop } from './components/BouncingSlop';
import { DraggablePanel } from './components/DraggablePanel';
import { RealGrafanaPanel } from './components/RealGrafanaPanel';
import { StupidGrafanaPanel } from './components/StupidGrafanaPanel';
import { ChaosPanel } from './components/ChaosPanel';
import type { RegionData } from './components/ChaosPanel';
import { GiantRedButton } from './components/GiantRedButton';
import { SystemCorePanel } from './components/SystemCorePanel';
import { SLOP_THEMES } from './components/LifeSlop/themes';
import { ZeroTrustAuth } from './components/ZeroTrustAuth';
import { QuineCodeBlock } from './components/QuineCodeBlock';
import type { WormholeScene } from './components/BgpWormholePanel';
import NerdHomeRaw from './NerdHome.tsx?raw';
import './NerdHome.css';

const CloudShell = lazy(() => import('./components/CloudShell').then(m => ({ default: m.CloudShell })));
const LifeSlop = lazy(() => import('./components/LifeSlop/LifeSlop').then(m => ({ default: m.LifeSlop })));
const HorseEngine = lazy(() => import('./components/HorseEngine').then(m => ({ default: m.HorseEngine })));
const BgpWormholePanel = lazy(() => import('./components/BgpWormholePanel').then(m => ({ default: m.BgpWormholePanel })));
const CrtOverlay = lazy(() => import('./components/CrtOverlay').then(m => ({ default: m.CrtOverlay })));

const ALLITERATIVE_NAMES = [
  'anxious-aardvark', 'agile-albatross', 'angry-alligator', 'awesome-armadillo', 'active-antelope',
  'brave-badger', 'bouncy-baboon', 'bold-bison', 'blue-butterfly', 'bitter-bear', 'bright-beetle',
  'crazy-cat', 'cool-camel', 'calm-capybara', 'clever-coyote', 'cuddly-cougar', 'cosmic-crab',
  'dizzy-dog', 'dancing-dolphin', 'dark-dingo', 'dashing-deer', 'daring-duck', 'dreamy-dragon',
  'eager-eagle', 'elegant-elephant', 'electric-eel', 'energetic-emu', 'epic-echidna',
  'fast-fox', 'funny-ferret', 'fierce-falcon', 'fuzzy-flamingo', 'fancy-frog', 'fearless-fawn',
  'giant-gorilla', 'goofy-goose', 'grumpy-grizzly', 'green-gecko', 'gentle-gazelle',
  'happy-honeybee', 'hungry-hippo', 'hairy-hamster', 'hyper-hyena', 'heroic-heron',
  'icy-iguana', 'idle-impala', 'iron-inchworm', 'ill-ibex',
  'jolly-jellyfish', 'jumping-jaguar', 'jazzy-jackal', 'joyful-jay',
  'kind-koala', 'keen-kangaroo', 'kooky-kiwi', 'karmic-krill',
  'lazy-lion', 'lucky-llama', 'loud-leopard', 'little-lemur', 'lucid-lynx',
  'mad-monkey', 'magic-moose', 'mighty-mouse', 'mystic-macaque', 'mellow-moth',
  'neat-newt', 'noisy-narwhal', 'noble-nightingale', 'nervous-numbat',
  'odd-ostrich', 'old-owl', 'orange-octopus', 'ornery-orca', 'open-oyster',
  'proud-peacock', 'pink-pig', 'plump-penguin', 'puny-pug', 'peaceful-panda',
  'quick-quail', 'quiet-quokka', 'quirky-quetzal',
  'rapid-rabbit', 'red-raccoon', 'rusty-rhino', 'radiant-raven', 'rebel-rat',
  'sad-seal', 'silly-snake', 'slow-sloth', 'sneaky-spider', 'shy-shark', 'super-squid',
  'tall-tiger', 'tiny-turtle', 'tired-toad', 'tough-turkey', 'tricky-toucan',
  'upbeat-urchin', 'unruly-uakari',
  'velvet-viper', 'vocal-vole', 'valiant-vulture', 'vibrant-vicuna',
  'wild-wolf', 'wacky-walrus', 'white-whale', 'wise-wombat', 'wily-weasel',
  'yellow-yak', 'young-yellowjacket', 'yawning-yorkie',
  'zany-zebra', 'zealous-zebu', 'zesty-zorse'
];

function getInitialUrlParams() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = window.location.hash.includes('?')
    ? new URLSearchParams(window.location.hash.split('?')[1])
    : new URLSearchParams();

  const theme = searchParams.get('theme') || hashParams.get('theme');
  const cmd = searchParams.get('cmd') || hashParams.get('cmd');
  const staticParam = searchParams.get('static') || hashParams.get('static');

  return {
    theme,
    cmd,
    isStatic: staticParam === 'true' || staticParam === '1',
  };
}

export const NerdHome: React.FC = () => {
  const [initialUrlParams] = useState(getInitialUrlParams);
  const [maxDepth, setMaxDepth] = useState(0);
  const [showRecursive, setShowRecursive] = useState(false);
  const [showBouncingSlop, setShowBouncingSlop] = useState(false);
  const [showTerminal, setShowTerminal] = useState(() => Boolean(initialUrlParams.cmd));
  const [showLifeSlop, setShowLifeSlop] = useState(() => Boolean(initialUrlParams.theme));
  const [showOsi, setShowOsi] = useState(false);
  const [showOpenStack, setShowOpenStack] = useState(false);
  const [showHorse, setShowHorse] = useState(false);
  const [showSondheim, setShowSondheim] = useState(false);
  const [showWormhole, setShowWormhole] = useState(false);
  const [wormholeScene, setWormholeScene] = useState<WormholeScene>('bgp');
  const [showCrt, setShowCrt] = useState(false);
  const [crtDegaussNonce, setCrtDegaussNonce] = useState(0);
  const [lifeTheme, setLifeTheme] = useState(() => initialUrlParams.theme || 'gt.m');
  const [slopSpeed, setSlopSpeed] = useState(15);
  const [isPanicked, setIsPanicked] = useState(false);
  const [cowardlyIds, setCowardlyIds] = useState<number[]>([]);
  const nextCowardlyIdRef = useRef(1);
  const [initialCmd] = useState<string | undefined>(() => initialUrlParams.cmd || undefined);
  const [isStaticMode, setIsStaticMode] = useState(() => initialUrlParams.isStatic);

  const [vmStatus, setVmStatus] = useState<'offline' | 'online'>('offline');
  const [vmIp, setVmIp] = useState('0.0.0.0');
  const [vmGateway, setVmGateway] = useState<string | null>(null);
  const [vmStage, setVmStage] = useState('offline');
  const [vmCores, setVmCores] = useState<string | null>(null);
  const [vmRam, setVmRam] = useState<string | null>(null);
  const [systemName, setSystemName] = useState('system_core');
  const [regionInfo, setRegionInfo] = useState<RegionData>({
    region: 'us-central1-gen2',
    pop: 'lhr-c2',
    status: 'Stable',
  });
  const [lastPollTime, setLastPollTime] = useState(() =>
    new Date().toLocaleTimeString().toLowerCase()
  );

  const inferenceWsRef = useRef<WebSocket | null>(null);

  const [showZeroTrust, setShowZeroTrust] = useState(false);
  const [isZeroTrustVerified, setIsZeroTrustVerified] = useState(false);

  const resetVmState = useCallback(() => {
    setVmStatus('offline');
    setVmStage('offline');
    setVmIp('0.0.0.0');
    setVmGateway(null);
    setVmCores(null);
    setVmRam(null);
    setSystemName('system_core');
  }, []);

  const handleTerminalClose = useCallback(() => {
    setShowTerminal(false);
    resetVmState();
  }, [resetVmState]);

  const handleSpawnCowardly = useCallback(() => {
    const nextId = nextCowardlyIdRef.current++;
    setCowardlyIds(prev => (prev.length >= 8 ? prev : [...prev, nextId]));
  }, []);

  const handleContainCowardly = useCallback(() => {
    setCowardlyIds([]);
  }, []);

  const handleOsiPanic = useCallback(() => {
    setIsPanicked(true);
    setCowardlyIds(prev => {
      if (prev.length > 0) return prev;
      return [nextCowardlyIdRef.current++];
    });
  }, []);

  const handleRestoreAfterPanic = useCallback(() => {
    setIsPanicked(false);
    setCowardlyIds([]);
    setShowBouncingSlop(false);
  }, []);

  const handleDepthReach = useCallback((d: number) => {
    setMaxDepth(prev => Math.max(prev, d));
  }, []);

  const handleClearRecursive = useCallback(() => {
    setShowRecursive(false);
    setMaxDepth(0);
  }, []);

  const handleShowWormhole = useCallback((scene?: WormholeScene) => {
    if (scene) setWormholeScene(scene);
    setShowWormhole(true);
  }, []);

  const handleHideWormhole = useCallback(() => {
    setShowWormhole(false);
  }, []);

  const handleShowCrt = useCallback(() => {
    setShowCrt(true);
  }, []);

  const handleHideCrt = useCallback(() => {
    setShowCrt(false);
  }, []);

  const handleDegaussCrt = useCallback(() => {
    setShowCrt(true);
    setCrtDegaussNonce(n => n + 1);
  }, []);

  const toggleTerminal = useCallback(() => {
    setShowTerminal(prev => {
      if (prev) {
        resetVmState();
        return false;
      }
      return true;
    });
  }, [resetVmState]);

  useEffect(() => {
    const handleVmMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (!payload || payload.type !== 'wasm-vm-telemetry') return;

      if (payload.stage === 'offline') {
        resetVmState();
        return;
      }

      setVmStatus('online');
      if (typeof payload.stage === 'string') {
        setVmStage(payload.stage);
      }
      if (typeof payload.ip === 'string' && payload.ip.length > 0) {
        setVmIp(payload.ip);
      }
      if (payload.gateway !== undefined) {
        setVmGateway(payload.gateway);
      }
      if (typeof payload.cores === 'number' || typeof payload.cores === 'string') {
        setVmCores(String(payload.cores));
      }
      if (typeof payload.ram === 'string' && payload.ram.length > 0) {
        setVmRam(payload.ram);
      }
    };

    window.addEventListener('message', handleVmMessage);
    return () => window.removeEventListener('message', handleVmMessage);
  }, [resetVmState]);

  useEffect(() => {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocal) return;

    const socket = new WebSocket("ws://localhost:8000/ws");
    socket.onopen = () => console.log('Spatial Expansion: Connected to Inference');
    socket.onerror = () => console.log('Spatial Expansion: Inference offline');
    inferenceWsRef.current = socket;
    return () => {
      socket.close();
      inferenceWsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const socket = inferenceWsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'depth', value: maxDepth }));
    }
  }, [maxDepth]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const setVH = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    };
    
    const debouncedSetVH = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(setVH, 100);
    };

    setVH();
    window.addEventListener('resize', debouncedSetVH);
    return () => {
      window.removeEventListener('resize', debouncedSetVH);
      clearTimeout(timeoutId);
    };
  }, []);

  const handleVmStart = (requestedHostname?: string) => {
    const sanitized = (requestedHostname || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-+|-+$/g, '')
      .slice(0, 63);
    const nextName = sanitized || ALLITERATIVE_NAMES[Math.floor(Math.random() * ALLITERATIVE_NAMES.length)];
    setVmStatus('online');
    setVmStage('provisioning');
    setVmIp('dhcp...');
    setVmGateway(null);
    setVmCores(null);
    setVmRam(null);
    setSystemName(nextName);
    return nextName;
  };

  const handleRegionUpdate = useCallback((data: RegionData) => {
    setRegionInfo(data);
    setLastPollTime(new Date().toLocaleTimeString().toLowerCase());
  }, []);

  const triggerLifeSlop = () => {
    const themeKeys = Object.keys(SLOP_THEMES);
    setLifeTheme(themeKeys[Math.floor(Math.random() * themeKeys.length)]);
    setShowLifeSlop(true);
  };

  useEffect(() => {
    let keyBuffer = '';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '`' || e.key === '~') {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
          return;
        }
        e.preventDefault();
        toggleTerminal();
      }

      if (e.key.length === 1) {
        keyBuffer += e.key.toLowerCase();
        if (keyBuffer.length > 10) {
          keyBuffer = keyBuffer.slice(-10);
        }
        if (keyBuffer.includes('static')) {
          setIsStaticMode(true);
          keyBuffer = '';
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleTerminal]);

  if (isStaticMode) {
    return (
      <div style={{
        backgroundColor: '#000',
        color: '#0f0',
        fontFamily: 'monospace',
        padding: '40px',
        height: '100vh',
        width: '100vw',
        overflow: 'auto',
        boxSizing: 'border-box',
        position: 'fixed',
        top: 0,
        left: 0,
        zIndex: 999999
      }}>
        <h1 style={{ marginBottom: '20px' }}>jordan lenchitz static mode</h1>
        <p>status operational animations disabled slop level zero percent recursion depth zero</p>
        <br />
        <h2 style={{ marginBottom: '10px' }}>links</h2>
        <ul style={{ listStyleType: 'none', padding: 0 }}>
          <li style={{ marginBottom: '10px' }}><a href="https://www.linkedin.com/in/jordan-lenchitz/" style={{ color: '#0f0', textDecoration: 'none' }}>linkedin</a></li>
          <li style={{ marginBottom: '10px' }}><a href="https://scholar.google.com/citations?user=pDsbnHcAAAAJ&hl=en" style={{ color: '#0f0', textDecoration: 'none' }}>google scholar</a></li>
          <li style={{ marginBottom: '10px' }}><a href="https://www.youtube.com/@jordan-lenchitz/videos" style={{ color: '#0f0', textDecoration: 'none' }}>youtube</a></li>
        </ul>
        <br />
        <h2 style={{ marginBottom: '10px' }}>what is this place</h2>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>
          welcome to the absolute void of static text where there is absolutely no punctuation allowed whatsoever and everything is completely lowercase this is a safe space from the bouncing slop and the cowardly buttons that run away from your cursor you see the cloud is not a real thing because it is just someone elses computer but here in the static realm we embrace the raw unfiltered essence of the web just text and links nothing more nothing less jordan lenchitz is a site reliability engineer who loves to build completely unnecessary and overengineered cloud infrastructure for simple web pages just because it is fun and funny
        </p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>
          the real grafana dashboards are actually monitoring the completely fake and absurd metrics of this very website the recursion engine goes fifteen layers deep but here you are safe from the recursion here there is only peace and lowercase letters if you want to hire jordan you should probably know that he always builds things with global redundancy like why does this static page need to be hosted in five different geos across the world it doesnt but it is anyway because high availability is a mindset not a requirement
        </p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>
          we have avian carriers delivering network packets and quantum jumper cables connecting the data link layer it all makes perfect sense if you do not think about it too hard anyway please enjoy this completely flat text interface look around read the words internalize the lowercaseness and feel free to return to the chaos whenever you are ready
        </p>
        <br />
        <h2 style={{ marginBottom: '10px' }}>faq</h2>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '5px', fontWeight: 'bold' }}>what does mumps stand for</p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>it depends<br/>mumps 1966 stands for massachusetts general hospital utility multiprogramming system<br/>mumps 1996 stands for multifrontal massively parallel solver</p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '5px', fontWeight: 'bold' }}>what happened on december 30 1840</p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>in mumps the current date and time is contained in a special system variable horolog whose format is a pair of integers separated by a comma where the first number is the number of days since december 31st 1840 and the second is the number of seconds since midnight why you may ask well according to steve clay the following answer appeared in the just ask column of the september 1993 issue of mumps computing in the form of a letter from james poitras starting in early 1969 our group created the chemistry lab application at massachusetts general hospital mgh which was the first package in the mgh mumps with global data storage and many of the features of the language today when we started programming there were no utility programs of any type we had to write them all time date verify database global tally print routine i ended up writing initial versions of most of these when i decided on specifications for the date routine i remembered reading of the oldest one of the oldest us citizen a civil war veteran who was 121 years old at the time since i wanted to be able to represent dates in a julian type form so that age could be easily calculated and to be able to represent any birth date in the numeric range selected i decided that a starting date in the early 1840s would be safe since my algorithm worked most logically when every fourth year was a leap year the first year was taken as 1841 the zero point was then december 30 1840 that is the origin of december 31 1840 or january 1 1841 i was not party to the mdc negotiations but i did explain the logic of my choice to members of the committee</p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '5px', fontWeight: 'bold' }}>what do mumps programmers love about mumps</p>
        <ul style={{ listStyleType: 'none', padding: 0, maxWidth: '800px', marginBottom: '15px' }}>
          <li style={{ marginBottom: '10px' }}>high productivity low hardware requirements good scalability thomas salander at m computing june 1994 page 74</li>
          <li style={{ marginBottom: '10px' }}>i still program with other languages pascal c apl lisp and so on but almost always find myself saying but it is so much easier in mumps it is just plain quicker to implement most applications in mumps mumps is a powerful computing language designed to solve real world problems john lewkowicz at the complete mumps page xii</li>
          <li style={{ marginBottom: '10px' }}>when i was first at the va greg here gave me a 1 page batch of m code and asked if i could do it any faster in c two weeks a lot of aspirin and two compilers later i had barely working code it would only run once mark komarinski</li>
          <li style={{ marginBottom: '10px' }}>mumps is powerful and succinct it is excellent for general hacking if i suddenly get a hankering for the first thousand digits of pi or for all the order 4 magic squares or for a table of word frequencies in a document i do not know of any language i can accomplish this in faster keith f lynch</li>
          <li style={{ marginBottom: '10px' }}>i really like the way that the global tree is just there without any file opening record declarations and the like kevin ogorman</li>
          <li style={{ marginBottom: '10px' }}>indirection execute strings string subscripts enormously valuable no other language has all of them ricardo garcia</li>
          <li style={{ marginBottom: '10px' }}>i have not touched mumps since the late 70s i have been missing globals ever since while i was using mumps i implemented a simple programming tool couple of pages of mumps code i have missed that tool ever since as well as how easy it was to implement steve j morris</li>
        </ul>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '5px', fontWeight: 'bold' }}>what else is mumps</p>
        <p style={{ lineHeight: '1.5', maxWidth: '800px', marginBottom: '15px' }}>
          if you step outside of the massachusetts general hospital basement mumps takes on a few other forms here are the other notable mumpss out there<br/><br/>
          1 the heavy duty math acronym multifrontal massively parallel sparse direct solver mumps in the world of supercomputing and linear algebra mumps is a massive software package written in c and fortran 90 it is used to solve huge complex systems of linear equations across distributed memory parallel computers if you are doing finite element analysis or high end simulations you might actually be using this mumps<br/><br/>
          2 the medical abbreviation sort of mmr measles mumps and rubella while mumps the disease isnt an acronym the word originally comes from a 16th century term for grimace or whining due to the painful facial swelling it causes it is immortalized in the mmr vaccine acronym<br/><br/>
          3 the 70s punk pop band mumps the band not an acronym but definitely worth a hehe mumps was a surprisingly catchy 1970s pop punk new wave band led by lance loud famous for being on the groundbreaking 1973 pbs documentary an american family they shared stages at cbgb with blondie television and the ramones but never quite broke into the mainstream<br/><br/>
          so depending on who you ask mumps is either a nosql database pioneer a distributed matrix solver a viral infection or a vintage punk band
        </p>
        <br />
        <h2 style={{ marginBottom: '10px' }}>action</h2>
        <button 
          onClick={() => setIsStaticMode(false)}
          style={{
            backgroundColor: 'transparent',
            color: '#0f0',
            border: '1px solid #0f0',
            padding: '5px 10px',
            fontFamily: 'monospace',
            cursor: 'pointer'
          }}
        >
          return to absurdity
        </button>
      </div>
    );
  }

  return (
    <div className={`nerd-home ${isPanicked ? 'nerd-home-panic' : ''}`}>
      {showRecursive && (
        <div className="recursive-container">
          <RecursiveSite
            maxDepth={window.innerWidth < 768 ? 6 : 15}
            onDepthReach={handleDepthReach}
          />
        </div>
      )}

      <BouncingSlop speed={slopSpeed} isPanic={isPanicked} inViewport={showBouncingSlop} />

      {cowardlyIds.map(id => (
        <CowardlyButton key={id} inViewport />
      ))}

      {showTerminal && (
        <Suspense fallback={<div className="loading-overlay">loading terminal...</div>}>
          <CloudShell 
            onClose={handleTerminalClose} 
            onSlopChange={(s) => setSlopSpeed(s)}
            onVmStart={handleVmStart}
            onShowOsi={() => setShowOsi(true)}
            onShowOpenStack={() => setShowOpenStack(true)}
            onShowHorse={() => setShowHorse(true)}
            onShowSondheim={() => setShowSondheim(true)}
            onOsiPanic={handleOsiPanic}
            onRestoreAfterPanic={handleRestoreAfterPanic}
            onSpawnCowardly={handleSpawnCowardly}
            onContainCowardly={handleContainCowardly}
            onShowRecursive={() => setShowRecursive(true)}
            onClearRecursive={handleClearRecursive}
            onShowBouncingSlop={() => setShowBouncingSlop(true)}
            onHideBouncingSlop={() => setShowBouncingSlop(false)}
            onShowWormhole={handleShowWormhole}
            onHideWormhole={handleHideWormhole}
            onShowCrt={handleShowCrt}
            onHideCrt={handleHideCrt}
            onDegaussCrt={handleDegaussCrt}
            initialCommand={initialCmd}
          />
        </Suspense>
      )}

      {showLifeSlop && (
        <Suspense fallback={<div className="loading-overlay">initializing cellular automata...</div>}>
          <LifeSlop 
            theme={lifeTheme} 
            onClose={() => setShowLifeSlop(false)} 
          />
        </Suspense>
      )}

      {showHorse && (
        <Suspense fallback={<div className="loading-overlay">loading horse engine...</div>}>
          <HorseEngine onClose={() => setShowHorse(false)} />
        </Suspense>
      )}

      {showWormhole && (
        <Suspense fallback={<div className="loading-overlay">compiling webgl2 shaders...</div>}>
          <BgpWormholePanel
            scene={wormholeScene}
            onSceneChange={setWormholeScene}
            activeRegion={regionInfo.region}
            isPanicked={isPanicked}
            maxDepth={maxDepth}
            onClose={handleHideWormhole}
          />
        </Suspense>
      )}

      {showCrt && (
        <Suspense fallback={null}>
          <CrtOverlay isPanicked={isPanicked} degaussNonce={crtDegaussNonce} />
        </Suspense>
      )}

      <div className="floating-actions">
        <button className="action-btn" style={{ backgroundColor: '#0056b3', color: 'white', borderColor: '#004494' }} onClick={() => setShowZeroTrust(true)}>
          [🔒 SSO Login]
        </button>

        <button className="action-btn slop-btn" onClick={triggerLifeSlop}>
          spawn_slop
        </button>

        <button className="action-btn sondheim-btn" onClick={() => setShowSondheim(prev => !prev)}>
          {showSondheim ? 'hide_sondheim' : 'sondheim_hub'}
        </button>

        <div className="floating-actions-bottom-row">
          <button className="tilde-key" onClick={toggleTerminal}>
            <div className="tilde-top">~</div>
            <div className="tilde-bottom">`</div>
          </button>
          <GiantRedButton />
        </div>
      </div>

      <ChaosPanel onRegionUpdate={handleRegionUpdate} />

      {showOsi && (
        <DraggablePanel className="osi-panel" onClose={() => setShowOsi(false)}>
          <div className="panel-header">
            <span className="dot purple-dot"></span>
            <span>osi_absurdity_v7</span>
            <span className="header-right">dream_job_ready</span>
          </div>
          <div className="panel-content">
            <div className="layer-row layer-7">
              <span className="layer-name">l7: application</span>
              <span className="layer-desc">silly wholesome stupid (sws)</span>
            </div>
            <div className="layer-row layer-6">
              <span className="layer-name">l6: presentation</span>
              <span className="layer-desc">recursive json-ld slop</span>
            </div>
            <div className="layer-row layer-5">
              <span className="layer-name">l5: session</span>
              <span className="layer-desc">ghost handshakes</span>
            </div>
            <div className="layer-row layer-4">
              <span className="layer-name">l4: transport</span>
              <span className="layer-desc">udp (unreliable dreams)</span>
            </div>
            <div className="layer-row layer-3">
              <span className="layer-name">l3: network</span>
              <span className="layer-desc">rfc 1149 (avian carriers)</span>
            </div>
            <div className="layer-row layer-2">
              <span className="layer-name">l2: data link</span>
              <span className="layer-desc">quantum jumper cables</span>
            </div>
            <div className="layer-row layer-1">
              <span className="layer-name">l1: physical</span>
              <span className="layer-desc">hyper-spectral reality</span>
            </div>
            
            <div className="stats-block">
              <div className="stat-row text-green">l7_proto: h2</div>
              <div className="stat-row text-green">waf_status: absurdity_filter_active</div>
              <div className="stat-row text-cyan">serverless_servers: 0 detected (true null)</div>
              <div className="stat-row text-purple mt-2">stateless_state (forgetting...):</div>
              <div className="stat-row text-purple">quine -&gt; sws -&gt; rfc1149 -&gt; null -&gt; sws</div>
              
              <div className="metrics-box mt-2 text-green">
                <div>sre_dream_job_metrics:</div>
                <div className="flex-between"><span>slo (slop_availability):</span><span>99.999%</span></div>
                <div className="flex-between"><span>error_budget:</span><span>$0.00 (exhausted)</span></div>
                <div className="flex-between"><span>toil_reduction:</span><span>infinite_loop</span></div>
              </div>

              <QuineCodeBlock
                summary={<>how_does_this_osi_<br/>routing_protocol_work.ts</>}
                snippet={`export interface OSIResponse {
  layer: number;
  protocolName: string;
  payload: string | null;
}

export function handleOSIStack(layer: number, data: string): OSIResponse {
  switch(layer) {
    case 7:
      return { layer: 7, protocolName: 'SWS (Silly Wholesome Stupid)', payload: data };
    case 3:
      return { layer: 3, protocolName: 'RFC 1149 (Avian Carriers)', payload: 'Carrier Pigeon Dispatched' };
    case 2:
      return { layer: 2, protocolName: 'Quantum Jumper Cables', payload: 'Entangled State Stable' };
    default:
      return { layer, protocolName: 'UDP (Unreliable Dreams)', payload: null };
  }
}`}
                rawSource={NerdHomeRaw}
                rawFilename="src/NerdHome.tsx"
                color="#8a2be2"
              />

              <div className="text-muted text-right text-small mt-2">net_reliability_engineering_orchestrator // 2026</div>
            </div>
          </div>
        </DraggablePanel>
      )}

      <SystemCorePanel
        vmStatus={vmStatus}
        systemName={systemName}
        maxDepth={maxDepth}
        vmIp={vmIp}
        vmGateway={vmGateway}
        vmStage={vmStage}
        vmCores={vmCores}
        vmRam={vmRam}
        region={regionInfo.region}
      />

      <RealGrafanaPanel />

      {showSondheim && (
        <StupidGrafanaPanel onClose={() => setShowSondheim(false)} />
      )}

      {showOpenStack && (
        <DraggablePanel className="telemetry-panel" onClose={() => setShowOpenStack(false)}>
          <div className="panel-header bg-darker">
            <span className="text-orange">g</span>
            <span>openstack cluster / node-01 / telemetry</span>
            <span className="header-right text-muted">last 5 minutes ⚙</span>
          </div>
          <div className="panel-content">
            <div className="grid-4-col text-center border-bottom pb-2">
              <div className="telemetry-box border-right">
                <div className="text-small text-muted">dom interactive</div>
                <div className="text-large text-blue">102 <span className="text-small">ms</span></div>
                <div className="text-small text-muted">stable</div>
              </div>
              <div className="telemetry-box border-right">
                <div className="text-small text-muted">first paint</div>
                <div className="text-large text-green">0 <span className="text-small">ms</span></div>
                <div className="text-small text-muted">stable</div>
              </div>
              <div className="telemetry-box border-right">
                <div className="text-small text-muted">egress (est)</div>
                <div className="text-large text-yellow">89 <span className="text-small">kb</span></div>
                <div className="text-small text-muted">stable</div>
              </div>
              <div className="telemetry-box">
                <div className="text-small text-muted">js heap</div>
                <div className="text-large text-orange">n/a <span className="text-small">mb</span></div>
                <div className="text-small text-muted">stable</div>
              </div>
            </div>
            
            <div className="mt-2 text-small text-muted">network_io / protocol: h2</div>
            <div className="chart-area mt-2">
              <div className="bar" style={{height: '40%'}}></div>
              <div className="bar" style={{height: '30%'}}></div>
              <div className="bar" style={{height: '60%'}}></div>
              <div className="bar" style={{height: '20%'}}></div>
              <div className="bar" style={{height: '50%'}}></div>
              <div className="bar" style={{height: '30%'}}></div>
              <div className="bar" style={{height: '80%'}}></div>
              <div className="bar" style={{height: '40%'}}></div>
              <div className="bar" style={{height: '90%'}}></div>
              <div className="bar" style={{height: '60%'}}></div>
            </div>

            <div className="flex-between mt-2 pt-2 border-top">
              <div className="text-small">
                <div>cilium_identity_map</div>
                <div className="text-green">[pod] frontend-7d45 -&gt; [service] ydb-native-rpc</div>
                <div className="text-green">[policy] allow-egress-to-gcs (cidr: 10.0.0.0/8)</div>
                <div className="text-green">[security] zscaler-tunnel: established</div>
                <div className="text-green">[trace] 4nwl1f...</div>
              </div>
              <div className="health-circle">
                <div className="text-small text-muted text-center">health</div>
                <div className="circle text-green">100%</div>
              </div>
            </div>
          </div>
        </DraggablePanel>
      )}

      <div className="bottom-bar">
        <div className="text-red">real_gcp_infrastructure_visualizer (sql_theme)</div>
        <div className="text-muted text-right">last_poll: {lastPollTime}</div>
      </div>
      <div className="bottom-status">
        <div>system: {regionInfo.status?.toLowerCase() || 'operational'}<br/>latency: 14ms</div>
        <div className="text-right">pop: {regionInfo.pop !== '...' ? regionInfo.pop : 'lhr-c2'}<br/>proto: h3<br/>cache: hit</div>
      </div>

      {showZeroTrust && (
        <ZeroTrustAuth 
          onSuccess={() => {
            setIsZeroTrustVerified(true);
            setShowZeroTrust(false);
          }}
          onClose={() => setShowZeroTrust(false)}
        />
      )}
      
      {isZeroTrustVerified && (
        <div className="zt-verified-badge" style={{
          position: 'fixed',
          bottom: '100px',
          right: '20px',
          backgroundColor: '#000',
          color: '#0f0',
          border: '1px solid #0f0',
          padding: '10px',
          borderRadius: '4px',
          zIndex: 9999,
          fontFamily: 'monospace',
          boxShadow: '0 0 10px rgba(0, 255, 0, 0.5)',
          animation: 'pulse 2s infinite'
        }}>
          ✅ ZERO-TRUST: VERIFIED
        </div>
      )}
    </div>
  );
};
