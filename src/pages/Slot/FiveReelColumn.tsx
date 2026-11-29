import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

export interface ReelCellItem {
  sym: string;
  mult?: number;
  tier?: "coin" | "mini" | "major";
}

interface FiveReelColumnProps {
  columnIndex: number; // 0..4
  targetCells: [ReelCellItem, ReelCellItem, ReelCellItem];
  spinId: number;
  resultReady: boolean;
  stopDelayMs: number;
  turbo: boolean;
  slamStopSeq: number;
  anticipation: boolean;
  expandedWild?: boolean;
  winningRows: Set<number>;
  hasAnyWin: boolean;
  cellHeight: number;
  randomCell: () => ReelCellItem;
  renderCell: (cell: ReelCellItem, ctx: { isLanded: boolean; isWin: boolean; isDimmed: boolean; row: number }) => React.ReactNode;
  onReelStopped: (colIndex: number) => void;
}

const FILLER_COUNT = 14;
const STRIP_LEN = 1 + 3 + FILLER_COUNT + 3; // 21 cells

type ReelPhase = "idle" | "kickback" | "cruise" | "brake";

function easeOutBackReel(t: number): number {
  const c1 = 0.82;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Auto-hibernating 60fps physical spinning cylinder reel for AAA 5x3 slot machines.
 * Zero React re-renders during cruise & mechanical bounce slam; sleeps at 0% CPU when idle.
 */
const FiveReelColumn: React.FC<FiveReelColumnProps> = ({
  columnIndex,
  targetCells,
  spinId,
  resultReady,
  stopDelayMs,
  turbo,
  slamStopSeq,
  anticipation,
  expandedWild = false,
  winningRows,
  hasAnyWin,
  cellHeight,
  randomCell,
  renderCell,
  onReelStopped,
}) => {
  const restTopY = -cellHeight;
  const restBottomY = -(STRIP_LEN - 3) * cellHeight;

  const buildStrip = useCallback(
    (topThree: [ReelCellItem, ReelCellItem, ReelCellItem], bottomThree: [ReelCellItem, ReelCellItem, ReelCellItem]) => {
      const arr: ReelCellItem[] = [randomCell(), topThree[0], topThree[1], topThree[2]];
      for (let i = 0; i < FILLER_COUNT; i++) arr.push(randomCell());
      arr.push(bottomThree[0], bottomThree[1], bottomThree[2]);
      return arr;
    },
    [randomCell]
  );

  const [strip, setStrip] = useState<ReelCellItem[]>(() => buildStrip(targetCells, targetCells));
  const [justLanded, setJustLanded] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const phaseRef = useRef<ReelPhase>("idle");
  const posYRef = useRef<number>(restTopY);
  const phaseStartRef = useRef<number>(0);
  const resultReadyAtRef = useRef<number | null>(null);
  const stopDelayRef = useRef<number>(stopDelayMs);
  const turboRef = useRef<boolean>(turbo);
  const targetRef = useRef<[ReelCellItem, ReelCellItem, ReelCellItem]>(targetCells);
  const displayedRef = useRef<[ReelCellItem, ReelCellItem, ReelCellItem]>(targetCells);
  const brakeDistRef = useRef<number>(5 * cellHeight);
  const brakeDurRef = useRef<number>(340);
  const slamTriggeredRef = useRef<boolean>(false);
  const stopFiredRef = useRef<boolean>(false);
  const onStoppedRef = useRef(onReelStopped);
  const prevSpinIdRef = useRef<number>(spinId);
  const prevSlamSeqRef = useRef<number>(slamStopSeq);
  const cellHeightRef = useRef<number>(cellHeight);

  onStoppedRef.current = onReelStopped;
  stopDelayRef.current = stopDelayMs;
  turboRef.current = turbo;
  targetRef.current = targetCells;
  cellHeightRef.current = cellHeight;

  useEffect(() => {
    if (resultReady) {
      if (resultReadyAtRef.current === null && phaseRef.current !== "idle") {
        resultReadyAtRef.current = performance.now();
      }
      setStrip((prev) => {
        const next = prev.slice();
        next[1] = targetCells[0];
        next[2] = targetCells[1];
        next[3] = targetCells[2];
        return next;
      });
    }
  }, [resultReady, targetCells]);

  const ensureLoopRunning = useCallback(() => {
    if (rafIdRef.current !== 0) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const phase = phaseRef.current;
      const el = trackRef.current;
      const ch = cellHeightRef.current;
      const topY = -ch;
      const botY = -(STRIP_LEN - 3) * ch;
      const span = FILLER_COUNT * ch;

      if (phase === "idle") {
        rafIdRef.current = 0;
        return;
      }

      if (el) {
        if (phase === "kickback") {
          const elapsed = now - phaseStartRef.current;
          if (elapsed < 0) {
            el.style.transform = `translate3d(0, ${botY}px, 0)`;
          } else {
            const kickDur = turboRef.current ? 48 : 85;
            const p = Math.min(1, elapsed / kickDur);
            const recoil = Math.sin(p * Math.PI) * -12;
            posYRef.current = botY + recoil;
            el.style.transform = `translate3d(0, ${posYRef.current.toFixed(1)}px, 0)`;
            if (p >= 1) {
              phaseRef.current = "cruise";
              phaseStartRef.current = now;
            }
          }
        } else if (phase === "cruise") {
          const speed = (turboRef.current ? 28 : 22) * ch;
          posYRef.current += speed * dt;
          const readyAt = resultReadyAtRef.current;
          const canBrake =
            readyAt !== null && (slamTriggeredRef.current || now - readyAt >= stopDelayRef.current);

          if (canBrake) {
            const runwayCells = slamTriggeredRef.current || turboRef.current ? 3.5 : 5.5;
            brakeDistRef.current = runwayCells * ch;
            brakeDurRef.current = slamTriggeredRef.current ? 170 : turboRef.current ? 210 : 340;
            posYRef.current = topY - brakeDistRef.current;
            phaseRef.current = "brake";
            phaseStartRef.current = now;
          } else if (posYRef.current > topY - 3.2 * ch) {
            posYRef.current -= span;
          }
          el.style.transform = `translate3d(0, ${posYRef.current.toFixed(1)}px, 0)`;
        } else if (phase === "brake") {
          const elapsed = now - phaseStartRef.current;
          const p = Math.min(1, elapsed / brakeDurRef.current);
          const eased = easeOutBackReel(p);
          posYRef.current = topY - brakeDistRef.current * (1 - eased);
          el.style.transform = `translate3d(0, ${posYRef.current.toFixed(1)}px, 0)`;

          if (!stopFiredRef.current && p >= 0.68) {
            stopFiredRef.current = true;
            displayedRef.current = [targetRef.current[0], targetRef.current[1], targetRef.current[2]];
            setJustLanded(true);
            onStoppedRef.current(columnIndex);
          }

          if (p >= 1) {
            posYRef.current = topY;
            el.style.transform = `translate3d(0, ${topY}px, 0)`;
            phaseRef.current = "idle";
            if (!stopFiredRef.current) {
              stopFiredRef.current = true;
              displayedRef.current = [targetRef.current[0], targetRef.current[1], targetRef.current[2]];
              setJustLanded(true);
              onStoppedRef.current(columnIndex);
            }
            rafIdRef.current = 0;
            return;
          }
        }
      }
      rafIdRef.current = requestAnimationFrame(step);
    };

    rafIdRef.current = requestAnimationFrame(step);
  }, [columnIndex]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (spinId === prevSpinIdRef.current) return;
    prevSpinIdRef.current = spinId;

    const nextStrip = buildStrip(targetRef.current, displayedRef.current);
    setStrip(nextStrip);
    posYRef.current = restBottomY;
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(0, ${restBottomY}px, 0)`;
    }

    phaseRef.current = "kickback";
    phaseStartRef.current = performance.now() + columnIndex * (turboRef.current ? 24 : 52);
    resultReadyAtRef.current = resultReady ? performance.now() : null;
    slamTriggeredRef.current = false;
    stopFiredRef.current = false;
    setJustLanded(false);
    ensureLoopRunning();
  }, [spinId, columnIndex, resultReady, buildStrip, restBottomY, ensureLoopRunning]);

  useEffect(() => {
    if (slamStopSeq === prevSlamSeqRef.current) return;
    prevSlamSeqRef.current = slamStopSeq;
    if (phaseRef.current === "kickback" || phaseRef.current === "cruise") {
      slamTriggeredRef.current = true;
    }
  }, [slamStopSeq]);

  // Keep resting frame aligned if viewport cellHeight changes on resize
  useEffect(() => {
    if (trackRef.current && phaseRef.current === "idle") {
      posYRef.current = restTopY;
      trackRef.current.style.transform = `translate3d(0, ${restTopY}px, 0)`;
    }
  }, [restTopY]);

  useEffect(() => {
    if (!justLanded) return;
    const t = setTimeout(() => setJustLanded(false), 320);
    return () => clearTimeout(t);
  }, [justLanded]);

  return (
    <div
      style={{ height: `${cellHeight * 3}px` }}
      className="w-full overflow-hidden relative flex justify-center select-none"
    >
      {/* Dramatic Golden Anticipation Energy Beam on Scatter/Coin Tease */}
      {anticipation && (
        <div
          className="slot-anticipation-beam absolute inset-0 z-20 pointer-events-none"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,215,0,0.34) 0%, rgba(255,140,0,0.08) 50%, rgba(255,215,0,0.34) 100%)",
            boxShadow:
              "inset 0 0 22px rgba(255,200,50,0.9), inset 0 0 6px rgba(255,250,200,0.85)",
          }}
        />
      )}

      {/* Golden slam impact flash */}
      {justLanded && (
        <motion.div
          initial={{ opacity: 0.65 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="absolute inset-0 z-20 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, rgba(255,233,168,0.45) 0%, rgba(212,175,55,0.10) 58%, transparent 100%)",
          }}
        />
      )}

      {/* Full-Reel Expanding Golden Eagle Wild Banner (Video 5x3) */}
      {expandedWild && (
        <motion.div
          initial={{ scaleY: 0.25, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 0.34, ease: "easeOut" }}
          className="absolute inset-1 z-20 rounded-xl border-2 border-[#fff3b0] overflow-hidden shadow-[0_0_26px_rgba(255,215,0,0.75)] pointer-events-none flex flex-col items-center justify-between py-2 bg-gradient-to-b from-[#4f3406] via-[#261703] to-[#4f3406]"
        >
          <span className="px-2 py-0.5 rounded bg-gradient-to-r from-[#b8901f] via-[#ffe9a8] to-[#b8901f] text-[#1a1204] text-[8px] sm:text-[9px] font-black uppercase tracking-[0.2em] shadow">
            EXPAND
          </span>
          <img
            src="/images/slot/wild.webp"
            alt="Expanding Wild"
            decoding="async"
            className="w-[82%] aspect-square object-cover rounded-xl border-2 border-[#ffd966] shadow-[0_0_20px_rgba(255,215,0,0.6)]"
          />
          <span className="px-2 py-0.5 rounded bg-gradient-to-r from-[#b8901f] via-[#ffe9a8] to-[#b8901f] text-[#1a1204] text-[8px] sm:text-[9px] font-black uppercase tracking-[0.2em] shadow">
            WILD ×3
          </span>
          <div
            className="slot-wild-sheen absolute inset-y-0 -left-1/2 w-1/2 pointer-events-none"
            style={{
              background: "linear-gradient(90deg, transparent, rgba(255,248,200,0.55), transparent)",
            }}
          />
        </motion.div>
      )}

      {/* Physical vertical reel strip */}
      <div ref={trackRef} className="will-change-transform w-full">
        {strip.map((cell, idx) => {
          const isLanded = idx >= 1 && idx <= 3;
          const row = idx - 1;
          const isWin = isLanded && hasAnyWin && winningRows.has(row);
          const isDimmed = isLanded && hasAnyWin && !isWin;
          return (
            <div
              key={idx}
              style={{ height: `${cellHeight}px` }}
              className="w-full p-1 sm:p-1.5 flex items-center justify-center relative"
            >
              <motion.div
                className="relative w-full h-full"
                animate={
                  isWin
                    ? { scale: [1, 1.08, 1.02, 1.07, 1], opacity: 1 }
                    : { scale: isDimmed ? 0.92 : 1, opacity: isDimmed ? 0.45 : 1 }
                }
                transition={
                  isWin
                    ? { duration: 1.0, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.22 }
                }
              >
                {renderCell(cell, { isLanded, isWin, isDimmed, row })}
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default FiveReelColumn;
