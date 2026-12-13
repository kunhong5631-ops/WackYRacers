import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { goldFor, silverFor, type GameState, type Player } from "../../shared/types";
import type { RacerId } from "../../shared/racers";
import { net } from "../net";
import { MAP_BY_ID, raceTitle } from "../../shared/maps";
import { CardPicker, Logo, Modal, MusicControl, PlayerDot, Portrait } from "./ui";
import { TileKey, TrackView } from "./Board";
import { artFor } from "../mapArt";

export function TopBar({
  s,
  you,
  children,
  onMap,
}: {
  s: GameState;
  you: string | null;
  children?: React.ReactNode;
  /** When set, the map chip becomes a button (e.g. to open the track key). */
  onMap?: () => void;
}) {
  const showMap = s.phase !== "lobby" && s.phase !== "vote";
  return (
    // Always a single row: player chips shrink, and scroll sideways if there are too many.
    <div className="sticky top-0 z-30 border-b-[3px] border-ink bg-sun/95 backdrop-blur">
      <div className="flex flex-nowrap items-center gap-x-3 px-3 py-1.5 whitespace-nowrap">
        <div className="shrink-0"><Logo small /></div>
        <span className="chip hidden shrink-0 bg-white font-display text-xs tracking-widest sm:inline-flex">
          ROOM {s.code}
        </span>
        <div className="shrink-0">{children}</div>
        {showMap && (onMap ? (
          <button
            className="chip shrink-0 bg-white text-sm hover:bg-paper"
            title={`${MAP_BY_ID[s.map].blurb} · click for the track key`}
            onClick={onMap}
          >
            {MAP_BY_ID[s.map].emoji} {MAP_BY_ID[s.map].name} <span className="text-ink/50">· Track key</span>
          </button>
        ) : (
          <span className="chip shrink-0 bg-white text-sm" title={MAP_BY_ID[s.map].blurb}>
            {MAP_BY_ID[s.map].emoji} {MAP_BY_ID[s.map].name}
          </span>
        ))}
        <div className="scrollbar-none ml-auto flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto px-0.5 py-0.5">
          {[...s.players]
            .sort((a, b) => b.score - a.score)
            .map((p) => (
              <div
                key={p.id}
                title={`${p.name}: ${p.score} pts`}
                className={clsx(
                  "flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-white px-2 py-px text-xs font-extrabold",
                  p.id === you && "ring-2 ring-inset ring-ink",
                )}
              >
                <PlayerDot color={p.color} size={9} />
                <span
                  className={clsx(
                    "max-w-[6.5rem] truncate",
                    !p.connected && !p.isBot && "line-through opacity-50",
                  )}
                >
                  {p.name}
                </span>
                <span className="font-display text-sm">{p.score}</span>
              </div>
            ))}
          <MusicControl />
          <button
            className="ml-1 shrink-0 text-xs font-extrabold text-ink/60 hover:underline"
            onClick={() =>
              confirm("Leave this game? A bot will take over your seat.") &&
              net.leave()
            }
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}

function Hand({ p, you, s }: { p: Player; you: string | null; s: GameState }) {
  const choice = s.choices[p.id];
  return (
    <div
      className={clsx(
        "panel flex flex-col gap-2 bg-white p-3",
        p.id === you && "ring-4 ring-sun",
      )}
    >
      <div className="flex items-center gap-2">
        <PlayerDot color={p.color} size={16} />
        <span className="font-display text-lg">{p.name}</span>
        {p.isBot && <span className="text-sm">🤖</span>}
        {s.phase === "choose" && (
          <span
            className={clsx(
              "chip ml-auto",
              choice ? "bg-grass text-white" : "bg-paper",
            )}
          >
            {choice ? "Ready ✓" : "Choosing…"}
          </span>
        )}
      </div>
      <div className="flex min-h-12 flex-wrap gap-1.5">
        <AnimatePresence>
          {p.hand.map((id) => (
            <motion.div
              key={id}
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
            >
              <Portrait id={id} size={46} />
            </motion.div>
          ))}
          {p.used.map((id) => (
            <Portrait key={id} id={id} size={46} dim />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Draft({ s, you }: { s: GameState; you: string | null }) {
  const d = s.draft!;
  const current = s.players.find((p) => p.id === d.order[d.index]);
  const mine = d.order[d.index] === you;
  // Cards animating out keep their old props, so check the live pool before picking.
  const live = useRef({ pool: d.pool, mine });
  live.current = { pool: d.pool, mine };
  const pick = (id: RacerId) => {
    if (live.current.mine && live.current.pool.includes(id))
      net.act({ type: "draftPick", racer: id });
  };
  return (
    <div className="min-h-screen pb-10">
      <MapReveal s={s} />
      <TopBar s={s} you={you}>
        <span className="font-display text-xl">
          Draft · Round {d.round} of {d.rounds}
        </span>
      </TopBar>
      <div className="mx-auto max-w-[1500px] px-4">
        <div className="my-6 flex flex-col items-center gap-3">
          <motion.h1
            key={d.index}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-center font-display text-4xl sm:text-5xl"
          >
            {mine ? (
              <span className="text-tomato">Your pick!</span>
            ) : (
              <>{current?.name} is picking…</>
            )}
          </motion.h1>
          <div className="flex flex-wrap items-center justify-center gap-1">
            {d.order.map((pid, i) => {
              const p = s.players.find((x) => x.id === pid)!;
              return (
                <div key={i} className="flex items-center">
                  <div
                    className={clsx(
                      "grid h-8 w-8 place-items-center rounded-full border-[3px] border-ink font-display text-sm transition-all",
                      i < d.index && "opacity-30",
                      i === d.index && "scale-125 shadow-pop-sm",
                    )}
                    style={{ background: p.color }}
                    title={p.name}
                  >
                    <span className="text-white">{p.name[0]}</span>
                  </div>
                  {i < d.order.length - 1 && (
                    <span className="mx-0.5 text-ink/30">›</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <CardPicker
          scope="draft"
          ids={d.pool}
          compact
          gridClassName="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
          onConfirm={pick}
          confirmLabel={(n) => `Draft ${n}`}
          blockedReason={
            mine ? null : `Wait for your pick (${current?.name} is up)`
          }
        />
        <p className="mt-3 text-center text-sm font-bold text-ink/50">
          Tap a racer to inspect their power.
        </p>
        <h2 className="mt-8 mb-3 font-display text-2xl">Teams</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {s.players.map((p) => (
            <Hand key={p.id} p={p} you={you} s={s} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Announces the vote winner once, when the draft opens. */
function MapReveal({ s }: { s: GameState }) {
  const v = s.vote;
  const key = `wr.reveal.${s.code}.${v?.winner}.${s.log[0]?.id ?? 0}`;
  const fresh =
    !!v?.winner &&
    s.draft?.round === 1 &&
    s.draft.index === 0 &&
    !sessionStorage.getItem(key);
  const [open, setOpen] = useState(fresh);
  useEffect(() => {
    if (!open) return;
    sessionStorage.setItem(key, "1");
    const t = setTimeout(() => setOpen(false), 5000);
    return () => clearTimeout(t);
  }, [open, key]);
  if (!v?.winner) return null;
  const m = MAP_BY_ID[v.winner];
  const votes = Object.entries(v.tally).sort(
    (a, b) => (b[1] ?? 0) - (a[1] ?? 0),
  );
  return (
    <Modal open={open} onClose={() => setOpen(false)} wide>
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="text-sm font-extrabold tracking-widest text-ink/50 uppercase">
          The votes are in!
        </div>
        <h2 className="font-display text-4xl sm:text-5xl">
          {m.emoji} {m.name}
        </h2>
        <p className="font-bold text-tomato">{m.pace}</p>
        <div className="w-full max-w-4xl overflow-hidden rounded-2xl border-[3px] border-ink">
          <TrackView mapId={m.id} tiles={{}} />
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-sm font-bold">
          {votes.length ? (
            votes.map(([c, n]) => (
              <span
                key={c}
                className={clsx("chip", c === v.winner ? "bg-sun" : "bg-white")}
              >
                {c === "random"
                  ? "🎲 Surprise me"
                  : `${MAP_BY_ID[c as keyof typeof MAP_BY_ID].emoji} ${MAP_BY_ID[c as keyof typeof MAP_BY_ID].name}`}
                : {n}
              </span>
            ))
          ) : (
            <span className="chip bg-white">No votes: the die picked it!</span>
          )}
        </div>
        <button className="btn-tomato text-xl" onClick={() => setOpen(false)}>
          On to the draft!
        </button>
      </div>
    </Modal>
  );
}

export function Choose({ s, you }: { s: GameState; you: string | null }) {
  const me = s.players.find((p) => p.id === you);
  const chosen = you ? s.choices[you] : null;
  const map = MAP_BY_ID[s.map];
  const tiles = s.nextTiles ?? {};
  return (
    <div className="min-h-screen pb-10">
      <TopBar s={s} you={you}>
        <span className="font-display text-xl">Race {s.raceNum + 1} of {s.races}</span>
      </TopBar>
      <div className="mx-auto max-w-[1500px] px-4">
        <div className="my-8 flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-4xl sm:text-5xl">
            Who's running Race {s.raceNum + 1}?
          </h1>
          <div className="flex flex-wrap justify-center gap-2 font-bold">
            <span className="chip bg-white text-sm">
              {map.emoji} {raceTitle(s.map, s.raceNum)} · {map.size} (
              {map.finish} spaces)
            </span>
            <span className="chip bg-sun text-sm">
              🥇 {goldFor(s.races, s.raceNum)} pts
            </span>
            <span className="chip bg-white text-sm">
              🥈 {silverFor(s.races, s.raceNum)} pts
            </span>
          </div>
          <p className="font-semibold text-ink/60">
            The track has been shuffled. Study it, then pick: choices are secret
            until everyone is ready, and each racer runs only once!
          </p>
        </div>
        <div className="mx-auto mb-8 flex max-w-[1700px] flex-col gap-4">
          <div className="panel overflow-hidden bg-white p-1.5">
            <TrackView
              mapId={s.map}
              tiles={tiles}
              subtitle={`RACE ${s.raceNum + 1} PREVIEW • ${map.finish} SPACES • ${s.map === "classic" ? raceTitle(s.map, s.raceNum).toUpperCase() : artFor(s.map).tagline}`}
            />
          </div>
          <div className="panel bg-white p-3">
            <div className="mb-2 font-display text-xl">Track key</div>
            <TileKey mapId={s.map} tiles={tiles} />
            {map.alt && (
              <p className="mt-2 text-[13px] font-semibold text-ink/70">
                🔀 <b>{map.alt.name}</b>:{" "}
                {map.alt.startOnly
                  ? `start a move on space ${map.alt.from} to take this ${map.alt.len}-space shortcut (saves ${map.alt.to - map.alt.from - map.alt.len - 1}).`
                  : `at space ${map.alt.from}, choose it over the ${map.alt.mainName} (${map.alt.to - map.alt.from - map.alt.len - 1} spaces shorter).`}
              </p>
            )}
            {map.crossing && (
              <p className="mt-2 text-[13px] font-semibold text-ink/70">
                ✖️ Spaces {map.crossing[0]} and {map.crossing[1]} are the same
                crossing: racers on either meet there.
              </p>
            )}
          </div>
        </div>
        {me ? (
          <CardPicker
            scope="choose"
            ids={me.hand}
            selected={chosen && chosen !== "hidden" ? chosen : null}
            gridClassName="mx-auto grid max-w-5xl grid-cols-2 gap-4 sm:grid-cols-4"
            onConfirm={(id) => net.act({ type: "chooseRacer", racer: id })}
            confirmLabel={(n) => `Race with ${n}`}
          />
        ) : (
          <p className="text-center font-bold">
            You're spectating. Racers are choosing…
          </p>
        )}
        {chosen && (
          <p className="mt-5 text-center font-display text-2xl text-grass">
            Locked in! Waiting for the others… (you can still switch)
          </p>
        )}
        <h2 className="mt-10 mb-3 font-display text-2xl">Teams</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {s.players.map((p) => (
            <Hand key={p.id} p={p} you={you} s={s} />
          ))}
        </div>
      </div>
    </div>
  );
}
