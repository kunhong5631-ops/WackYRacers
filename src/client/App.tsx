import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useView } from './net';
import { Home } from './components/Home';
import { Lobby } from './components/Lobby';
import { Vote } from './components/Vote';
import { Choose, Draft } from './components/Draft';
import { GameOver, Race } from './components/Race';
import { Gallery } from './components/Gallery';
import { MAP_BY_ID } from '../shared/maps';
import { music } from './music';
import { MusicControl, plain } from './components/ui';

export function App() {
  const v = useView();
  const s = v.state;

  let screen: React.ReactNode;
  let name: string;
  if (!s) { name = 'home'; screen = <Home connected={v.connected} />; }
  else if (s.phase === 'lobby') { name = 'lobby'; screen = <Lobby s={s} you={v.you} />; }
  else if (s.phase === 'vote' && s.vote) { name = 'vote'; screen = <Vote s={s} you={v.you} />; }
  else if (s.phase === 'draft') { name = 'draft'; screen = <Draft s={s} you={v.you} />; }
  else if (s.phase === 'choose' && !v.animating) { name = `choose-${s.raceNum}`; screen = <Choose s={s} you={v.you} />; }
  else if (s.race && (s.phase === 'race' || s.phase === 'raceEnd' || v.animating)) { name = `race-${s.race.num}`; screen = <Race s={s} v={v} />; }
  else if (s.phase === 'gameOver') { name = 'over'; screen = <GameOver s={s} you={v.you} />; }
  else { name = `choose-${s.raceNum}`; screen = <Choose s={s} you={v.you} />; }

  // Each map plays its own loop during the race; every other screen (and maps without a loop) gets the menu track.
  const raceMap = name.startsWith('race-') && s?.race ? s.race.map : null;
  const track = raceMap && MAP_TRACKS.has(raceMap) ? raceMap : 'menu';
  useEffect(() => { music.play(track); }, [track]);

  if (import.meta.env.DEV && new URLSearchParams(location.search).has('gallery')) return <Gallery />;

  return (
    <>
      {/* One screen at a time: the old one slides away, a racing-stripe wipe sweeps across, the new one rises in. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={name}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.2, 0.8, 0.2, 1] } }}
          exit={{ opacity: 0, y: -16, transition: { duration: 0.42, ease: 'easeIn' } }}
        >
          {screen}
        </motion.div>
      </AnimatePresence>
      <Wipe name={name} />
      {(!s || s.phase === 'lobby') && <div className="fixed right-3 bottom-3 z-40 shadow-pop-sm rounded-full"><MusicControl /></div>}
      <AnimatePresence>
        {v.toast && (
          <motion.div
            key={v.toast.id}
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="panel fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 bg-ink px-5 py-3 font-bold text-white"
          >
            {plain(v.toast.text)}
          </motion.div>
        )}
      </AnimatePresence>
      {s && !v.connected && (
        <div className="fixed top-0 right-0 left-0 z-[70] bg-tomato py-1 text-center text-sm font-extrabold text-white">
          Reconnecting to the race server…
        </div>
      )}
    </>
  );
}

/** Maps that have their own loop in /music. */
const MAP_TRACKS = new Set(['asteroid', 'avalanche', 'kitchen', 'reef', 'carnival', 'foundry'].filter((id) => id in MAP_BY_ID));

/** A chequered racing stripe that sweeps across the screen whenever the screen changes. */
function Wipe({ name }: { name: string }) {
  const first = useRef(name);
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(0);
  useEffect(() => { if (name !== first.current) setRun((n) => n + 1); }, [name]);
  if (!run || done === run) return null;
  return (
    <motion.div
      key={run}
      aria-hidden
      className="pointer-events-none fixed inset-y-0 left-0 z-[80] flex w-[140vw]"
      initial={{ x: '-140vw' }}
      animate={{ x: '100vw' }}
      transition={{ duration: 0.85, ease: [0.65, 0, 0.35, 1] }}
      onAnimationComplete={() => setDone(run)}
    >
      <div className="w-8 shrink-0" style={{ background: 'repeating-conic-gradient(#23203a 0 25%, #fff 0 50%) 0 0 / 16px 16px' }} />
      <div className="flex-1 border-x-[6px] border-ink bg-sun" style={{ backgroundImage: 'repeating-linear-gradient(115deg, transparent 0 60px, rgba(255,255,255,.35) 60px 90px)' }} />
      <div className="w-8 shrink-0" style={{ background: 'repeating-conic-gradient(#23203a 0 25%, #fff 0 50%) 0 0 / 16px 16px' }} />
    </motion.div>
  );
}
