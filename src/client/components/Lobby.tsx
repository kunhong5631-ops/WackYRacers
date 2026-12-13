import { useState } from 'react';
import { motion } from 'motion/react';
import { MAX_PLAYERS, MAX_PLAYERS_BASE, MIN_PLAYERS, teamSize, type GameState } from '../../shared/types';
import { RACERS } from '../../shared/racers';
import { net, toast } from '../net';
import { Logo, Modal, PlayerDot, Portrait } from './ui';
import { RacerGuide, Rules } from './Home';

export function Lobby({ s, you }: { s: GameState; you: string | null }) {
  const isHost = s.hostId === you;
  const link = `${location.origin}/?room=${s.code}`;
  const [guide, setGuide] = useState(false);
  const [rules, setRules] = useState(false);
  const limit = s.expansion ? MAX_PLAYERS : MAX_PLAYERS_BASE;
  const seats = Array.from({ length: Math.max(limit, s.players.length) }, (_, i) => s.players[i] ?? null);
  const tooMany = s.players.length > limit;

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast('Invite link copied!'); }
    catch { toast(link); }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-8 px-4 py-10">
      <Logo small />
      <div className="panel w-full bg-white p-6 text-center">
        <div className="font-display text-lg text-ink/60">ROOM CODE</div>
        <div className="title-stroke font-display text-7xl tracking-[0.25em] text-sky">{s.code}</div>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <button className="btn-sun" onClick={copy}>Copy invite link</button>
          <button className="btn-plain" onClick={() => setGuide(true)}>Racers</button>
          <button className="btn-plain" onClick={() => setRules(true)}>Rules</button>
        </div>
      </div>

      <div className="panel flex w-full flex-wrap items-center gap-4 bg-white p-5">
        <div className="flex -space-x-3">
          {RACERS.filter((r) => r.expansion).slice(0, 5).map((r) => <Portrait key={r.id} id={r.id} size={44} />)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl leading-none">10 More Wacky Racers</div>
          <div className="text-sm font-bold text-ink/60">
            {s.expansion ? 'Expansion ON: all 30 racers in the deck, up to 6 players.' : 'Base game: 20 racers, up to 5 players.'}
          </div>
        </div>
        {isHost ? (
          <button
            className={s.expansion ? 'btn-grass' : 'btn-plain'}
            onClick={() => net.host({ type: 'setExpansion', on: !s.expansion })}
          >
            {s.expansion ? 'Expansion on' : 'Add expansion'}
          </button>
        ) : (
          <span className={s.expansion ? 'chip bg-grass text-white' : 'chip bg-paper'}>{s.expansion ? 'ON' : 'OFF'}</span>
        )}
      </div>

      <div className="panel w-full p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl">Racers at the line</h2>
          <span className="chip bg-white">{s.players.length}/{limit}</span>
        </div>
        <p className="-mt-2 mb-3 text-sm font-bold text-ink/60">
          {s.players.length} player{s.players.length === 1 ? '' : 's'}: everyone drafts {teamSize(Math.max(MIN_PLAYERS, s.players.length))} racers
          and plays {teamSize(Math.max(MIN_PLAYERS, s.players.length))} races. (2–3 players: 2 · 4–5: 3 · 6: 4)
        </p>
        <div className="flex flex-col gap-3">
          {seats.map((p, i) => (
            <motion.div
              key={p?.id ?? `empty-${i}`}
              layout
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className={p ? 'flex items-center gap-3 rounded-xl border-[3px] border-ink bg-white px-4 py-3 shadow-pop-sm' : 'flex items-center gap-3 rounded-xl border-[3px] border-dashed border-ink/30 px-4 py-3 text-ink/40'}
            >
              {p ? (
                <>
                  <PlayerDot color={p.color} size={20} />
                  <span className="font-display text-xl">{p.name}</span>
                  {p.id === s.hostId && <span className="chip bg-sun">👑 Host</span>}
                  {p.isBot && <span className="chip bg-grape text-white">🤖 Bot</span>}
                  {p.id === you && <span className="chip bg-grass text-white">You</span>}
                  {isHost && p.id !== s.hostId && (
                    <button className="ml-auto text-sm font-extrabold text-tomato hover:underline" onClick={() => net.host({ type: 'removePlayer', playerId: p.id })}>
                      Remove
                    </button>
                  )}
                </>
              ) : (
                <span className="font-bold">Open seat: share the code!</span>
              )}
            </motion.div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {isHost ? (
            <>
              <button className="btn-grape" disabled={s.players.length >= limit} onClick={() => net.host({ type: 'addBot' })}>
                Add a bot
              </button>
              <button className="btn-tomato px-8 text-2xl" disabled={s.players.length < MIN_PLAYERS || tooMany} onClick={() => net.host({ type: 'start' })}>
                Start the map vote! →
              </button>
            </>
          ) : (
            <p className="font-bold text-ink/60">Waiting for the host to start…</p>
          )}
          <button className="text-sm font-extrabold text-ink/50 hover:underline" onClick={() => net.leave()}>Leave room</button>
        </div>
        {tooMany && (
          <p className="mt-3 text-sm font-bold text-tomato">6 players need the expansion racers. Turn it on or remove a player.</p>
        )}
        {isHost && s.players.length < MIN_PLAYERS && (
          <p className="mt-3 text-sm font-bold text-ink/60">You need at least {MIN_PLAYERS} racers. Invite a friend or add bots. 3–5 is the sweet spot!</p>
        )}
      </div>

      <Modal open={guide} onClose={() => setGuide(false)} wide><RacerGuide /></Modal>
      <Modal open={rules} onClose={() => setRules(false)}><Rules /></Modal>
    </div>
  );
}
