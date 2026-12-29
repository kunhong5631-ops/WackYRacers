import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import clsx from "clsx";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { music, useMusicSettings } from "../music";

let scrollLocks = 0;
/** Stops the page behind an overlay from scrolling while `on` is true (nests safely). */
function useScrollLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const html = document.documentElement;
    if (scrollLocks++ === 0) {
      // Keep the layout from jumping when the scrollbar disappears.
      html.style.paddingRight = `${window.innerWidth - html.clientWidth}px`;
      html.style.overflow = "hidden";
    }
    return () => {
      if (--scrollLocks === 0) {
        html.style.overflow = "";
        html.style.paddingRight = "";
      }
    };
  }, [on]);
}
import {
  portrait,
  RACER_BY_ID,
  WHEN_LABEL,
  usesLabel,
  type RacerDef,
  type RacerId,
} from "../../shared/racers";

/**
 * Narration from the server opens with emoji (the sound effects key off them); on screen they only
 * repeat the words, so they're stripped for display.
 */
export const plain = (text: string) =>
  text.replace(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\uFE0F?/gu, '').replace(/\s{2,}/g, ' ').replace(/\s+([!?.,:])/g, '$1').trim();

export function Portrait({
  id,
  size = 48,
  ring,
  className,
  dim,
}: {
  id: RacerId;
  size?: number;
  ring?: string;
  className?: string;
  dim?: boolean;
}) {
  const r = RACER_BY_ID[id];
  return (
    <div
      className={clsx(
        "shrink-0 overflow-hidden rounded-full border-[3px] border-ink bg-white",
        dim && "grayscale opacity-60",
        className,
      )}
      style={{
        width: size,
        height: size,
        boxShadow: ring ? `0 0 0 3px ${ring}` : undefined,
        background: r.color,
      }}
      title={`${r.name}: ${r.power}`}
    >
      <img
        src={portrait(id)}
        alt={r.name}
        className="h-full w-full object-cover"
        draggable={false}
      />
    </div>
  );
}

/** When a power is used and how often. */
export function PowerTags({ r, small }: { r: RacerDef; small?: boolean }) {
  const cls = clsx(
    "rounded-md border-2 border-ink/70 font-sans font-extrabold leading-tight",
    small ? "px-1 text-[9px]" : "px-1.5 text-[11px]",
  );
  return (
    <>
      <span className={clsx(cls, "bg-sun/70 text-ink")}>
        {WHEN_LABEL[r.when]}
      </span>
      <span className={clsx(cls, "bg-sky/30 text-ink")}>{usesLabel(r)}</span>
    </>
  );
}

const ARCHETYPE_INFO = {
  Disruptor: "Creates hazards or pushes opponents backward.",
  Speedster: "Explosive surges, with trip or roll-reversal risks.",
  "Catch-Up": "Gains momentum when trailing, keeping the pack tight.",
  Defensive: "Steady, low-luck progress or immunity to disruption.",
  "Rule-Bender": "Bends track spaces, turn effects or other powers.",
} as const;

export function RacerCard({
  id,
  onClick,
  disabled,
  selected,
  compact,
  large,
  badge,
  className,
  layoutId,
  hidden,
}: {
  id: RacerId;
  onClick?: () => void;
  disabled?: boolean;
  selected?: boolean;
  compact?: boolean;
  large?: boolean;
  badge?: ReactNode;
  className?: string;
  layoutId?: string;
  hidden?: boolean;
}) {
  const r = RACER_BY_ID[id];
  const clickable = !!onClick && !disabled;
  return (
    <motion.button
      type="button"
      layoutId={layoutId}
      onClick={clickable ? onClick : undefined}
      disabled={!clickable}
      whileHover={clickable && !large ? { y: -6, rotate: -1 } : undefined}
      whileTap={clickable && !large ? { scale: 0.97 } : undefined}
      style={{ borderRadius: 16, opacity: hidden ? 0 : undefined }}
      className={clsx(
        "group relative flex flex-col overflow-hidden border-[3px] border-ink bg-cream text-left transition-shadow",
        large ? "shadow-pop-lg" : "shadow-pop",
        clickable ? "cursor-pointer hover:shadow-pop-lg" : "cursor-default",
        selected && "ring-4 ring-sun ring-offset-2 ring-offset-paper",
        disabled && onClick && "opacity-60",
        className,
      )}
    >
      {/* The large card is wider than the square portrait, so its sides are filled by blowing up
          the portrait's plain top-left corner. That way nothing is cropped. */}
      <div
        className="relative"
        style={
          large
            ? { background: `${r.color} url(${portrait(id)}) 0 0 / 4000%` }
            : { background: r.color }
        }
      >
        <img
          src={portrait(id)}
          alt={r.name}
          className={clsx(
            "w-full",
            large ? "aspect-[4/3] object-contain" : "aspect-square object-cover",
          )}
          decoding="async"
          draggable={false}
        />
        <span
          className={clsx(
            "absolute top-2 left-2 rounded-lg border-2 border-ink bg-white px-1.5 font-display leading-tight",
            large ? "text-xl" : "text-sm",
          )}
        >
          #{r.num}
        </span>
        <span
          className={clsx(
            "absolute top-2 right-2 rounded-lg border-2 border-ink bg-white/90 px-1.5 font-extrabold leading-tight",
            large ? "text-sm" : "text-xs",
          )}
        >
          {r.archetype}
        </span>
        {badge && <div className="absolute right-2 bottom-2">{badge}</div>}
      </div>
      <div
        className={clsx(
          "flex flex-1 flex-col border-t-[3px] border-ink",
          large ? "gap-2 p-5" : compact ? "gap-0.5 p-2" : "gap-1 p-3",
        )}
      >
        <div
          className={clsx(
            "font-display leading-none",
            large ? "text-4xl" : compact ? "text-lg" : "text-2xl",
          )}
        >
          {r.name}
        </div>
        <div
          className={clsx(
            "font-bold text-ink/60",
            large ? "text-base" : "text-xs",
          )}
        >
          {r.title}
        </div>
        {large ? (
          <>
            <div className="mt-1 rounded-xl border-[3px] border-ink bg-white p-3 shadow-pop-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-2xl text-tomato">
                  {r.power}
                </span>
                <PowerTags r={r} />
              </div>
              <p className="mt-1 text-[17px] font-bold leading-snug text-ink">
                {r.text}
              </p>
            </div>
            {r.trait && (
              <p className="rounded-xl border-2 border-dashed border-ink/40 bg-white/60 px-3 py-2 text-[15px] font-semibold leading-snug">
                <b>Always on · {r.trait.name}:</b> {r.trait.text}
              </p>
            )}
          </>
        ) : (
          <>
            <div
              className={clsx(
                "flex flex-wrap items-center gap-1 font-display text-tomato",
                compact ? "text-sm" : "text-base",
              )}
            >
              {r.power} <PowerTags r={r} small />
            </div>
            <p
              className={clsx(
                "font-semibold leading-snug text-ink/85",
                compact ? "text-[11px]" : "text-[13px]",
              )}
            >
              {r.text}
            </p>
            {r.trait && (
              <p
                className={clsx(
                  "font-semibold leading-snug text-ink/60",
                  compact ? "text-[10px]" : "text-[12px]",
                )}
              >
                <b>Always on · {r.trait.name}:</b> {r.trait.text}
              </p>
            )}
          </>
        )}
        {large && (
          <p className="text-sm font-semibold text-ink/60">
            <b>{r.archetype}:</b>{" "}
            {ARCHETYPE_INFO[r.archetype]}
          </p>
        )}
      </div>
    </motion.button>
  );
}

/**
 * A grid of racer cards. Clicking one lifts it into the centre of the screen (the other cards fade
 * behind a backdrop) so its power is easy to read, with a confirm button underneath.
 */
export function CardPicker({
  ids,
  onConfirm,
  confirmLabel,
  blockedReason,
  selected,
  compact,
  gridClassName,
  scope,
}: {
  ids: RacerId[];
  /** Omit for view-only use (the racer guide). */
  onConfirm?: (id: RacerId) => void;
  confirmLabel?: (name: string) => string;
  /** When set, the confirm button is disabled and shows this text instead. */
  blockedReason?: string | null;
  selected?: RacerId | null;
  compact?: boolean;
  gridClassName?: string;
  /** Keeps layout ids unique if several pickers exist. */
  scope: string;
}) {
  const [focus, setFocus] = useState<RacerId | null>(null);
  // If the focused card leaves the pool (someone else drafted it), close the view.
  const open = focus && ids.includes(focus) ? focus : null;
  useScrollLock(!!open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(null);
      if (e.key === "Enter" && onConfirm && !blockedReason) {
        onConfirm(open);
        setFocus(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onConfirm, blockedReason]);

  return (
    <LayoutGroup id={scope}>
      <div className={gridClassName}>
        <AnimatePresence mode="popLayout">
          {ids.map((id) => (
            <motion.div
              key={id}
              layout
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -40, transition: { duration: 0.2 } }}
            >
              <RacerCard
                id={id}
                compact={compact}
                selected={selected === id}
                layoutId={`${scope}-${id}`}
                hidden={open === id}
                onClick={() => setFocus(id)}
                className="h-full w-full"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              key="focus"
              className="fixed inset-0 z-[55] flex overflow-y-auto overscroll-contain bg-ink/60 p-4 backdrop-blur-[3px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFocus(null)}
            >
              <div
                className="m-auto flex w-[min(400px,92vw)] flex-col items-stretch gap-4 py-4"
                onClick={(e) => e.stopPropagation()}
              >
                <RacerCard id={open} large layoutId={`${scope}-${open}`} />
                <motion.div
                  className="flex flex-col gap-2"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: 0.15 } }}
                  exit={{ opacity: 0, y: 10, transition: { duration: 0.1 } }}
                >
                  {onConfirm && (
                    <button
                      className="btn-tomato w-full py-3 text-2xl"
                      disabled={!!blockedReason}
                      onClick={() => {
                        onConfirm(open);
                        setFocus(null);
                      }}
                    >
                      {blockedReason ??
                        (confirmLabel
                          ? confirmLabel(RACER_BY_ID[open].name)
                          : `Pick ${RACER_BY_ID[open].name}`)}
                    </button>
                  )}
                  <button
                    className="btn-plain w-full"
                    onClick={() => setFocus(null)}
                  >
                    ← Back to all racers
                  </button>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </LayoutGroup>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
};

export function Die({
  value,
  size = 56,
  rollKey,
  color = "#fff",
  onClick,
  highlight,
}: {
  value: number;
  size?: number;
  rollKey?: number | string;
  color?: string;
  onClick?: () => void;
  highlight?: boolean;
}) {
  const pip = size / 6.2;
  return (
    <motion.div
      key={rollKey}
      initial={
        rollKey !== undefined ? { rotate: -540, scale: 0.3, y: -30 } : false
      }
      animate={{ rotate: 0, scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 16 }}
      onClick={onClick}
      whileHover={onClick ? { scale: 1.1, rotate: 6 } : undefined}
      className={clsx(
        "relative grid shrink-0 rounded-xl border-[3px] border-ink shadow-pop",
        onClick && "cursor-pointer",
        highlight && "ring-4 ring-sun",
      )}
      style={{
        width: size,
        height: size,
        background: color,
        gridTemplate: "repeat(3, 1fr) / repeat(3, 1fr)",
        padding: size * 0.12,
      }}
    >
      {(PIPS[value] ?? []).map(([r, c], i) => (
        <span
          key={i}
          className="place-self-center rounded-full bg-ink"
          style={{ width: pip, height: pip, gridRow: r + 1, gridColumn: c + 1 }}
        />
      ))}
    </motion.div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useScrollLock(open);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain bg-ink/50 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className={clsx(
              "panel relative m-auto w-full p-5 sm:p-7",
              wide ? "max-w-6xl" : "max-w-lg",
            )}
            initial={{ y: 40, scale: 0.92, rotate: -2 }}
            animate={{ y: 0, scale: 1, rotate: 0 }}
            exit={{ y: 40, scale: 0.92, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            {onClose && (
              <button
                onClick={onClose}
                className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full border-[3px] border-ink bg-white font-display text-lg shadow-pop-sm hover:bg-sun"
                aria-label="Close"
              >
                ✕
              </button>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PlayerDot({
  color,
  size = 14,
}: {
  color: string;
  size?: number;
}) {
  return (
    <span
      className="inline-block shrink-0 rounded-full border-2 border-ink"
      style={{ width: size, height: size, background: color }}
    />
  );
}

/** Mute button with a volume slider beside it (the slider hides on small screens). */
export function MusicControl() {
  const m = useMusicSettings();
  const level = m.muted ? 0 : m.volume;
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-white px-1.5 py-px">
      <button
        type="button"
        onClick={() => music.toggleMute()}
        className="grid h-6 w-6 place-items-center text-sm"
        aria-label={m.muted ? "Unmute music" : "Mute music"}
        title="Music"
      >
        {level === 0 ? "🔇" : level < 0.4 ? "🔉" : "🔊"}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={level}
        onChange={(e) => music.setVolume(Number(e.target.value))}
        aria-label="Music volume"
        title="Music volume"
        className="hidden h-1.5 w-16 cursor-pointer accent-tomato md:block"
      />
      <button
        type="button"
        onClick={() => music.toggleSfx()}
        className={clsx(
          "grid h-6 w-6 place-items-center text-sm",
          !m.sfx && "opacity-50 grayscale",
        )}
        aria-label={m.sfx ? "Turn sound effects off" : "Turn sound effects on"}
        title={m.sfx ? "Sound effects on" : "Sound effects off"}
      >
        {m.sfx ? "🔔" : "🔕"}
      </button>
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className="select-none text-center leading-none">
      <div
        className={clsx(
          "title-stroke font-display text-sun",
          small ? "text-3xl" : "text-6xl sm:text-8xl",
        )}
      >
        WACKY <span className="text-tomato">RACERS</span>
      </div>
      {!small && (
        <div className="mt-3 font-display text-xl tracking-wider text-ink sm:text-2xl">
          30 RACERS · 7 MAPS · ROLL, RACE &amp; BREAK THE RULES!
        </div>
      )}
    </div>
  );
}
