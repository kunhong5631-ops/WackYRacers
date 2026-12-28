import { ITEMS, ITEM_IDS, MAX_ITEMS } from "../../shared/items";
import { useState } from "react";
import { motion } from "motion/react";
import { RACERS } from "../../shared/racers";
import { goldFor, silverFor } from "../../shared/types";
import { net, savedName } from "../net";
import { CardPicker, Logo, Modal, Portrait } from "./ui";

export function Home({ connected }: { connected: boolean }) {
  const params = new URLSearchParams(location.search);
  const [name, setName] = useState(savedName());
  const [code, setCode] = useState(params.get("room") ?? "");
  const [guide, setGuide] = useState(false);
  const [rules, setRules] = useState(false);
  const ok = name.trim().length > 0 && connected;

  return (
    <div className="flex min-h-screen flex-col items-center overflow-hidden pb-10">
      <div className="w-full overflow-hidden border-b-[3px] border-ink bg-sun py-2">
        <div className="animate-marquee flex w-max gap-3">
          {[...RACERS, ...RACERS].map((r, i) => (
            <Portrait key={i} id={r.id} size={56} />
          ))}
        </div>
      </div>

      <motion.div
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="mt-10 px-4 sm:mt-14"
      >
        <Logo />
      </motion.div>

      <div className="mt-10 grid w-full max-w-4xl gap-6 px-4 md:grid-cols-2">
        <motion.div
          initial={{ x: -40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="panel flex flex-col gap-4 p-6"
        >
          <h2 className="font-display text-3xl">Your racer name</h2>
          <input
            className="input"
            placeholder="e.g. Speedy Sam"
            maxLength={16}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="btn-tomato py-3 text-2xl"
            disabled={!ok}
            onClick={() => net.create(name.trim())}
          >
            Host a new race
          </button>
          <div className="flex items-center gap-3 text-sm font-extrabold text-ink/50">
            <span className="h-[3px] flex-1 rounded bg-ink/15" /> OR JOIN
            FRIENDS <span className="h-[3px] flex-1 rounded bg-ink/15" />
          </div>
          <div className="flex gap-3">
            <input
              className="input text-center font-display tracking-[0.3em] uppercase"
              placeholder="CODE"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                ok &&
                code.length === 4 &&
                net.join(code, name.trim())
              }
            />
            <button
              className="btn-sky shrink-0"
              disabled={!ok || code.length !== 4}
              onClick={() => net.join(code, name.trim())}
            >
              Join
            </button>
          </div>
          {!connected && (
            <p className="text-center text-sm font-bold text-tomato">
              Connecting to the race server…
            </p>
          )}
        </motion.div>

        <motion.div
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="panel flex flex-col gap-3 bg-white p-6"
        >
          <h2 className="font-display text-3xl">How it works</h2>
          <ol className="flex flex-col gap-2 font-semibold">
            <li>
              <b>Snake-draft</b> a team of 2–4 wacky racers.
            </li>
            <li>
              Send one racer into each race: <b>one race per racer</b>.
            </li>
            <li>
              Roll a dice for your <b>main move</b>, while powers break every
              rule.
            </li>
            <li>
              1st and 2nd across the line score points. Later races pay more!
            </li>
          </ol>
          <div className="mt-auto flex flex-wrap gap-3 pt-2">
            <button className="btn-sun" onClick={() => setGuide(true)}>
              Meet the racers
            </button>
            <button className="btn-plain" onClick={() => setRules(true)}>
              Full rules
            </button>
          </div>
        </motion.div>
      </div>

      <Modal open={guide} onClose={() => setGuide(false)} wide>
        <RacerGuide />
      </Modal>
      <Modal open={rules} onClose={() => setRules(false)}>
        <Rules />
      </Modal>
    </div>
  );
}

export function RacerGuide() {
  return (
    <div>
      <h2 className="mb-1 font-display text-4xl">The 30 Wacky Racers</h2>
      <p className="mb-5 font-semibold text-ink/70">
        Each racer rolls a d6 for their main move, and each has one
        rule-breaking power. Tap a card for a closer look.
      </p>
      <CardPicker
        scope="guide"
        ids={RACERS.map((r) => r.id)}
        compact
        gridClassName="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
      />
    </div>
  );
}

export function Rules() {
  return (
    <div className="flex flex-col gap-3 text-[15px] font-semibold leading-snug">
      <h2 className="font-display text-4xl">How to play</h2>
      <p>
        <b className="font-display text-lg">Draft.</b> Players roll off. The
        winner picks first from a line of racers (2 per player). The draft
        snakes back the other way, then the next round starts with the next
        player. Team size depends on the number of players: <b>2–3 players
        draft 2 racers, 4–5 draft 3, and 6 draft 4</b>. Each racer runs one
        race, so that's also how many races you play.
      </p>
      <p>
        <b className="font-display text-lg">Race.</b> Everyone secretly picks a
        racer, then all are revealed on Start. On your turn, roll the die and
        move: that's your <b>main move</b>. Every racer has a power with a few
        ⚡ charges per race: you choose when to fire it, before your roll,
        instead of rolling, or after you see the die.
      </p>
      <p>
        <b className="font-display text-lg">Mystery boxes.</b> Pass or stop on
        a box to grab a random item. You can hold {MAX_ITEMS}, and use one per
        turn before you roll. Racers near the back find stronger items, and
        leftovers are gone when the race ends.
      </p>
      <ul className="grid gap-1.5 text-[13px] sm:grid-cols-2">
        {ITEM_IDS.map((id) => (
          <li key={id} className="flex gap-2 rounded-xl border-2 border-ink/15 bg-white px-2 py-1.5">
            <span aria-hidden className="text-xl leading-none">{ITEMS[id].emoji}</span>
            <span><b>{ITEMS[id].name}.</b> {ITEMS[id].text}</span>
          </li>
        ))}
      </ul>
      <p>
        <b className="font-display text-lg">Trip.</b> A tripped racer skips
        their next main move.
      </p>
      <p>
        <b className="font-display text-lg">Passing.</b> You pass a racer when
        you start a move behind them and end it ahead. Sharing a space is
        neither ahead nor behind.
      </p>
      <p>
        <b className="font-display text-lg">Maps.</b> Before the draft, everyone
        votes on one of 7 tracks: small (30–33 spaces), medium (34–36) or
        large (37–40). Each themed map shuffles its 9 tiles
        (materials, traps and utilities) before every race, and you see the
        layout before you pick your racer. Some maps fork into two routes.
      </p>
      <p>
        <b className="font-display text-lg">Finish.</b> The race ends the moment
        a 2nd racer crosses the finish line.
      </p>
      <div className="panel overflow-hidden bg-white">
        <table className="w-full text-center text-sm">
          <thead className="bg-sun font-display">
            <tr>
              <th className="py-1">Race · 1st / 2nd pts</th>
              <th>2 races</th>
              <th>3 races</th>
              <th>4 races</th>
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3].map((i) => (
              <tr key={i} className="border-t-2 border-ink/10">
                <td className="py-1">{i + 1}</td>
                {[2, 3, 4].map((n) => (
                  <td key={n}>{i < n ? `${goldFor(n, i)} / ${silverFor(n, i)}` : ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The racer furthest behind picks who goes first next race. Later races
        pay more, and the last race always pays the most. After the final race,
        the most points wins!
      </p>
    </div>
  );
}
