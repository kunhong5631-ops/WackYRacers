import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RACER_BY_ID, portrait, type RacerId } from '../../shared/racers';
import { ITEMS, type ItemId } from '../../shared/items';
import type { Frame } from '../../shared/types';

type Style = 'burst' | 'spin' | 'zoom' | 'wave' | 'rise' | 'rain' | 'slam' | 'portal' | 'glitch' | 'magnet';

/** Each power's look: particle emoji, two colours and a motion style. */
const FX: Record<RacerId, { emoji: string; c1: string; c2: string; style: Style }> = {
  shelby: { emoji: '🐚', c1: '#f6c445', c2: '#c98a1a', style: 'spin' },
  fizz: { emoji: '🫧', c1: '#7cc576', c2: '#d8ffe0', style: 'rise' },
  floss: { emoji: '🦷', c1: '#f48a9b', c2: '#ffffff', style: 'burst' },
  turbo: { emoji: '🔥', c1: '#ff7a00', c2: '#ffd23f', style: 'zoom' },
  merlin: { emoji: '✨', c1: '#6f5bd8', c2: '#6fa8dc', style: 'portal' },
  clawd: { emoji: '🟤', c1: '#8b5a2b', c2: '#f39c4a', style: 'slam' },
  pico: { emoji: '🌶️', c1: '#ef5b4c', c2: '#ffb347', style: 'burst' },
  coo: { emoji: '🪙', c1: '#6fa8dc', c2: '#ffd700', style: 'rain' },
  strike: { emoji: '🎳', c1: '#f48a9b', c2: '#ffffff', style: 'slam' },
  pop: { emoji: '🎈', c1: '#a78bdb', c2: '#ffb3e6', style: 'rise' },
  espresso: { emoji: '☕', c1: '#6f4e37', c2: '#f6c445', style: 'spin' },
  ink: { emoji: '🔮', c1: '#a78bdb', c2: '#3b2a5c', style: 'wave' },
  barnaby: { emoji: '💤', c1: '#7cc576', c2: '#b8e0a8', style: 'rise' },
  digby: { emoji: '🧲', c1: '#f39c4a', c2: '#9aa3b5', style: 'magnet' },
  clover: { emoji: '🍀', c1: '#4caf50', c2: '#a8e6a1', style: 'rain' },
  stretch: { emoji: '🦒', c1: '#f6c445', c2: '#e0a030', style: 'zoom' },
  quax: { emoji: '🌊', c1: '#3d8fd8', c2: '#9fe0ff', style: 'wave' },
  pins: { emoji: '🎯', c1: '#f48a9b', c2: '#5a4a6a', style: 'slam' },
  beats: { emoji: '🎵', c1: '#a78bdb', c2: '#ff4fd8', style: 'glitch' },
  cam: { emoji: '🦎', c1: '#5cc8c0', c2: '#9b6fd6', style: 'portal' },
  cheeks: { emoji: '🌰', c1: '#4fc0b6', c2: '#f6c445', style: 'burst' },
  bling: { emoji: '💎', c1: '#f6c445', c2: '#fff3a0', style: 'rain' },
  patch: { emoji: '➕', c1: '#e8453c', c2: '#ffffff', style: 'wave' },
  baron: { emoji: '💥', c1: '#f39c4a', c2: '#e8453c', style: 'slam' },
  swindle: { emoji: '💰', c1: '#7cc576', c2: '#2f6b3a', style: 'magnet' },
  bookie: { emoji: '🎲', c1: '#f6a93b', c2: '#2a2233', style: 'rain' },
  gavel: { emoji: '⚖️', c1: '#5aa0e0', c2: '#2a2233', style: 'slam' },
  billy: { emoji: '🪝', c1: '#f06fa8', c2: '#ffffff', style: 'zoom' },
  hoover: { emoji: '🌀', c1: '#f39c4a', c2: '#7a5230', style: 'magnet' },
  domino: { emoji: '❄️', c1: '#4fc0b6', c2: '#e0f7ff', style: 'zoom' },
};

/** The same for Mystery Box items (the emoji comes from ITEMS). */
const ITEM_FX: Record<ItemId, { c1: string; c2: string; style: Style }> = {
  skates: { c1: '#f48a9b', c2: '#ffd23f', style: 'zoom' },
  peel: { c1: '#f6c445', c2: '#fff3a0', style: 'spin' },
  firework: { c1: '#e8453c', c2: '#ffd23f', style: 'burst' },
  storm: { c1: '#4a5a8a', c2: '#ffd23f', style: 'rain' },
  shield: { c1: '#5aa0e0', c2: '#d8f0ff', style: 'rise' },
  wand: { c1: '#9b7ad8', c2: '#ffb3e6', style: 'portal' },
  ghost: { c1: '#a78bdb', c2: '#ffffff', style: 'wave' },
  jetpack: { c1: '#f08a24', c2: '#9fe0ff', style: 'zoom' },
};

const N = 14;

function Particles({ emoji, style }: { emoji: string; style: Style }) {
  return (
    <>
      {Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2;
        const far = 34 + (i % 3) * 8;
        const base = 'absolute left-1/2 top-1/2 text-[clamp(16px,3vw,40px)] leading-none';
        let anim: Parameters<typeof motion.span>[0]['animate'];
        let init: Parameters<typeof motion.span>[0]['initial'];
        const t = { duration: 1.3, delay: (i % 5) * 0.05, ease: 'easeOut' as const };
        switch (style) {
          case 'burst': case 'slam':
            init = { x: '-50%', y: '-50%', scale: 0.3, opacity: 1 };
            anim = { x: `calc(-50% + ${Math.cos(a) * far}vw)`, y: `calc(-50% + ${Math.sin(a) * far * 0.6}vw)`, scale: 1.3, opacity: 0, rotate: 200 * (i % 2 ? 1 : -1) };
            break;
          case 'magnet':
            init = { x: `calc(-50% + ${Math.cos(a) * far}vw)`, y: `calc(-50% + ${Math.sin(a) * far * 0.6}vw)`, scale: 1.2, opacity: 0 };
            anim = { x: '-50%', y: '-50%', scale: 0.2, opacity: [0, 1, 1, 0] };
            break;
          case 'spin': case 'portal':
            init = { rotate: (i / N) * 360, opacity: 0 };
            anim = { rotate: (i / N) * 360 + (style === 'portal' ? -540 : 360), opacity: [0, 1, 1, 0] };
            return (
              <motion.span key={i} className="absolute left-1/2 top-1/2 h-0 w-0" initial={init} animate={anim} transition={{ duration: 1.6, ease: 'easeInOut' }}>
                <span className="absolute text-[clamp(16px,2.6vw,34px)] leading-none" style={{ transform: `translate(-50%, -50%) translateX(${style === 'portal' ? 12 + (i % 4) * 3 : 17}vw)` }}>{emoji}</span>
              </motion.span>
            );
          case 'rise':
            init = { x: `calc(-50% + ${((i * 37) % 80) - 40}vw)`, y: '30vw', opacity: 0, scale: 0.6 };
            anim = { y: '-30vw', opacity: [0, 1, 1, 0], scale: 1.2 };
            break;
          case 'rain':
            init = { x: `calc(-50% + ${((i * 41) % 84) - 42}vw)`, y: '-30vw', opacity: 0, rotate: 0 };
            anim = { y: '30vw', opacity: [0, 1, 1, 0], rotate: 360 };
            break;
          case 'zoom':
            init = { x: '-60vw', y: `calc(-50% + ${((i * 29) % 40) - 20}vw)`, opacity: 0 };
            anim = { x: '60vw', opacity: [0, 1, 1, 0] };
            break;
          case 'wave':
            init = { x: '-50%', y: '-50%', scale: 0.4, opacity: 0 };
            anim = { x: `calc(-50% + ${Math.cos(a) * far * 0.8}vw)`, y: `calc(-50% + ${Math.sin(a) * far * 0.5}vw)`, scale: 1, opacity: [0, 1, 0] };
            break;
          case 'glitch':
            init = { x: `calc(-50% + ${((i * 53) % 80) - 40}vw)`, y: `calc(-50% + ${((i * 31) % 40) - 20}vw)`, opacity: 0, scale: 0.5 };
            anim = { opacity: [0, 1, 0, 1, 0], scale: [0.5, 1.4, 0.8, 1.2, 0.5] };
            break;
        }
        return <motion.span key={i} className={base} initial={init} animate={anim} transition={style === 'zoom' || style === 'rain' || style === 'rise' ? { ...t, duration: 1.1, ease: 'linear' } : t}>{emoji}</motion.span>;
      })}
    </>
  );
}

/** The big effect in the middle of the board when a power goes off or an item is used. */
export function PowerFx({ fx }: { fx: (NonNullable<Frame['fx']> & { key: number }) | null }) {
  // Only play effects that arrive while this board is up, never one left over from before it opened.
  const [seen] = useState(fx?.key ?? 0);
  const [shown, setShown] = useState<typeof fx>(null);
  useEffect(() => {
    if (!fx || fx.key <= seen) return;
    setShown(fx);
    const t = setTimeout(() => setShown(null), fx.trait ? 1300 : 1850);
    return () => clearTimeout(t);
  }, [fx?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const cfg = shown && (shown.item ? { ...ITEM_FX[shown.item], emoji: ITEMS[shown.item].emoji } : FX[shown.ability]);
  const small = !!shown?.trait;
  const copied = shown && shown.racer !== shown.ability;
  return (
    <AnimatePresence>
      {shown && cfg && (
        <motion.div
          key={shown.key}
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, ...(cfg.style === 'slam' || cfg.style === 'glitch' ? { x: [0, -10, 9, -6, 4, 0] } : {}) }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
          transition={{ duration: 0.25, x: { delay: cfg.style === 'slam' ? 0.3 : 0.1, duration: 0.4 } }}
        >
          {/* colour flash */}
          <motion.div
            className="absolute inset-0"
            style={{ background: `radial-gradient(circle at 50% 50%, ${cfg.c1}${small ? '88' : 'cc'} 0%, ${cfg.c2}55 38%, transparent 70%)` }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1.15, opacity: [0, 1, 0.85] }}
            transition={{ duration: 0.5 }}
          />
          {cfg.style === 'portal' && (
            <motion.div
              className="absolute top-1/2 left-1/2 aspect-square w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ background: `conic-gradient(${cfg.c1}, ${cfg.c2}, ${cfg.c1}, ${cfg.c2}, ${cfg.c1})`, maskImage: 'radial-gradient(circle, transparent 38%, black 40%, black 66%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, transparent 38%, black 40%, black 66%, transparent 68%)' }}
              initial={{ rotate: 0, scale: 0.2, opacity: 0 }} animate={{ rotate: 540, scale: 1, opacity: [0, 0.9, 0.9, 0] }} transition={{ duration: 1.6 }}
            />
          )}
          {(cfg.style === 'wave' || cfg.style === 'slam') && [0, 1, 2].map((k) => (
            <motion.div key={k} className="absolute top-1/2 left-1/2 aspect-square w-[20%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[6px]"
              style={{ borderColor: k % 2 ? cfg.c2 : cfg.c1 }}
              initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 4, opacity: 0 }}
              transition={{ duration: 1.1, delay: (cfg.style === 'slam' ? 0.3 : 0) + k * 0.2, ease: 'easeOut' }} />
          ))}
          {cfg.style === 'zoom' && Array.from({ length: 9 }, (_, k) => (
            <motion.div key={k} className="absolute h-[6px] rounded-full" style={{ top: `${18 + k * 8}%`, width: '30%', background: k % 2 ? cfg.c1 : cfg.c2 }}
              initial={{ left: '-35%' }} animate={{ left: '110%' }} transition={{ duration: 0.55, delay: k * 0.06, repeat: 1, ease: 'linear' }} />
          ))}
          <Particles emoji={cfg.emoji} style={cfg.style} />

          {/* medallion + title */}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-[1.2%]">
            <motion.div
              className="relative aspect-square overflow-hidden rounded-full border-[5px] border-ink shadow-pop-lg"
              style={{ width: small ? '13%' : '18%', background: RACER_BY_ID[shown.racer].color, boxShadow: `0 0 0 6px ${cfg.c1}, 0 0 40px 12px ${cfg.c2}` }}
              initial={cfg.style === 'slam' ? { y: '-120%', scale: 1.4 } : cfg.style === 'zoom' ? { x: '-160%', skewX: -20 } : { scale: 0, rotate: cfg.style === 'spin' || cfg.style === 'portal' ? -270 : -20 }}
              animate={cfg.style === 'slam' ? { y: 0, scale: 1 } : cfg.style === 'zoom' ? { x: 0, skewX: 0 } : { scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: cfg.style === 'slam' ? 420 : 260, damping: cfg.style === 'slam' ? 13 : 15 }}
            >
              <img src={portrait(shown.racer)} alt="" className="h-full w-full object-cover" />
              <span className="absolute right-[2%] bottom-[2%] text-[clamp(18px,3vw,44px)] leading-none drop-shadow">{cfg.emoji}</span>
            </motion.div>
            <motion.div
              className="text-center font-display leading-none"
              initial={{ scale: 0.4, opacity: 0, y: 20 }}
              animate={{ scale: [0.4, 1.15, 1], opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.45 }}
            >
              <div
                className={small ? 'text-[clamp(20px,3.4vw,46px)]' : 'text-[clamp(28px,5.4vw,78px)]'}
                style={{ color: cfg.c1 === '#2a2233' ? '#fff' : '#fffaf0', WebkitTextStroke: '2px #23203a', textShadow: `3px 3px 0 #23203a, 0 0 18px ${cfg.c1}` }}
              >
                {shown.name.toUpperCase()}{small ? '' : '!'}
              </div>
              <div className="mt-[0.4em] inline-block rounded-lg border-[3px] border-ink bg-white px-3 py-0.5 text-[clamp(11px,1.4vw,20px)] text-ink shadow-pop-sm">
                {RACER_BY_ID[shown.racer].name}{copied ? ` (as ${RACER_BY_ID[shown.ability].name})` : ''}{small ? ' · always on' : ''}
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
