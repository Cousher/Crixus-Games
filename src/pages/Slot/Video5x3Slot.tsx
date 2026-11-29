import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaBolt,
  FaCheck,
  FaCoins,
  FaCopy,
  FaPlay,
  FaShieldAlt,
  FaStop,
  FaTrophy,
} from "react-icons/fa";
import UserContext from "../../UserContext";
import Monetary from "../../components/Monetary";
import ShareWinButton from "../../components/ShareWinButton";
import BigWinAlert from "./BigWinAlert";
import FiveReelColumn, { ReelCellItem } from "./FiveReelColumn";
import SlotCanvasFX, { SlotCanvasFXHandle } from "./SlotCanvasFX";
import { spinSlotMachine } from "../../services/games/GamesServices";
import { translateApiMessage } from "../../services/apiMessageI18n";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";

const SENATE_BG = "/images/slot/eagle_senate_bg.webp";
const BET_PRESETS = [10, 25, 50, 100, 250, 500, 1000];
const AUTO_OPTIONS = [10, 25, 50];

// Mirror of backend 20 paylines (row index 0..2 per column 0..4) for SVG laser overlay
const PAYLINE_ROWS: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 2, 2, 2, 0],
];

const SYM_ART: Record<string, { img: string; labelEs: string; labelEn: string; border: string; pay5?: number }> = {
  wild: { img: "/images/slot/wild.webp", labelEs: "León Wild", labelEn: "Lion Wild", border: "border-[#fff2b2]", pay5: 26 },
  caesar: { img: "/images/slot/crown.webp", labelEs: "Corona César", labelEn: "Caesar Crown", border: "border-[#ffd966]/75", pay5: 14 },
  helm: { img: "/images/slot/hakkero.webp", labelEs: "Yelmo", labelEn: "Helm", border: "border-amber-400/65", pay5: 7.5 },
  gladius: { img: "/images/slot/yin.webp", labelEs: "Gladius", labelEn: "Gladius", border: "border-orange-400/60", pay5: 4.9 },
  shield: { img: "/images/slot/chalice.webp", labelEs: "Cáliz", labelEn: "Chalice", border: "border-yellow-400/60", pay5: 3.25 },
  emerald: { img: "/images/slot/lily.webp", labelEs: "Esmeralda", labelEn: "Emerald", border: "border-emerald-400/60", pay5: 2.05 },
  sapphire: { img: "/images/slot/shangai.webp", labelEs: "Zafiro", labelEn: "Sapphire", border: "border-sky-400/60", pay5: 1.48 },
  ruby: { img: "/images/slot/red.webp", labelEs: "Rubí", labelEn: "Ruby", border: "border-red-400/60", pay5: 1.06 },
  scatter: { img: "/images/slot/jupiter_scatter.webp", labelEs: "Águila Scatter", labelEn: "Eagle Scatter", border: "border-purple-300" },
};

const POOL_KEYS = Object.keys(SYM_ART);
const randomVideoCell = (): ReelCellItem => ({
  sym: POOL_KEYS[Math.floor(Math.random() * POOL_KEYS.length)],
});

const INITIAL_VIDEO_GRID = [
  "caesar", "helm", "wild", "gladius", "caesar",
  "emerald", "shield", "wild", "sapphire", "ruby",
  "ruby", "scatter", "wild", "emerald", "helm",
];

function useResponsiveCellHeight() {
  const [h, setH] = useState<number>(() =>
    typeof window !== "undefined" ? (window.innerWidth < 460 ? 72 : window.innerWidth < 768 ? 86 : 102) : 96
  );
  useEffect(() => {
    const update = () => {
      setH(window.innerWidth < 460 ? 72 : window.innerWidth < 768 ? 86 : 102);
    };
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);
  return h;
}

const Video5x3Slot = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow, toogleUserData } = useContext(UserContext);
  const cellHeight = useResponsiveCellHeight();

  const [bet, setBet] = useState<number>(50);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [resultReady, setResultReady] = useState<boolean>(true);
  const [spinId, setSpinId] = useState<number>(0);
  const [slamStopSeq, setSlamStopSeq] = useState<number>(0);
  const [grid, setGrid] = useState<string[]>(INITIAL_VIDEO_GRID);
  const [expandedCols, setExpandedCols] = useState<number[]>([]);
  const [winLines, setWinLines] = useState<{ lineNumber: number; mult: number; cells: number[] }[]>([]);
  const [anticipationCols, setAnticipationCols] = useState<Set<number>>(new Set());
  const [runningWin, setRunningWin] = useState<number>(0);
  const [freeSpinState, setFreeSpinState] = useState<{ current: number; total: number } | null>(null);
  const [introSplash, setIntroSplash] = useState<string | null>(null);
  const [bigWinModal, setBigWinModal] = useState<{ payout: number; bet: number } | null>(null);
  const [lastOutcome, setLastOutcome] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [autoRemaining, setAutoRemaining] = useState<number>(0);
  const [autoMenuOpen, setAutoMenuOpen] = useState<boolean>(false);
  const [sessionStats, setSessionStats] = useState({ spins: 0, net: 0, bestMult: 0 });

  const fxRef = useRef<SlotCanvasFXHandle | null>(null);
  const cabinetRef = useRef<HTMLDivElement | null>(null);
  const resolveReelWaitRef = useRef<(() => void) | null>(null);
  const stoppedColsRef = useRef<Set<number>>(new Set());
  const pendingScatterTeaseRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const userDataRef = useRef(userData);
  userDataRef.current = userData;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const winningRowsByCol = useMemo(() => {
    const sets = [new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>()];
    for (const l of winLines) {
      for (const idx of l.cells) {
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        sets[col].add(row);
      }
    }
    return sets;
  }, [winLines]);

  const stopDelays = useMemo<[number, number, number, number, number]>(() => {
    if (turbo) return [70, 130, 190, 250, 310];
    return [140, 320, 500, anticipationCols.has(3) ? 1050 : 680, anticipationCols.has(4) ? 1500 : 860];
  }, [turbo, anticipationCols]);

  const handleReelStopped = useCallback((colIdx: number) => {
    stoppedColsRef.current.add(colIdx);
    sound.play("reelStop");

    // Check if first 3 reels already contain 2+ Scatters -> dramatic tease on reels 4 & 5!
    if (colIdx === 2 && pendingScatterTeaseRef.current >= 2) {
      sound.play("anticipation");
      setAnticipationCols(new Set([3, 4]));
    }

    if (stoppedColsRef.current.size >= 5) {
      setAnticipationCols(new Set());
      if (resolveReelWaitRef.current) {
        const fn = resolveReelWaitRef.current;
        resolveReelWaitRef.current = null;
        fn();
      }
    }
  }, []);

  const runPhysicalReelSpin = (nextRawGrid: string[], nextEvalGrid: string[], nextExpanded: number[]) => {
    return new Promise<void>((resolve) => {
      stoppedColsRef.current = new Set();
      resolveReelWaitRef.current = resolve;

      // Count scatters in columns 0..2 for anticipation tease
      let earlyScatters = 0;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          if (nextRawGrid[r * 5 + c] === "scatter") earlyScatters++;
        }
      }
      pendingScatterTeaseRef.current = earlyScatters;

      setExpandedCols([]);
      setWinLines([]);
      setAnticipationCols(new Set());
      setGrid(nextRawGrid);
      setResultReady(true);
      setSpinId((id) => id + 1);

      // Once landed, animate expanding golden eagle wilds & swap grid
      const origResolve = resolve;
      resolveReelWaitRef.current = () => {
        if (nextExpanded.length > 0) {
          setGrid(nextEvalGrid);
          setExpandedCols(nextExpanded);
          sound.play("wildLand");
          const cab = cabinetRef.current;
          if (cab) {
            for (const col of nextExpanded) {
              fxRef.current?.coinImpact(
                ((col + 0.5) / 5) * cab.clientWidth,
                cab.clientHeight * 0.5,
                "#ffd966",
                true
              );
            }
          }
        }
        origResolve();
      };
    });
  };

  const handleSpinOrSlam = useCallback(async () => {
    if (spinning) {
      if (resultReady) setSlamStopSeq((s) => s + 1);
      return;
    }
    if (!isLogged) {
      setAutoRemaining(0);
      toogleUserFlow(true);
      return;
    }
    const cleanBet = Math.max(1, Math.min(50000, Math.floor(bet)));
    const curUser = userDataRef.current;
    if (curUser && cleanBet > Number(curUser.walletBalance ?? 0)) {
      setAutoRemaining(0);
      toast.error(es ? "Saldo insuficiente" : "Insufficient balance", { theme: "dark" });
      return;
    }

    setSpinning(true);
    setBigWinModal(null);
    setRunningWin(0);
    setWinLines([]);
    setExpandedCols([]);
    setFreeSpinState(null);
    setResultReady(false);
    setSpinId((id) => id + 1);
    stoppedColsRef.current = new Set();
    sound.play("spin");

    if (curUser) {
      toogleUserData({
        ...curUser,
        walletBalance: Math.max(0, Number(curUser.walletBalance) - cleanBet),
      });
    }

    try {
      const res = await spinSlotMachine("video5x3", cleanBet);
      if (!mountedRef.current) return;
      setLastOutcome(res);

      // Feed server outcome into currently spinning physical drums
      let earlyScatters = 0;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          if (res.baseSpin.rawGrid[r * 5 + c] === "scatter") earlyScatters++;
        }
      }
      pendingScatterTeaseRef.current = earlyScatters;

      await new Promise<void>((resolve) => {
        resolveReelWaitRef.current = resolve;
        setGrid(res.baseSpin.rawGrid);
        setResultReady(true);
      });
      if (!mountedRef.current) return;

      if ((res.baseSpin.expandedCols || []).length > 0) {
        setGrid(res.baseSpin.evalGrid);
        setExpandedCols(res.baseSpin.expandedCols);
        sound.play("wildLand");
        const cab = cabinetRef.current;
        if (cab) {
          for (const col of res.baseSpin.expandedCols) {
            fxRef.current?.coinImpact(((col + 0.5) / 5) * cab.clientWidth, cab.clientHeight * 0.5, "#ffd966", true);
          }
        }
        await sleep(turbo ? 240 : 420);
      }

      setWinLines(res.baseSpin.winLines || []);
      let accum = res.baseSpin.totalSpinMult * cleanBet;
      setRunningWin(Math.floor(accum * 100) / 100);
      if (accum > 0) sound.play("gem", 2);

      // Free Spins x2 Sequence!
      if (res.triggeredFreeSpins && res.freeSpins.length > 0 && mountedRef.current) {
        setAutoRemaining(0);
        sound.play("bonus");
        fxRef.current?.celebrationBurst("#ffd966", 1.3);
        setIntroSplash(
          es
            ? `🦅 ¡${res.freeSpins.length} GIROS GRATIS ×2!`
            : `🦅 ${res.freeSpins.length} FREE SPINS ×2!`
        );
        await sleep(turbo ? 700 : 1350);
        setIntroSplash(null);

        for (const fs of res.freeSpins) {
          if (!mountedRef.current) break;
          setFreeSpinState({ current: fs.spinNumber, total: res.freeSpins.length });
          await runPhysicalReelSpin(fs.rawGrid, fs.evalGrid, fs.expandedCols || []);
          if (!mountedRef.current) break;
          setWinLines(fs.winLines || []);
          accum += fs.payout;
          setRunningWin(Math.floor(accum * 100) / 100);
          if (fs.payout > 0) sound.play("gemCombo", Math.min(8, fs.spinNumber));
          await sleep(turbo ? 320 : 620);
        }
      }

      if (!mountedRef.current) return;
      setRunningWin(res.totalPayout);
      setSessionStats((prev) => ({
        spins: prev.spins + 1,
        net: Math.round((prev.net + (res.totalPayout - cleanBet)) * 100) / 100,
        bestMult: Math.max(prev.bestMult, res.totalMultiplier),
      }));

      const latestUser = userDataRef.current;
      if (latestUser) {
        toogleUserData({
          ...latestUser,
          walletBalance: res.walletBalance,
          xp: res.xp,
          level: res.level,
        });
      }

      if (res.totalPayout > 0) {
        if (res.totalMultiplier >= 8 || res.triggeredFreeSpins) {
          setAutoRemaining(0);
          sound.play("bigWin");
          coinRainEmitter.trigger(75);
          setBigWinModal({ payout: res.totalPayout, bet: cleanBet });
        } else if (res.totalMultiplier >= 2) {
          sound.play("win");
          coinRainEmitter.trigger(28);
        } else {
          sound.play("coins");
        }
      }
    } catch (err: any) {
      setAutoRemaining(0);
      setResultReady(true);
      toast.error(translateApiMessage(err?.response?.data?.message || err?.message, i18n.language) || "Error", {
        theme: "dark",
      });
    } finally {
      if (mountedRef.current) setSpinning(false);
    }
  }, [spinning, resultReady, isLogged, bet, turbo, es, i18n.language, toogleUserFlow, toogleUserData]);

  // Autoplay loop
  useEffect(() => {
    if (autoRemaining <= 0 || spinning || bigWinModal) return;
    const id = setTimeout(() => {
      setAutoRemaining((n) => Math.max(0, n - 1));
      handleSpinOrSlam();
    }, turbo ? 360 : 760);
    return () => clearTimeout(id);
  }, [autoRemaining, spinning, bigWinModal, turbo, handleSpinOrSlam]);

  // Spacebar spin / slam-stop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      e.preventDefault();
      if (!bigWinModal) handleSpinOrSlam();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bigWinModal, handleSpinOrSlam]);

  const copyVal = (k: string, v: string) => {
    navigator.clipboard?.writeText(v).then(() => {
      setCopiedKey(k);
      setTimeout(() => setCopiedKey(null), 1400);
    });
  };

  const renderVideoCell = useCallback(
    (cell: ReelCellItem, ctx: { isWin: boolean; isLanded: boolean }) => {
      const spec = SYM_ART[cell.sym] || SYM_ART.ruby;
      return (
        <div
          className={`relative w-full h-full rounded-xl overflow-hidden border-2 bg-[#0d0906] ${
            ctx.isWin
              ? "border-[#fff5b8] ring-2 ring-[#ffd966] shadow-[0_0_20px_rgba(255,215,0,0.8)]"
              : spec.border
          }`}
        >
          <img
            src={spec.img}
            alt={es ? spec.labelEs : spec.labelEn}
            decoding="async"
            draggable={false}
            className="w-full h-full object-cover select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.10] via-transparent to-black/35 pointer-events-none" />
          {cell.sym === "wild" && ctx.isLanded && (
            <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[7px] sm:text-[8px] font-black uppercase bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] text-[#1a1204] rounded py-[1px]">
              WILD
            </span>
          )}
          {cell.sym === "scatter" && ctx.isLanded && (
            <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[7px] sm:text-[8px] font-black uppercase bg-purple-700/95 text-white rounded py-[1px] border border-purple-300">
              SCATTER
            </span>
          )}
        </div>
      );
    },
    [es]
  );

  const hasAnyWin = !spinning && winLines.length > 0;

  return (
    <div className="relative w-full max-w-[1200px] mx-auto rounded-[1.85rem] border-2 border-[#d4af37]/55 bg-[#0c0907] shadow-[0_28px_75px_rgba(0,0,0,0.95)] overflow-hidden">
      {bigWinModal && (
        <BigWinAlert
          value={bigWinModal.payout}
          betAmount={bigWinModal.bet}
          gameName={es ? "Águila de Roma 5×3" : "Eagle of Rome 5×3"}
          emblemImg="/images/slot/wild.webp"
          onClose={() => setBigWinModal(null)}
        />
      )}

      {/* Bespoke Roman Senate Backdrop */}
      <img
        src={SENATE_BG}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-46 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: freeSpinState
            ? "radial-gradient(60% 55% at 50% 25%, rgba(220,38,38,0.22), transparent 68%), linear-gradient(180deg, rgba(20,8,8,0.48) 0%, rgba(10,7,6,0.95) 100%)"
            : "radial-gradient(60% 55% at 50% 25%, rgba(212,175,55,0.16), transparent 68%), linear-gradient(180deg, rgba(12,9,7,0.48) 0%, rgba(10,8,6,0.95) 100%)",
        }}
      />

      {/* Flanking Pure-Radial Braziers */}
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute left-[2%] top-[44%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.34) 0%, rgba(212,175,55,0.12) 48%, transparent 72%)",
        }}
      />
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute right-[2%] top-[44%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.34) 0%, rgba(212,175,55,0.12) 48%, transparent 72%)",
        }}
      />

      {/* Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/30 bg-[#14100b]/92 md:backdrop-blur-md">
        <div className="flex items-center gap-3">
          <img
            src="/images/slot/crown.webp"
            alt="Eagle of Rome"
            width={44}
            height={44}
            decoding="async"
            className="w-11 h-11 rounded-xl border-2 border-[#ffd966]/75 shadow-[0_0_16px_rgba(212,175,55,0.45)] object-cover shrink-0"
          />
          <div>
            <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text leading-tight">
              {es ? "Águila de Roma · Video 5×3" : "Eagle of Rome · 5×3 Video"}
            </h2>
            <p className="text-[11px] text-[#c8bba0] font-semibold">
              {es
                ? "20 líneas láser · Wilds expandibles (carretes 2–4) · 3+ Scatters = Giros Gratis ×2"
                : "20 laser paylines · Expanding Wilds (reels 2–4) · 3+ Scatters = 2× Free Spins"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {sessionStats.spins > 0 && (
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1 rounded-xl bg-[#0e0b08] border border-[#d4af37]/25 text-[11px] font-mono">
              <span className="text-[#9b8d6f]">{sessionStats.spins}G</span>
              <span className="text-[#ffd966]">Max {sessionStats.bestMult.toFixed(1)}×</span>
              <span className={sessionStats.net >= 0 ? "text-emerald-400" : "text-rose-400"}>
                {sessionStats.net >= 0 ? "+" : ""}${Math.floor(sessionStats.net)}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setTurbo((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer ${
              turbo
                ? "bg-[#d4af37]/25 border-[#ffd966] text-[#ffe9a8]"
                : "bg-[#1a140d] border-[#d4af37]/30 text-[#b9a77a]"
            }`}
          >
            <FaBolt className={turbo ? "text-[#ffd966]" : ""} />
            Turbo
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-6 items-start">
        <div className="lg:col-span-9 flex flex-col gap-3.5">
          {/* Ornate 5-Reel Golden Cabinet */}
          <div className="relative rounded-2xl border-2 border-[#d4af37]/75 bg-gradient-to-b from-[#2b1f0d] via-[#120d07] to-[#080604] shadow-[0_20px_55px_rgba(0,0,0,0.92)] overflow-hidden">
            {/* Chasing Golden Marquee Header */}
            <div className="flex items-center justify-between px-3 sm:px-5 py-2 border-b border-[#d4af37]/45 bg-gradient-to-r from-[#2c1e09] via-[#4c3511] to-[#2c1e09]">
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className="slot-marquee-bulb w-2 h-2 rounded-full bg-[#ffe9a8]"
                    style={{ animationDuration: spinning ? "0.42s" : "1.4s", animationDelay: `${i * 0.14}s` }}
                  />
                ))}
              </div>
              <span className="px-3 py-0.5 rounded-full bg-[#120d06] border border-[#d4af37]/60 text-[10px] font-black uppercase tracking-[0.22em] text-[#ffe9a8]">
                {freeSpinState
                  ? `🔥 FREE SPINS ×2 · ${freeSpinState.current}/${freeSpinState.total}`
                  : "XX · LINEAE · IMPERIUM"}
              </span>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className="slot-marquee-bulb w-2 h-2 rounded-full bg-[#ffe9a8]"
                    style={{ animationDuration: spinning ? "0.42s" : "1.4s", animationDelay: `${(4 - i) * 0.14}s` }}
                  />
                ))}
              </div>
            </div>

            {/* 5 Physical Spinning Drums + SVG Paylines + Canvas VFX */}
            <div ref={cabinetRef} className="relative bg-[#070504] px-1.5 sm:px-3 py-2">
              <SlotCanvasFX ref={fxRef} />

              <AnimatePresence>
                {introSplash && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.15 }}
                    className="absolute inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
                  >
                    <div className="rounded-3xl border-2 border-[#ffd966] bg-gradient-to-b from-[#4d1418] via-[#26090b] to-[#120506] px-7 py-5 text-center shadow-[0_0_60px_rgba(212,175,55,0.6)]">
                      <p className="text-xl sm:text-3xl font-black uppercase tracking-[0.14em] gold-text">
                        {introSplash}
                      </p>
                      <p className="text-xs sm:text-sm text-amber-200 font-bold mt-1">
                        {es ? "Todas las líneas pagan DOBLE + más Wilds" : "All lines pay DOUBLE + boosted Wilds"}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-5 relative">
                {[0, 1, 2, 3, 4].map((col) => {
                  const colCells: [ReelCellItem, ReelCellItem, ReelCellItem] = [
                    { sym: grid[0 * 5 + col] },
                    { sym: grid[1 * 5 + col] },
                    { sym: grid[2 * 5 + col] },
                  ];
                  return (
                    <div key={col} className="relative">
                      <FiveReelColumn
                        columnIndex={col}
                        targetCells={colCells}
                        spinId={spinId}
                        resultReady={resultReady}
                        stopDelayMs={stopDelays[col]}
                        turbo={turbo}
                        slamStopSeq={slamStopSeq}
                        anticipation={anticipationCols.has(col)}
                        expandedWild={!spinning && expandedCols.includes(col)}
                        winningRows={winningRowsByCol[col]}
                        hasAnyWin={hasAnyWin}
                        cellHeight={cellHeight}
                        randomCell={randomVideoCell}
                        renderCell={renderVideoCell}
                        onReelStopped={handleReelStopped}
                      />
                      {col !== 4 && (
                        <div className="absolute right-0 inset-y-0 w-[2px] bg-gradient-to-b from-[#2e2108] via-[#d4af37]/65 to-[#2e2108] pointer-events-none z-10" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Cylindrical Drum Top/Bottom Curvature Vignette */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-9 z-20"
                style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)" }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-9 z-20"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85), transparent)" }}
              />

              {/* Animated SVG Golden Laser Paylines Overlay */}
              {hasAnyWin && (
                <svg
                  viewBox="0 0 500 300"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full z-30"
                >
                  {winLines.slice(0, 6).map((line, i) => {
                    const rows = PAYLINE_ROWS[line.lineNumber - 1];
                    if (!rows) return null;
                    const pts = rows
                      .map((r, c) => `${c * 100 + 50},${r * 100 + 50}`)
                      .join(" ");
                    return (
                      <g key={`${line.lineNumber}-${i}`}>
                        <motion.polyline
                          points={pts}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="10"
                          strokeOpacity="0.38"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.35, delay: i * 0.05 }}
                        />
                        <motion.polyline
                          points={pts}
                          fill="none"
                          stroke="#fff5c0"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.35, delay: i * 0.05 }}
                        />
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>

          {/* Control Deck */}
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#14100b]/95 p-3.5 sm:p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {BET_PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={spinning}
                    onClick={() => {
                      sound.play("chip");
                      setBet(v);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border cursor-pointer ${
                      bet === v
                        ? "bg-gradient-to-b from-[#ffe28a] to-[#a67e1c] text-[#1a1204] border-[#fff5cc]"
                        : "bg-[#1d160e] text-[#d8ccb2] border-[#d4af37]/25"
                    }`}
                  >
                    ${v >= 1000 ? "1k" : v}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-[#9b8d6f] font-bold">
                    {es ? "Premio" : "Win"}
                  </p>
                  <p className={`font-mono font-black text-lg sm:text-xl ${runningWin > 0 ? "text-emerald-300" : "text-[#ffe9a8]"}`}>
                    <Monetary value={runningWin} />
                  </p>
                </div>
                {lastOutcome && !spinning && lastOutcome.totalMultiplier >= 3 && (
                  <ShareWinButton
                    gameName={es ? "Águila de Roma 5×3" : "Eagle of Rome 5×3"}
                    multiplier={lastOutcome.totalMultiplier}
                    payout={lastOutcome.totalPayout}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#d4af37]/15">
              <div className="relative flex items-center gap-2">
                {autoRemaining > 0 ? (
                  <button
                    type="button"
                    onClick={() => setAutoRemaining(0)}
                    className="h-11 px-4 rounded-xl bg-red-900/90 border border-red-400/60 text-white text-xs font-black uppercase inline-flex items-center gap-2 cursor-pointer"
                  >
                    <FaStop />
                    AUTO ({autoRemaining})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => setAutoMenuOpen((o) => !o)}
                    className="h-11 px-4 rounded-xl bg-[#1d160e] border border-[#d4af37]/35 hover:border-[#ffd966] text-[#ffe9a8] text-xs font-black uppercase inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FaPlay className="text-[10px]" />
                    Auto
                  </button>
                )}

                {autoMenuOpen && (
                  <div className="absolute bottom-13 left-0 z-40 rounded-xl bg-[#191209] border border-[#d4af37]/65 p-1.5 flex gap-1.5 shadow-2xl">
                    {AUTO_OPTIONS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          setAutoMenuOpen(false);
                          setAutoRemaining(cnt - 1);
                          handleSpinOrSlam();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#291e0f] hover:bg-[#d4af37] hover:text-[#1a1204] text-[#ffe9a8] font-mono text-xs font-black cursor-pointer"
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                )}

                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#a6906a] font-bold">
                  <FaCoins className="text-[#ffd966]" /> ${bet} · 20 {es ? "líneas" : "lines"}
                </span>
              </div>

              <button
                type="button"
                disabled={spinning && !resultReady}
                onClick={handleSpinOrSlam}
                className="cta-pulse h-12 px-8 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm disabled:opacity-55 disabled:animate-none cursor-pointer"
              >
                {spinning
                  ? es
                    ? "PARAR"
                    : "STOP"
                  : es
                  ? "GIRAR 20 LÍNEAS"
                  : "SPIN 20 LINES"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Paytable & Provably Fair */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#14100b]/95 p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ffe9a8] pb-2 border-b border-[#d4af37]/20">
              <FaTrophy className="text-[#ffd966]" />
              <span>{es ? "Pagos (5 en línea)" : "Pays (5-of-a-Kind)"}</span>
            </div>
            {["wild", "caesar", "helm", "gladius", "shield", "emerald", "sapphire", "ruby"].map((k) => {
              const s = SYM_ART[k];
              return (
                <div key={k} className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-white/5 last:border-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <img src={s.img} alt={s.labelEs} width={26} height={26} loading="lazy" decoding="async" className="w-6 h-6 rounded-md object-cover border border-[#d4af37]/40 shrink-0" />
                    <span className="font-bold text-[#e5dbc4] truncate">{es ? s.labelEs : s.labelEn}</span>
                  </div>
                  <span className="font-mono font-bold text-[#ffd966]">{s.pay5}×</span>
                </div>
              );
            })}
            <div className="mt-1 p-2.5 rounded-xl bg-amber-950/45 border border-[#d4af37]/35 text-[10px] text-[#ffe9a8] leading-relaxed">
              🦅{" "}
              {es
                ? "Los Wilds en los carretes 2, 3 y 4 se expanden cubriendo toda la columna. 3+ Águilas activan hasta 12 Giros Gratis ×2."
                : "Wilds on reels 2, 3 & 4 expand across the full column. 3+ Eagles award up to 12 Free Spins at 2×."}
            </div>
          </div>

          {lastOutcome?.provablyFair && (
            <div className="rounded-xl border border-[#362a18] bg-[#0e0b08]/95 p-3 flex flex-col gap-1.5 text-[10px]">
              <div className="flex items-center gap-1.5 text-[#d4af37] font-bold">
                <FaShieldAlt /> <span>Provably Fair SHA-256</span>
              </div>
              <button type="button" onClick={() => copyVal("h", lastOutcome.provablyFair.hash)} className="flex items-center justify-between font-mono text-[#a6906a] hover:text-[#ffe9a8]">
                <span>Hash: {lastOutcome.provablyFair.hash.slice(0, 14)}…</span>
                {copiedKey === "h" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
              </button>
              <button type="button" onClick={() => copyVal("s", lastOutcome.provablyFair.serverSeed)} className="flex items-center justify-between font-mono text-[#a6906a] hover:text-[#ffe9a8]">
                <span>Seed: {lastOutcome.provablyFair.serverSeed.slice(0, 12)}…</span>
                {copiedKey === "s" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Video5x3Slot;
