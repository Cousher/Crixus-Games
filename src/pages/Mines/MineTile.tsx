import React, { useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MINES_ASSETS } from "./minesUtils";

export type TileState = "hidden" | "gem" | "unrevealedGem" | "mine" | "mineHit";

interface MineTileProps {
  index: number;
  roundSeq: number;
  state: TileState;
  inRound: boolean;
  roundOver: boolean;
  isRevealing: boolean;
  isTargeted: boolean;
  /** Auto-pattern mode: allows painting a custom multi-tile pattern while idle */
  autoMode: boolean;
  autoOrder: number | null; // 1-based step index if selected in auto pattern
  rippleDelay: number;
  popMultiplier?: number | null;
  onSelect: (index: number) => void;
}

const MineTile: React.FC<MineTileProps> = ({
  index,
  roundSeq,
  state,
  inRound,
  roundOver,
  isRevealing,
  isTargeted,
  autoMode,
  autoOrder,
  rippleDelay,
  popMultiplier,
  onSelect,
}) => {
  const sheenRef = useRef<HTMLDivElement | null>(null);

  const isHidden = state === "hidden";
  const isGem = state === "gem";
  const isUnrevealedGem = state === "unrevealedGem";
  const isMine = state === "mine";
  const isMineHit = state === "mineHit";
  const isFlipped = !isHidden;

  // Interactive when picking tiles in a live round OR painting a pattern in Auto Mode while idle
  const canPickManual = inRound && isHidden && !isRevealing;
  const canPaintAuto = autoMode && !inRound;
  const interactive = canPickManual || canPaintAuto;

  // Live cursor-tracked warm golden torchlight specular reflection on the stone slab (0 React re-renders)
  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive || !sheenRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    sheenRef.current.style.background = `radial-gradient(circle at ${xPct.toFixed(1)}% ${yPct.toFixed(
      1
    )}%, rgba(255,235,165,0.38) 0%, rgba(212,175,55,0.12) 40%, transparent 72%)`;
    sheenRef.current.style.opacity = "1";
  };

  const handlePointerLeave = () => {
    if (sheenRef.current) {
      sheenRef.current.style.opacity = "0";
    }
  };

  // Determine 3D flip timing: immediate crisp spring for clicked gem/hit, radial ripple for end-of-round reveals
  const flipDelay = isUnrevealedGem || isMine ? rippleDelay : 0;

  return (
    <div className="aspect-square relative" style={{ perspective: "750px" }}>
      {/* Recessed obsidian vault cavity underneath every stone slab */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 rounded-xl sm:rounded-2xl transition-colors duration-300 pointer-events-none ${
          isGem
            ? "bg-[#041a10] shadow-[inset_0_0_20px_rgba(16,185,129,0.45)]"
            : isMineHit
            ? "bg-[#2a0608] shadow-[inset_0_0_24px_rgba(239,68,68,0.65)]"
            : "bg-[#050403] shadow-[inset_0_4px_12px_rgba(0,0,0,0.95)]"
        }`}
      />

      <motion.button
        type="button"
        disabled={!interactive}
        data-no-sfx
        onClick={() => onSelect(index)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`Tile ${index + 1}`}
        whileHover={interactive ? { y: -3, scale: 1.035 } : undefined}
        whileTap={interactive ? { y: 1, scale: 0.95 } : undefined}
        animate={
          isMineHit
            ? { x: [0, -7, 7, -5, 5, -2, 2, 0], scale: [1, 1.07, 1] }
            : isTargeted
            ? { scale: [1, 1.08, 1] }
            : { x: 0, scale: 1 }
        }
        transition={
          isMineHit
            ? { duration: 0.44 }
            : isTargeted
            ? { duration: 0.3 }
            : { duration: 0.18 }
        }
        className={`w-full h-full relative rounded-xl sm:rounded-2xl select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd966] focus-visible:ring-offset-1 focus-visible:ring-offset-[#0e0b08] ${
          interactive ? "cursor-pointer" : "cursor-default"
        }`}
      >
        {/* TRUE 2-SIDED 3D FLIPPING STONE SLAB */}
        <motion.div
          key={`slab-${roundSeq}-${index}`}
          initial={false}
          animate={{
            rotateY: isFlipped ? 180 : 0,
            scale: isRevealing ? 0.94 : 1,
          }}
          transition={{
            rotateY:
              isGem || isMineHit
                ? { type: "spring", stiffness: 260, damping: 20, delay: flipDelay }
                : { duration: 0.36, ease: [0.22, 1, 0.36, 1], delay: flipDelay },
            scale: { duration: 0.15 },
          }}
          style={{ transformStyle: "preserve-3d" }}
          className="w-full h-full relative"
        >
          {/* ===== FRONT FACE (0deg): HEAVY CARVED ROMAN STONE SLAB ===== */}
          <div
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
            className={`absolute inset-0 rounded-xl sm:rounded-2xl overflow-hidden border transition-all duration-200 ${
              autoOrder !== null
                ? "border-[#ffe28a] ring-2 ring-[#ffd966]/85 shadow-[0_0_22px_rgba(255,215,0,0.48),inset_0_0_16px_rgba(255,233,168,0.28)]"
                : isRevealing || isTargeted
                ? "border-[#fff2c2] shadow-[0_0_24px_rgba(255,217,102,0.75)]"
                : `border-[#5c4620] border-b-[4px] border-b-[#0a0704] shadow-[0_7px_16px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,233,168,0.22)] ${
                    interactive
                      ? "hover:border-[#ffd966] hover:shadow-[0_0_22px_rgba(212,175,55,0.44),0_10px_20px_rgba(0,0,0,0.88)]"
                      : roundOver
                      ? "opacity-55"
                      : "opacity-92"
                  }`
            } bg-[#16110b]`}
          >
            <img
              src={MINES_ASSETS.stoneTile}
              alt=""
              draggable={false}
              className={`w-full h-full object-cover select-none transition-all duration-200 ${
                autoOrder !== null ? "brightness-115 saturate-125" : ""
              } ${isRevealing ? "brightness-125" : ""}`}
            />

            {/* Top sculpted rim lighting */}
            <div className="absolute inset-0 bg-gradient-to-b from-white/[0.1] via-transparent to-black/35 pointer-events-none" />

            {/* Cursor-tracked dynamic torchlight specular reflection */}
            <div
              ref={sheenRef}
              style={{ opacity: 0 }}
              className="absolute inset-0 pointer-events-none transition-opacity duration-200"
            />

            {/* Auto-Pattern Painted Order Sigil (#1, #2, #3...) */}
            {autoOrder !== null && (
              <>
                <div className="absolute inset-0 bg-[#ffd966]/14 pointer-events-none" />
                <span className="absolute top-1 right-1 min-w-[20px] h-5 px-1 rounded-full bg-gradient-to-b from-[#fff2c2] to-[#c4921e] text-[#1a1102] text-[10px] font-black font-mono flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.9)] border border-white/60">
                  {autoOrder}
                </span>
              </>
            )}

            {/* Pulsing Golden Lock Frame during reveal / random crosshair */}
            {(isRevealing || isTargeted) && (
              <motion.div
                initial={{ opacity: 0.35 }}
                animate={{ opacity: [0.4, 0.95, 0.4] }}
                transition={{ duration: 0.4, repeat: Infinity }}
                className="absolute inset-0 border-2 border-[#fff2c2] rounded-xl sm:rounded-2xl pointer-events-none"
                style={{ boxShadow: "inset 0 0 20px rgba(255,217,102,0.68)" }}
              />
            )}
          </div>

          {/* ===== BACK FACE (180deg): REVEALED EMERALD OR ROMAN GREEK-FIRE MINE ===== */}
          <div
            style={{
              transform: "rotateY(180deg)",
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
            }}
            className={`absolute inset-0 rounded-xl sm:rounded-2xl overflow-hidden flex items-center justify-center ${
              isGem
                ? "ring-2 ring-emerald-300/95 shadow-[0_0_26px_rgba(16,185,129,0.62),inset_0_0_16px_rgba(110,231,183,0.38)] bg-[#061810]"
                : isUnrevealedGem
                ? "ring-1 ring-emerald-500/30 bg-[#07120d]"
                : isMineHit
                ? "mines-fuse-pulse ring-2 ring-[#fecaca] bg-[#2a0709]"
                : "ring-1 ring-[#ef4444]/65 shadow-[0_0_16px_rgba(220,38,38,0.34)] bg-[#190708]"
            }`}
          >
            {/* User-discovered Radiant Imperial Emerald */}
            {isGem && (
              <>
                <img
                  src={MINES_ASSETS.gem}
                  alt="Gem"
                  draggable={false}
                  className="w-full h-full object-cover select-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/20 via-transparent to-white/15 pointer-events-none" />
                <div
                  className="mines-gem-sheen absolute inset-y-0 -left-1/2 w-1/2 pointer-events-none"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, rgba(220,255,238,0.58), transparent)",
                  }}
                />
                <span className="absolute top-1 left-1 w-2 h-2 border-t-2 border-l-2 border-emerald-200/95 rounded-tl-sm pointer-events-none" />
                <span className="absolute top-1 right-1 w-2 h-2 border-t-2 border-r-2 border-emerald-200/95 rounded-tr-sm pointer-events-none" />
                <span className="absolute bottom-1 left-1 w-2 h-2 border-b-2 border-l-2 border-emerald-200/95 rounded-bl-sm pointer-events-none" />
                <span className="absolute bottom-1 right-1 w-2 h-2 border-b-2 border-r-2 border-emerald-200/95 rounded-br-sm pointer-events-none" />
              </>
            )}

            {/* Solved Board Peek: Dimmed Unclicked Safe Gem */}
            {isUnrevealedGem && (
              <img
                src={MINES_ASSETS.gem}
                alt=""
                draggable={false}
                className="w-full h-full object-cover select-none opacity-38 saturate-75 scale-95"
              />
            )}

            {/* Detonated Epicenter Mine */}
            {isMineHit && (
              <>
                <img
                  src={MINES_ASSETS.mine}
                  alt="Mine"
                  draggable={false}
                  className="w-full h-full object-cover select-none brightness-115 contrast-110"
                />
                <motion.div
                  initial={{ opacity: 0.95 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  className="absolute inset-0 bg-gradient-to-br from-yellow-200 via-orange-500 to-red-700 pointer-events-none"
                />
              </>
            )}

            {/* Other Unhit Mines Revealed on Board */}
            {isMine && (
              <>
                <img
                  src={MINES_ASSETS.mine}
                  alt="Mine"
                  draggable={false}
                  className="w-full h-full object-cover select-none opacity-85 brightness-90"
                />
                <div className="absolute inset-0 bg-red-950/25 pointer-events-none" />
              </>
            )}
          </div>
        </motion.div>
      </motion.button>

      {/* FLOATING STEP MULTIPLIER BADGE RISING OUT OF UNCOVERED GEM */}
      <AnimatePresence>
        {isGem && popMultiplier != null && (
          <div
            key={`pop-${roundSeq}-${index}-${popMultiplier}`}
            className="absolute inset-0 pointer-events-none z-40 overflow-visible flex items-center justify-center"
          >
            <motion.div
              initial={{ y: 6, scale: 0.55, opacity: 0 }}
              animate={{ y: -32, scale: 1.04, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 0.95, times: [0, 0.18, 0.72, 1], ease: "easeOut" }}
              className="px-2 py-0.5 rounded-full bg-[#062417]/96 border border-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.85)] text-[10px] sm:text-xs font-black font-mono text-emerald-100 whitespace-nowrap"
            >
              x{popMultiplier.toFixed(2)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MineTile;
