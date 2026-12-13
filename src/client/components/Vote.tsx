import clsx from 'clsx';
import { motion } from 'motion/react';
import { MAPS, TILE_INFO, type MapDef, type VoteChoice } from '../../shared/maps';
import type { GameState } from '../../shared/types';
import { net } from '../net';
import { TrackView } from './Board';
import { TileIcon } from '../tileArt';
import { TopBar } from './Draft';
import { PlayerDot } from './ui';

function Voters({ s, choice }: { s: GameState; choice: VoteChoice }) {
  const ids = Object.entries(s.vote?.votes ?? {}).filter(([, c]) => c === choice).map(([id]) => id);
  if (!ids.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ids.map((id) => {
        const p = s.players.find((x) => x.id === id);
        return p ? (
          <span key={id} className="flex items-center gap-1 rounded-full border-2 border-ink bg-white px-2 py-0.5 text-xs font-extrabold">
            <PlayerDot color={p.color} size={10} /> {p.name}
          </span>
        ) : null;
      })}
    </div>
  );
}

function MapCard({ m, s, mine, canVote, i }: { m: MapDef; s: GameState; mine: boolean; canVote: boolean; i: number }) {
  const pool = [...m.pools.material, ...m.pools.trap, ...m.pools.utility];
  return (
    <motion.button
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
      whileHover={canVote ? { y: -4 } : undefined}
      disabled={!canVote}
      onClick={() => net.act({ type: 'vote', map: m.id })}
      className={clsx(
        'panel flex flex-col overflow-hidden bg-white text-left transition-shadow',
        mine && 'ring-[5px] ring-sun',
        canVote ? 'cursor-pointer' : 'cursor-default',
      )}
    >
      <div className="border-b-[3px] border-ink bg-paper p-2">
        <TrackView mapId={m.id} tiles={{}} mini />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display text-2xl leading-none">{m.emoji} {m.name}</div>
            <div className="text-sm font-bold text-tomato">{m.pace}</div>
          </div>
          {mine && <span className="chip shrink-0 bg-sun text-xs">✓ Your vote</span>}
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs font-extrabold">
          <span className="chip bg-paper py-0">{m.theme}</span>
          <span className={clsx('chip py-0', m.size === 'Small' ? 'bg-turf' : m.size === 'Medium' ? 'bg-sky text-white' : 'bg-grape text-white')}>{m.size} · {m.alt ? `${m.finish - (m.alt.to - m.alt.from - m.alt.len - 1)}–${m.finish}` : m.finish} spaces</span>
          {m.alt && <span className="chip bg-peach py-0">🔀 {m.alt.name}</span>}
          {m.crossing && <span className="chip bg-bubble py-0">✖️ Figure-eight</span>}
        </div>
        <p className="text-[13px] leading-snug font-semibold text-ink/75">{m.blurb}</p>
        {m.id !== 'classic' && (
          <div className="flex flex-wrap gap-1" aria-label="Tiles on this map">
            {pool.map((k) => <span key={k} title={`${TILE_INFO[k].name}: ${TILE_INFO[k].text}`}><TileIcon kind={k} size={30} /></span>)}
          </div>
        )}
        <div className="mt-auto pt-1"><Voters s={s} choice={m.id} /></div>
      </div>
    </motion.button>
  );
}

export function Vote({ s, you }: { s: GameState; you: string | null }) {
  const v = s.vote!;
  const mine = you ? v.votes[you] ?? null : null;
  const canVote = !!you && you in v.votes;
  const total = Object.keys(v.votes).length;
  const done = Object.values(v.votes).filter(Boolean).length;
  const isHost = you === s.hostId;
  return (
    <div className="min-h-screen pb-12">
      <TopBar s={s} you={you}>
        <span className="font-display text-xl">Map vote</span>
      </TopBar>
      <div className="mx-auto max-w-[1500px] px-4">
        <div className="my-8 flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-4xl sm:text-5xl">Where are we racing?</h1>
          <p className="max-w-2xl font-semibold text-ink/65">
            Vote for a track. Every race this game is run there, and its materials, traps and utilities get
            reshuffled before every race. Bots don&apos;t vote; a tie is settled by a die roll.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="chip bg-white text-base">{done}/{total} voted</span>
            {canVote && !mine && <span className="chip bg-sun text-base">Tap a map to vote (you can change it)</span>}
            {!canVote && <span className="chip bg-paper text-base">You&apos;re watching the vote</span>}
            {isHost && (
              <button className="btn-plain text-sm" onClick={() => net.host({ type: 'endVote' })}>
                End vote now
              </button>
            )}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {MAPS.map((m, i) => <MapCard key={m.id} m={m} s={s} mine={mine === m.id} canVote={canVote} i={i} />)}
          <motion.button
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { delay: MAPS.length * 0.05 } }}
            whileHover={canVote ? { y: -4 } : undefined}
            disabled={!canVote}
            onClick={() => net.act({ type: 'vote', map: 'random' })}
            className={clsx('panel flex min-h-[260px] flex-col items-center justify-center gap-3 bg-grape p-5 text-center text-white', mine === 'random' && 'ring-[5px] ring-sun')}
          >
            <span className="text-6xl">🎲</span>
            <span className="font-display text-3xl">Surprise me!</span>
            <span className="font-semibold text-white/85">If this wins, a random map is picked.</span>
            {mine === 'random' && <span className="chip bg-sun text-ink">✓ Your vote</span>}
            <Voters s={s} choice="random" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}
