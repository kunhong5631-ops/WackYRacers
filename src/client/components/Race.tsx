import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { RACER_BY_ID, type RacerId } from '../../shared/racers';
import { ITEMS, MAX_ITEMS } from '../../shared/items';
import { abilityOf } from '../../shared/engine';
import { goldFor, type GameState, type Pending, type RaceRacer } from '../../shared/types';
import { MAP_BY_ID, TILE_INFO, type Lane } from '../../shared/maps';
import { net, type View } from '../net';
import { Board, TileKey } from './Board';
import { TileIcon } from '../tileArt';
import { TopBar } from './Draft';
import { Die, Modal, PlayerDot, Portrait, plain } from './ui';

type RollExtra = { power?: boolean; target?: RacerId; guess?: 'even' | 'odd' };

const TERRAIN_NOTE: Record<string, string> = {
  butter: '+2 to this main move', honey: '−1 to this main move', snow: 'your die is capped at 3',
  kelp: 'your die is halved (rounded up)', funhouse: 'a 1 or a 6 moves you 3',
};

/** Remembers whether a panel is open, per browser. */
function useOpen(id: string, initial = true) {
  const key = `wr.panel.${id}`;
  const [open, setOpen] = useState(() => {
    const v = localStorage.getItem(key);
    return v === null ? initial : v === '1';
  });
  const set = (v: boolean) => { setOpen(v); localStorage.setItem(key, v ? '1' : '0'); };
  return [open, set] as const;
}

/** A panel with a header that collapses it (chevron on the right). */
function Section({ id, title, className, bodyClassName, children, forceOpen, initial }: {
  id: string;
  title: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
  /** Re-open when this turns true (e.g. it becomes your turn). */
  forceOpen?: boolean;
  initial?: boolean;
}) {
  const [open, setOpen] = useOpen(id, initial);
  useEffect(() => { if (forceOpen && !open) setOpen(true); }, [forceOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={clsx('panel flex min-h-0 flex-col overflow-hidden', className, !open && 'lg:flex-none!')}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full shrink-0 items-center gap-2 px-3 py-2 text-left"
        title={open ? 'Collapse' : 'Expand'}
      >
        <div className="min-w-0 flex-1">{title}</div>
        <motion.span
          animate={{ rotate: open ? 0 : 180 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-white shadow-pop-sm"
        >
          <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" aria-hidden><path d="M2 8 L6 4 L10 8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </motion.span>
      </button>
      {open && <div className={clsx('scrollbar-thin min-h-0 px-3 pb-3', bodyClassName)}>{children}</div>}
    </section>
  );
}

/** Little lightning pips for the uses left. */
function UsePips({ left, total }: { left: number; total: number }) {
  return (
    <span className="inline-flex gap-0.5" title={`${left} of ${total} uses left`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={clsx('grid h-5 w-5 place-items-center rounded-full border-2 border-ink text-[11px]', i < left ? 'bg-grape text-white' : 'bg-white opacity-40')}>⚡</span>
      ))}
    </span>
  );
}

function PowerCard({ p, me, children }: { p: NonNullable<Extract<Pending, { kind: 'turn' }>['power']>; me: RaceRacer; children?: React.ReactNode }) {
  const def = RACER_BY_ID[p.ability];
  const total = me.id === 'cam' ? RACER_BY_ID.cam.uses ?? 0 : def.uses ?? 0;
  return (
    <div className={clsx('rounded-xl border-[3px] border-ink p-2.5', p.ok ? 'bg-white' : 'bg-white/60')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-lg leading-none text-grape">{def.power}</span>
        {me.id === 'cam' && p.ability !== 'cam' && <span className="chip bg-teal py-0 text-[10px] text-white">copied from {def.name}</span>}
        <span className="ml-auto">{p.uses === null ? <span className="text-[11px] font-extrabold text-ink/55">no limit</span> : <UsePips left={p.uses} total={total} />}</span>
      </div>
      <p className="mt-1 text-[12.5px] font-semibold leading-snug text-ink/80">{def.text}</p>
      {p.note && <p className={clsx('mt-1 text-[12px] font-extrabold', p.ok ? 'text-[#3c8f33]' : 'text-tomato')}>{p.ok ? '→ ' : '✕ '}{p.note}</p>}
      {children}
    </div>
  );
}

/** The two item slots, usable before the roll. */
function ItemSlots({ p, route }: { p: Extract<Pending, { kind: 'turn' }>; route?: Lane }) {
  const [stealing, setStealing] = useState<number | null>(null);
  const use = (index: number, target?: RacerId) => net.act({ type: 'item', index, ...(target ? { target } : {}), ...(route ? { route } : {}) });
  if (!p.items.length) return null;
  return (
    <div className="rounded-xl border-[3px] border-ink bg-white p-2">
      <div className="mb-1.5 flex text-xs font-extrabold tracking-wide text-ink/60 uppercase">Items<span className="ml-auto">{p.items.length} of {MAX_ITEMS}</span></div>
      <div className="grid gap-1.5">
        {p.items.map((o, i) => {
          const info = ITEMS[o.id];
          return (
            <div key={`${o.id}${i}`}>
              <div className="flex items-center gap-2">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border-[3px] border-ink bg-white text-xl leading-none">{info.emoji}</span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="font-display text-[15px]">{info.name}</div>
                  <div className="text-[11.5px] font-semibold text-ink/75">{info.text}</div>
                  <div className={clsx('text-[11.5px] font-extrabold', o.ok ? 'text-[#3c8f33]' : 'text-tomato')}>{o.note}</div>
                </div>
                <button className="btn-sky shrink-0 px-3! py-1! text-base!" disabled={!o.ok} aria-label={`Use ${info.name}`}
                  onClick={() => (o.targets ? setStealing(stealing === i ? null : i) : use(i))}>Use</button>
              </div>
              {stealing === i && o.ok && o.targets && (
                <div className="mt-1.5 grid gap-1.5">
                  {o.targets.map((t) => (
                    <button key={t} onClick={() => use(i, t)} className="flex items-center gap-2 rounded-lg border-[3px] border-ink bg-paper px-2 py-1 text-sm font-extrabold">
                      <Portrait id={t} size={28} /> Steal from {RACER_BY_ID[t].name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TurnControls({ p, s }: { p: Extract<Pending, { kind: 'turn' }>; s: GameState }) {
  const [route, setRoute] = useState<Lane>(p.route?.current ?? 'main');
  const [armed, setArmed] = useState(false);
  const [target, setTarget] = useState<RacerId | null>(null);
  const race = s.race!;
  const roll = (extra: RollExtra = {}) => net.act({ type: 'roll', ...(p.route ? { route } : {}), ...extra });
  const me = race.racers.find((r) => r.id === p.racer)!;
  const o = p.power;
  const name = o ? RACER_BY_ID[o.ability].power : '';
  const needsTarget = !!o?.targets;
  const ready = armed && (!needsTarget || !!target);

  return (
    <div className="flex flex-col gap-2.5">
      {p.route && (
        <div className="rounded-xl border-[3px] border-ink bg-white p-2">
          <div className="mb-1.5 text-xs font-extrabold tracking-wide text-ink/60 uppercase">Route at the fork</div>
          <div className="grid grid-cols-2 gap-2">
            {(['main', 'alt'] as Lane[]).map((l) => (
              <button key={l} onClick={() => setRoute(l)}
                className={clsx('rounded-lg border-[3px] border-ink px-2 py-1.5 text-sm font-extrabold leading-tight', route === l ? 'bg-sky text-white shadow-pop-sm' : 'bg-paper')}>
                {route === l ? '✓ ' : ''}{l === 'main' ? p.route!.main : p.route!.alt}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] font-bold text-ink/55">{(() => { const a = MAP_BY_ID[race.map].alt!; const saves = a.to - a.from - a.len - 1; return a.startOnly ? `Only from this junction space: the shortcut saves ${saves} spaces but is trap-heavy.` : `${a.name}: ${saves} spaces shorter, trap-heavy. ${a.mainName}: longer, more goodies.`; })()}</p>
        </div>
      )}
      {p.terrain.map((k) => (
        <div key={k} className="flex items-center gap-2 rounded-xl border-[3px] border-ink bg-sky/20 px-3 py-1.5 text-sm font-bold">
          <TileIcon kind={k} size={30} /> Standing on {TILE_INFO[k].name}: {TERRAIN_NOTE[k]}.
        </div>
      ))}
      {p.reroll && (
        <div className="rounded-xl border-[3px] border-ink bg-peach/50 px-3 py-1.5 text-sm font-bold">Campfire: you can reroll this die once if you don&apos;t like it.</div>
      )}

      <ItemSlots p={p} route={p.route ? route : undefined} />

      {o && !p.uncurl && (
        <PowerCard p={o} me={me}>
          {o.ok && o.mode === 'instead' && (
            <motion.button whileTap={{ scale: 0.96 }} className="btn-grape mt-2 w-full justify-center text-lg" onClick={() => roll({ power: true })}>
              Use {name} instead of rolling
            </motion.button>
          )}
          {o.ok && o.mode === 'before' && (
            <button
              onClick={() => { setArmed(!armed); setTarget(null); }}
              className={clsx('mt-2 flex w-full items-center gap-3 rounded-xl border-[3px] border-ink px-3 py-2 text-left font-extrabold transition-all', armed ? 'bg-grape text-white shadow-pop-sm' : 'bg-paper')}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-[3px] border-ink bg-white font-display text-sm text-ink">{armed ? '✓' : ''}</span>
              <span className="text-sm leading-tight">{armed ? `${name} is ON for this roll` : `Switch on ${name} for this roll`}</span>
            </button>
          )}
          {armed && needsTarget && (
            <div className="mt-2 grid gap-1.5">
              {o.targets!.map((t) => {
                const tr = race.racers.find((r) => r.id === t)!;
                return (
                  <button key={t} onClick={() => setTarget(t)}
                    className={clsx('flex items-center gap-2 rounded-lg border-[3px] border-ink px-2 py-1 text-sm font-extrabold', target === t ? 'bg-sky text-white' : 'bg-white')}>
                    <Portrait id={t} size={28} /> Swap with {RACER_BY_ID[t].name} ({tr.pos > me.pos ? `${tr.pos - me.pos} ahead` : `${me.pos - tr.pos} behind`})
                  </button>
                );
              })}
            </div>
          )}
        </PowerCard>
      )}

      {armed && o?.guess ? (
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-sky text-xl" onClick={() => roll({ power: true, guess: 'even' })}>EVEN</button>
          <button className="btn-grape text-xl" onClick={() => roll({ power: true, guess: 'odd' })}>ODD</button>
          <p className="col-span-2 text-center text-xs font-bold text-ink/60">Call it, then the die rolls.</p>
        </div>
      ) : (
        <motion.button
          className={clsx('sticky bottom-0 z-10 w-full py-3 text-3xl', armed ? 'btn-grape' : 'btn-tomato')}
          disabled={armed && !ready}
          onClick={() => roll(armed ? { power: true, ...(target ? { target } : {}) } : {})}
          animate={{ scale: [1, 1.04, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
        >
          {p.uncurl ? 'UNCURL! 2 dice +3' : armed ? (needsTarget && !target ? 'Pick who to swap with' : `${name} + ROLL!`) : o?.ok && o.mode === 'instead' ? 'Just roll' : 'ROLL!'}
        </motion.button>
      )}
    </div>
  );
}

function BoostControls({ p, me }: { p: Extract<Pending, { kind: 'boost' }>; me: RaceRacer }) {
  const def = RACER_BY_ID[p.ability];
  const total = me.id === 'cam' ? RACER_BY_ID.cam.uses ?? 0 : def.uses ?? 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-center gap-3">
        <Die value={p.roll} size={52} />
        <div className="font-display text-xl leading-tight">Use {def.power}?<div className="mt-1"><UsePips left={p.uses} total={total} /></div></div>
      </div>
      <p className="text-center text-[12.5px] font-semibold text-ink/75">{def.text}</p>
      <div className="grid grid-cols-2 gap-2">
        <motion.button className="btn-grape text-base" onClick={() => net.act({ type: 'boost', use: true })} animate={{ scale: [1, 1.05, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}>
          Move {p.boosted}!
        </motion.button>
        <button className="btn-plain text-base" onClick={() => net.act({ type: 'boost', use: false })}>Keep {p.amount}</button>
      </div>
    </div>
  );
}

function StashControls({ p }: { p: Extract<Pending, { kind: 'stash' }> }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-center font-display text-xl">Rolled {p.roll}: move {p.amount}. Stash some?</div>
      <div className="grid grid-cols-2 gap-2">
        {Array.from({ length: p.max + 1 }, (_, n) => (
          <button key={n} className={n === 0 ? 'btn-tomato text-base' : 'btn-plain text-base'} onClick={() => net.act({ type: 'stash', n })}>
            {n === 0 ? `Move all ${p.amount}` : `Stash ${n}, move ${p.amount - n}`}
          </button>
        ))}
      </div>
    </div>
  );
}

function RerollControls({ p }: { p: Extract<Pending, { kind: 'reroll' }> }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="font-display text-xl">Campfire reroll?</div>
      <Die value={p.roll} size={60} />
      <div className="grid w-full grid-cols-2 gap-2">
        <button className="btn-grass text-lg" onClick={() => net.act({ type: 'reroll', again: false })}>Keep the {p.roll}</button>
        <button className="btn-tomato text-lg" onClick={() => net.act({ type: 'reroll', again: true })}>Reroll</button>
      </div>
    </div>
  );
}

function TileControls({ p }: { p: Extract<Pending, { kind: 'tile' }> }) {
  const info = TILE_INFO[p.tile];
  const opts: [string, string] =
    p.tile === 'stovetop' ? ['Hop 1 forward', 'Hop 1 back']
      : p.tile === 'prize' ? ['Dash 2 forward', 'Take +1 point']
        : [p.canPay ? 'Pay 1 point' : 'Pay (no points!)', 'Trip instead'];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-center gap-2 font-display text-xl"><TileIcon kind={p.tile} size={44} /> {info.name}</div>
      <p className="text-center text-sm font-semibold text-ink/70">{info.text}</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-grass text-base" disabled={p.tile === 'toll' && !p.canPay} onClick={() => net.act({ type: 'tile', pick: 0 })}>{opts[0]}</button>
        <button className="btn-sky text-base" onClick={() => net.act({ type: 'tile', pick: 1 })}>{opts[1]}</button>
      </div>
    </div>
  );
}

function BetControls({ p, s }: { p: Extract<Pending, { kind: 'bet' }>; s: GameState }) {
  const race = s.race!;
  // Who rolls next (first active racer after Bookie).
  const idx = race.racers.findIndex((r) => r.id === p.racer);
  const next = [...race.racers.slice(idx + 1), ...race.racers.slice(0, idx)].find((r) => r.place === null);
  return (
    <div className="flex flex-col gap-2">
      <div className="text-center font-display text-xl">
        Side Bet: will {next ? RACER_BY_ID[next.id].name : 'the next racer'} roll higher or lower than {p.value}?
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-grass text-xl" onClick={() => net.act({ type: 'bet', call: 'higher' })}>HIGHER</button>
        <button className="btn-tomato text-xl" onClick={() => net.act({ type: 'bet', call: 'lower' })}>LOWER</button>
        <button className="btn-plain col-span-2 text-base" onClick={() => net.act({ type: 'bet', call: 'skip' })}>No bet this time</button>
      </div>
      <p className="flex items-center justify-center gap-2 text-center text-xs font-bold text-ink/60">Right: move 3. Wrong or a tie: back 1. <UsePips left={p.uses} total={RACER_BY_ID.bookie.uses ?? 0} /></p>
    </div>
  );
}

function ActionPanel({ s, v }: { s: GameState; v: View }) {
  const race = s.race!;
  const p = race.pending;
  const current = race.racers[race.current];
  const owner = s.players.find((x) => x.id === (p?.owner ?? current?.owner));
  const mine = p && p.owner === v.you && !v.animating;
  const ability = current ? abilityOf(race, current) : null;

  const header = current && owner ? (
    <div className="flex items-center gap-3">
      <Portrait id={current.id} size={46} ring={owner.color} />
      <div className="min-w-0">
        <div className="text-xs font-extrabold tracking-wide text-ink/60 uppercase">
          {mine ? 'Your turn!' : v.animating ? 'Racing…' : `${owner.name}'s turn`}
        </div>
        <div className="truncate font-display text-2xl leading-none">{RACER_BY_ID[current.id].name}</div>
        <div className="truncate text-sm font-bold text-tomato">
          {current.id === 'cam' && ability && ability !== 'cam' ? `Copying ${RACER_BY_ID[ability].name}: ${RACER_BY_ID[ability].power}` : RACER_BY_ID[current.id].power}
        </div>
      </div>
    </div>
  ) : <span className="font-display text-xl">Turn</span>;

  return (
    <Section id="turn" title={header} forceOpen={!!mine} className={clsx('shrink-0 lg:max-h-[64%]', mine ? 'bg-sun' : 'bg-cream')} bodyClassName="overflow-y-auto">
      {current && ability && !mine && (
        <p className="mb-3 rounded-lg bg-white/70 p-2 text-[13px] font-semibold leading-snug">
          <b>{RACER_BY_ID[ability].power}</b> ({current.uses > 0 || RACER_BY_ID[ability].uses === null ? `${RACER_BY_ID[ability].uses === null && current.id !== 'cam' ? 'no limit' : `${current.uses} left`}` : 'used up'}): {RACER_BY_ID[ability].text}
        </p>
      )}
      {current && ability && RACER_BY_ID[ability].trait && (
        <p className="mb-3 rounded-lg border-2 border-dashed border-ink/30 p-2 text-[12px] font-semibold leading-snug text-ink/75">
          <b>Always on · {RACER_BY_ID[ability].trait!.name}:</b> {RACER_BY_ID[ability].trait!.text}
        </p>
      )}
      {current && !ability && (
        <p className="mb-3 rounded-lg bg-sky/25 p-2 text-[13px] font-bold leading-snug">Frozen by a Blizzard Gust: no power until the end of this turn.</p>
      )}
      {mine && p.kind === 'turn' && <TurnControls key={`${race.turnNo}-${race.itemUsed}`} p={p} s={s} />}
      {mine && p.kind === 'stash' && <StashControls p={p} />}
      {mine && p.kind === 'boost' && <BoostControls p={p} me={current} />}
      {mine && p.kind === 'bet' && <BetControls p={p} s={s} />}
      {mine && p.kind === 'reroll' && <RerollControls p={p} />}
      {mine && p.kind === 'tile' && <TileControls p={p} />}
      {mine && p.kind === 'espresso' && (
        <div className="flex flex-col items-center gap-2">
          <div className="font-display text-xl">Pick your shot</div>
          <div className="flex gap-4">
            {p.dice.map((d, i) => (
              <Die key={i} value={d} size={64} onClick={() => net.act({ type: 'espressoPick', index: i as 0 | 1 })} highlight />
            ))}
          </div>
        </div>
      )}
      {!mine && !v.animating && p && (
        <div className="flex items-center gap-2 font-bold text-ink/70">
          <motion.span aria-hidden animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} className="h-4 w-4 rounded-full border-[3px] border-ink/20 border-t-ink/70" />
          Waiting for {owner?.name}…
        </div>
      )}
    </Section>
  );
}

function Standings({ s, v }: { s: GameState; v: View }) {
  const race = s.race!;
  const shown = race.racers.map((r): RaceRacer => {
    const f = v.frame?.racers.find((x) => x.id === r.id);
    return f ? { ...r, pos: f.pos, lane: f.lane, tripped: f.tripped, place: f.place, items: f.items, shield: f.shield } : r;
  });
  const shownRace = { ...race, racers: shown };
  const sorted = [...shown].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.pos - a.pos);
  return (
    <Section id="standings" title={<span className="font-display text-xl">Standings</span>} className="shrink-0 bg-white lg:max-h-[34%]" bodyClassName="overflow-y-auto">
      <div className="flex flex-col gap-1.5">
        {sorted.map((r, i) => {
          const owner = s.players.find((p) => p.id === r.owner)!;
          const ab = abilityOf(shownRace, r);
          const turnOf = race.racers[race.current]?.id === r.id && !race.over;
          return (
            <motion.div layout key={r.id} className={clsx('flex items-center gap-2 rounded-xl border-2 px-2 py-1', turnOf ? 'border-ink bg-sun/40' : 'border-transparent')}>
              <span className="w-5 shrink-0 text-center font-display text-lg text-ink/50">{r.place ? (r.place === 1 ? '🥇' : '🥈') : i + 1}</span>
              <Portrait id={r.id} size={36} ring={owner.color} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex min-w-0 items-center gap-1 overflow-hidden font-extrabold [&>*:not(:first-child)]:shrink-0">
                  <span className="truncate">{RACER_BY_ID[r.id].name}</span>
                  {r.tripped && <span title="Tripped: skips next main move">💫</span>}
                  {r.shield && <span title="Bubble Shield: blocks the next item, trip or knock-back">{ITEMS.shield.emoji}</span>}
                  {r.stash > 0 && <span className="chip bg-teal py-0 text-[10px] text-white" title="Spaces stored in cheeks">🐹 {r.stash}</span>}
                  {r.charged && <span className="chip bg-peach py-0 text-[10px]" title="Charged: uncurls next turn for 2 dice +1">💣</span>}
                  {race.bet?.by === r.id && <span className="chip bg-sun py-0 text-[10px]" title="Open side bet">{race.bet.call === 'higher' ? '⬆' : '⬇'} {race.bet.value}</span>}
                  {race.limit?.by === r.id && <span className="chip bg-sky py-0 text-[10px] text-white" title="Speed Limit: opponents' moves capped at 3">⚖️ 3</span>}
                  {race.jinx?.by === r.id && <span className="chip bg-grass py-0 text-[10px] text-white" title="Jinx: opponents move 2 less">🍀 −2</span>}
                  {race.remix?.by === r.id && <span className="chip bg-grape py-0 text-[10px] text-white" title="Remix: opponents move backward">🎧</span>}
                  {r.id === 'cam' && ab && ab !== 'cam' && <span className="chip bg-teal py-0 text-[10px] text-white">as {RACER_BY_ID[ab].name}</span>}
                  {r.frozenUntil !== null && <span title="Frozen: no power until the end of their next turn">🌨️</span>}
                  {r.toaster && <span title="Toaster Pop: launches 4 next turn">🍞</span>}
                  {r.campfire && <span title="Campfire: may reroll the next die">🔥</span>}
                  {r.ticket && <span title="Ticket Boost: +2 after the next main move">🎫</span>}
                  {r.lane === 'alt' && r.place === null && <span className="chip bg-peach py-0 text-[10px]">{MAP_BY_ID[race.map].alt?.name}</span>}
                </div>
                <div className="flex min-w-0 items-center gap-1 text-xs font-bold text-ink/55">
                  <span className="shrink-0"><PlayerDot color={owner.color} size={9} /></span>
                  <span className="min-w-0 truncate">{owner.name}</span>
                  {r.place === null && ab && (RACER_BY_ID[ab].uses !== null || r.id === 'cam') && (
                    <span className={clsx('ml-0.5 shrink-0 rounded px-1 text-[10px] font-extrabold whitespace-nowrap', r.uses > 0 ? 'bg-sun/70 text-ink' : 'bg-ink/10 text-ink/40')} title={`${RACER_BY_ID[ab].power}: ${r.uses} uses left`}>⚡{r.uses}</span>
                  )}
                </div>
              </div>
              {r.place === null && r.items.length > 0 && (
                <div className="flex shrink-0 gap-0.5">
                  {r.items.map((it, k) => (
                    <span key={k} title={`${ITEMS[it].name}: ${ITEMS[it].text}`}
                      className="grid h-6 w-6 place-items-center rounded-md border-2 border-ink bg-white text-[13px] leading-none">{ITEMS[it].emoji}</span>
                  ))}
                </div>
              )}
              <div className="hidden h-2 w-14 shrink-0 overflow-hidden rounded-full border-2 border-ink bg-paper sm:max-lg:block 2xl:block">
                <div className="h-full bg-grass transition-all duration-500" style={{ width: `${(r.pos / race.finish) * 100}%` }} />
              </div>
              <span className="w-6 shrink-0 text-right font-display">{r.pos}</span>
            </motion.div>
          );
        })}
      </div>
    </Section>
  );
}

function Log({ s }: { s: GameState }) {
  const ref = useRef<HTMLDivElement>(null);
  const lines = s.log.slice(-40);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }); }, [lines.length]);
  return (
    <Section id="log" title={<span className="font-display text-xl">Play-by-play</span>} className="bg-white lg:min-h-[3.4rem] lg:flex-1" bodyClassName="flex flex-1 flex-col">
      <div ref={ref} className="scrollbar-thin flex max-h-56 min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1 text-[13px] font-semibold lg:max-h-none">
        {lines.map((l) => (
          <div key={l.id} className={clsx('rounded-md px-1.5 py-0.5',
            l.tone === 'big' && 'bg-sun/50 font-extrabold', l.tone === 'bad' && 'text-tomato', l.tone === 'power' && 'text-grape', l.tone === 'good' && 'text-[#3c8f33]')}>
            {plain(l.text)}
          </div>
        ))}
      </div>
    </Section>
  );
}

function RaceEnd({ s, v }: { s: GameState; v: View }) {
  const res = s.results[s.results.length - 1];
  const seated = s.players.some((p) => p.id === v.you);
  const last = s.raceNum >= s.races - 1;
  return (
    <Modal open>
      <div className="text-center">
        <div className="font-display text-lg text-ink/60">RACE {s.raceNum + 1} RESULTS</div>
        <h2 className="mb-5 font-display text-4xl">Photo finish!</h2>
        <div className="mb-6 flex items-end justify-center gap-4">
          {res?.podium.slice().sort((a, b) => b.place - a.place).map((p) => {
            const owner = s.players.find((x) => x.id === p.owner)!;
            return (
              <motion.div key={p.racer} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: p.place === 1 ? 0.4 : 0.15, type: 'spring' }} className="flex flex-col items-center gap-1">
                <Portrait id={p.racer} size={p.place === 1 ? 110 : 84} ring={owner.color} />
                <div className="font-display text-xl">{RACER_BY_ID[p.racer].name}</div>
                <div className="text-sm font-bold text-ink/60">{owner.name}</div>
                <div className={clsx('grid w-28 place-items-center rounded-t-xl border-[3px] border-b-0 border-ink font-display text-3xl', p.place === 1 ? 'h-24 bg-sun' : 'h-16 bg-[#d9dde8]')}>
                  {p.place === 1 ? '1st' : '2nd'}
                  <span className="text-lg">+{p.pts}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
        <div className="mb-5 flex flex-col gap-1.5">
          {[...s.players].sort((a, b) => b.score - a.score).map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg border-2 border-ink bg-white px-3 py-1 font-bold">
              <PlayerDot color={p.color} /> {p.name}<span className="ml-auto font-display text-xl">{p.score}</span>
            </div>
          ))}
        </div>
        {seated ? (
          <button className="btn-tomato px-8 text-2xl" onClick={() => net.act({ type: 'continue' })}>
            {last ? 'Final results' : `On to Race ${s.raceNum + 2} (1st pays ${goldFor(s.races, s.raceNum + 1)}) →`}
          </button>
        ) : <p className="font-bold text-ink/60">Waiting for the racers…</p>}
      </div>
    </Modal>
  );
}

/** 3 · 2 · 1 · GO! over the board when a race starts (timed to the countdown beeps). */
function Countdown({ k }: { k: number }) {
  const [step, setStep] = useState(-1);
  useEffect(() => {
    if (!k) return;
    const timers = [0, 1, 2, 3, 4].map((i) => setTimeout(() => setStep(i === 4 ? -1 : i), 30 + i * 320 + (i === 4 ? 500 : 0)));
    return () => timers.forEach(clearTimeout);
  }, [k]);
  const label = ['3', '2', '1', 'GO!'][step];
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] grid place-items-center">
      <AnimatePresence>
        {label && (
          <motion.div
            key={`${k}-${step}`}
            initial={{ scale: 0.3, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 1.8, opacity: 0, transition: { duration: 0.25 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            className={clsx('title-stroke absolute font-display leading-none', step === 3 ? 'text-[min(22vw,240px)] text-grass' : 'text-[min(26vw,280px)] text-sun')}
          >
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Race({ s, v }: { s: GameState; v: View }) {
  const [key, setKey] = useState(false);
  return (
    // On wide screens the whole race fits in the window: nothing scrolls but the panels themselves.
    <div className="flex min-h-screen flex-col pb-6 lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:pb-0">
      <TopBar s={s} you={v.you} onMap={() => setKey(true)}>
        <span className="font-display text-lg">Race {s.race!.num + 1} of {s.races}</span>
      </TopBar>
      <div className="grid gap-3 p-2 sm:p-3 lg:min-h-0 lg:flex-1 lg:gap-2.5 lg:p-2.5 lg:grid-cols-[minmax(0,1fr)_290px] xl:grid-cols-[minmax(0,1fr)_310px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-h-0 flex-col gap-3">
          {/* The board takes whatever room is left, as big as fits at 16:9. */}
          <div className="flex min-h-0 items-start justify-center lg:flex-1 lg:[container-type:size]">
            <div className="panel w-full overflow-hidden bg-[#5fae4e] p-1 sm:p-1.5 lg:w-[min(100cqw,calc((100cqh-18px)*16/9+18px))]">
              <Board s={s} v={v} />
            </div>
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-3">
          <ActionPanel s={s} v={v} />
          <Standings s={s} v={v} />
          <Log s={s} />
        </div>
      </div>
      <Countdown k={v.countdown} />
      <Modal open={key} onClose={() => setKey(false)} wide>
        <h2 className="mb-3 font-display text-3xl">Track key: {MAP_BY_ID[s.race!.map].name}</h2>
        <TileKey mapId={s.race!.map} tiles={v.frame?.tiles ?? s.race!.tiles} />
      </Modal>
      {s.phase === 'raceEnd' && !v.animating && <RaceEnd s={s} v={v} />}
    </div>
  );
}

export function GameOver({ s, you }: { s: GameState; you: string | null }) {
  const ranked = [...s.players].sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  return (
    <div className="relative min-h-screen overflow-hidden pb-12">
      <Confetti />
      <TopBar s={s} you={you}><span className="font-display text-xl">Game over</span></TopBar>
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 pt-10">
        <motion.h1 initial={{ scale: 0.5, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }} className="title-stroke text-center font-display text-6xl text-sun sm:text-7xl">
          {ranked.filter((p) => p.score === top).map((p) => p.name).join(' & ')} WIN{ranked.filter((p) => p.score === top).length > 1 ? '' : 'S'}!
        </motion.h1>
        <div className="flex w-full flex-col gap-3">
          {ranked.map((p, i) => (
            <motion.div key={p.id} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.12 }}
              className={clsx('panel flex flex-wrap items-center gap-3 p-4', p.score === top ? 'bg-sun' : 'bg-white')}>
              <span className="w-10 text-center font-display text-3xl">{p.score === top ? '👑' : i + 1}</span>
              <PlayerDot color={p.color} size={20} />
              <span className="font-display text-2xl">{p.name}</span>
              <div className="flex gap-1">{p.used.map((id) => <Portrait key={id} id={id} size={34} />)}</div>
              <div className="ml-auto flex items-center gap-2">
                <div className="hidden gap-1 sm:flex">
                  {p.chips.map((c, k) => (
                    <span key={k} className={clsx('chip', c.kind === 'gold' ? 'bg-sun' : c.kind === 'silver' ? 'bg-[#d9dde8]' : c.kind === 'spent' ? 'bg-bubble' : 'bg-peach')}>
                      {{ gold: '🥇', silver: '🥈', star: '⭐', bonus: '🪙', spent: '🪙' }[c.kind]}{c.pts}
                    </span>
                  ))}
                </div>
                <span className="font-display text-4xl">{p.score}</span>
              </div>
            </motion.div>
          ))}
        </div>
        <div className="flex gap-3">
          {s.hostId === you && <button className="btn-tomato text-2xl" onClick={() => net.host({ type: 'playAgain' })}>Play again</button>}
          <button className="btn-plain" onClick={() => net.leave()}>Back to menu</button>
        </div>
      </div>
    </div>
  );
}

function Confetti() {
  const colors = ['#ffc94a', '#ef5b4c', '#5aa0e0', '#6cbf62', '#9b7ad8', '#f48a9b'];
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      <AnimatePresence>
        {Array.from({ length: 70 }, (_, i) => (
          <motion.span
            key={i}
            className="absolute top-[-5%] block h-3 w-2 rounded-sm"
            style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length] }}
            initial={{ y: 0, rotate: 0 }}
            animate={{ y: '110vh', rotate: 720 * (i % 2 ? 1 : -1), x: [0, 30, -30, 0] }}
            transition={{ duration: 3 + (i % 5) * 0.6, delay: (i % 10) * 0.25, repeat: 2, ease: 'easeIn' }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
