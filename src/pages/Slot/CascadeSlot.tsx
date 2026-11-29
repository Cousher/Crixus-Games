import { useCallback, useContext, useEffect, useRef, useState } from "react";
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
import SlotCanvasFX, { SlotCanvasFXHandle } from "./SlotCanvasFX";
import { spinSlotMachine } from "../../services/games/GamesServices";
import { translateApiMessage } from "../../services/apiMessageI18n";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";

const JUPITER_BG = "/images/slot/jupiter_temple_bg.webp";
const BET_PRESETS = [10, 25, 50, 100, 250, 500, 1000];
const AUTO_OPTIONS = [10, 25, 50];

interface CascadeCell {
  sym: string;
  mult?: number;
}

interface TumbleStep {
  grid: CascadeCell[];
  wins: { symbol: string; count: number; mult: number; indices: number[] }[];
  removedIndices: number[];
  stepMult: number;
}

interface CascadeSpinOutcome {
  baseSpin: {
    tumbles: TumbleStep[];
    baseSpinMult: number;
    orbValues: number[];
    orbSum: number;
    appliedMult: number;
    scatterCount: number;
    totalSpinMult: number;
  };
  triggeredFreeSpins: boolean;
  freeSpins: {
    spinNumber: number;
    tumbles: TumbleStep[];
    baseSpinMult: number;
    orbValues: number[];
    orbSum: number;
    appliedMult: number;
    runningGlobalMult: number;
    scatterCount: number;
    totalSpinMult: number;
    payout: number;
  }[];
  totalMultiplier: number;
  totalPayout: number;
  provablyFair: { hash: string; serverSeed: string; clientSeed: string };
  walletBalance: number;
  xp: number;
  level: number;
}

interface SymbolArt {
  labelEs: string;
  labelEn: string;
  img?: string;
  border: string;
  spark: string;
  pay8?: number;
  pay10?: number;
  pay12?: number;
}

const CASCADE_ART: Record<string, SymbolArt> = {
  crown: {
    labelEs: "Corona Imperial",
    labelEn: "Imperial Crown",
    img: "/images/slot/crown.webp",
    border: "border-[#ffd966]/75",
    spark: "#ffd966",
    pay8: 7.0,
    pay10: 17.5,
    pay12: 48.0,
  },
  hourglass: {
    labelEs: "Reloj de Júpiter",
    labelEn: "Jupiter Hourglass",
    img: "/images/slot/hourglass.webp",
    border: "border-purple-400/75",
    spark: "#c084fc",
    pay8: 4.1,
    pay10: 10.4,
    pay12: 29.0,
  },
  ring: {
    labelEs: "Anillo del César",
    labelEn: "Caesar Ring",
    img: "/images/slot/ring.webp",
    border: "border-rose-400/70",
    spark: "#fb7185",
    pay8: 2.8,
    pay10: 7.0,
    pay12: 18.5,
  },
  chalice: {
    labelEs: "Cáliz Dorado",
    labelEn: "Golden Chalice",
    img: "/images/slot/chalice.webp",
    border: "border-amber-400/70",
    spark: "#fbbf24",
    pay8: 1.92,
    pay10: 4.6,
    pay12: 11.5,
  },
  ruby: {
    labelEs: "Rubí",
    labelEn: "Ruby",
    img: "/images/slot/red.webp",
    border: "border-red-500/60",
    spark: "#f87171",
    pay8: 1.15,
    pay10: 2.9,
    pay12: 7.2,
  },
  emerald: {
    labelEs: "Esmeralda",
    labelEn: "Emerald",
    img: "/images/slot/lily.webp",
    border: "border-emerald-400/60",
    spark: "#34d399",
    pay8: 0.92,
    pay10: 2.3,
    pay12: 5.6,
  },
  sapphire: {
    labelEs: "Zafiro",
    labelEn: "Sapphire",
    img: "/images/slot/shangai.webp",
    border: "border-sky-400/60",
    spark: "#38bdf8",
    pay8: 0.75,
    pay10: 1.85,
    pay12: 4.35,
  },
  amethyst: {
    labelEs: "Amatista",
    labelEn: "Amethyst",
    img: "/images/slot/amethyst.webp",
    border: "border-fuchsia-400/60",
    spark: "#e879f9",
    pay8: 0.64,
    pay10: 1.55,
    pay12: 3.65,
  },
  topaz: {
    labelEs: "Topacio Solar",
    labelEn: "Sun Topaz",
    img: "/images/slot/topaz.webp",
    border: "border-yellow-400/60",
    spark: "#facc15",
    pay8: 0.52,
    pay10: 1.32,
    pay12: 3.0,
  },
  scatter: {
    labelEs: "Águila de Júpiter",
    labelEn: "Jupiter Eagle",
    img: "/images/slot/jupiter_scatter.webp",
    border: "border-[#fff2b2]",
    spark: "#fff3b0",
  },
  orb: {
    labelEs: "Orbe Relámpago",
    labelEn: "Lightning Orb",
    border: "border-[#ffd966]",
    spark: "#ffe9a8",
  },
};

const INITIAL_GRID: CascadeCell[] = [
  "crown", "ruby", "emerald", "sapphire", "chalice", "topaz",
  "amethyst", "hourglass", "ruby", "ring", "emerald", "crown",
  "sapphire", "chalice", "scatter", "orb", "topaz", "amethyst",
  "ring", "emerald", "crown", "ruby", "hourglass", "sapphire",
  "topaz", "amethyst", "chalice", "emerald", "ring", "ruby",
].map((sym) => (sym === "orb" ? { sym: "orb", mult: 25 } : { sym }));

const orbVisualStyle = (val: number) => {
  if (val >= 25) {
    return {
      bg: "from-[#fff6c4] via-[#f59e0b] to-[#b91c1c]",
      ring: "border-[#fff7d6] shadow-[0_0_24px_rgba(255,180,30,0.9)]",
      text: "text-[#1a0a02]",
      bolt: "#ffd966",
    };
  }
  if (val >= 8) {
    return {
      bg: "from-[#f5d0fe] via-[#a855f7] to-[#4c1d95]",
      ring: "border-fuchsia-200 shadow-[0_0_20px_rgba(192,132,252,0.85)]",
      text: "text-white",
      bolt: "#e879f9",
    };
  }
  return {
    bg: "from-[#bae6fd] via-[#2563eb] to-[#1e1b4b]",
    ring: "border-cyan-200 shadow-[0_0_16px_rgba(56,189,248,0.75)]",
    text: "text-white",
    bolt: "#38bdf8",
  };
};

const CascadeSlot = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow, toogleUserData } = useContext(UserContext);

  const [bet, setBet] = useState<number>(50);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [grid, setGrid] = useState<CascadeCell[]>(INITIAL_GRID);
  const [winningIndices, setWinningIndices] = useState<Set<number>>(new Set());
  const [activeOrbIndices, setActiveOrbIndices] = useState<Set<number>>(new Set());
  const [dropSeq, setDropSeq] = useState<number>(0);
  const [tumbleCombo, setTumbleCombo] = useState<number>(0);
  const [stepWinText, setStepWinText] = useState<string | null>(null);
  const [runningWin, setRunningWin] = useState<number>(0);
  const [activeOrbMult, setActiveOrbMult] = useState<number>(0);
  const [freeSpinBanner, setFreeSpinBanner] = useState<{
    current: number;
    total: number;
    globalMult: number;
  } | null>(null);
  const [introSplash, setIntroSplash] = useState<string | null>(null);
  const [thunderFlash, setThunderFlash] = useState<boolean>(false);
  const [shakeSeq, setShakeSeq] = useState<number>(0);
  const [bigWinModal, setBigWinModal] = useState<{ payout: number; bet: number } | null>(null);
  const [lastOutcome, setLastOutcome] = useState<CascadeSpinOutcome | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Autoplay & Session Telemetry
  const [autoRemaining, setAutoRemaining] = useState<number>(0);
  const [autoMenuOpen, setAutoMenuOpen] = useState<boolean>(false);
  const [sessionStats, setSessionStats] = useState({ spins: 0, net: 0, bestMult: 0 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<SlotCanvasFXHandle | null>(null);
  const winPillRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mountedRef = useRef<boolean>(true);
  const userDataRef = useRef(userData);
  userDataRef.current = userData;

  const clearTimers = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, []);

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const id = setTimeout(resolve, ms);
      timersRef.current.push(id);
    });

  const getCellCenter = (idx: number): [number, number] | null => {
    const stage = stageRef.current;
    const cell = cellRefs.current[idx];
    if (!stage || !cell) return null;
    const sr = stage.getBoundingClientRect();
    const cr = cell.getBoundingClientRect();
    return [cr.left - sr.left + cr.width / 2, cr.top - sr.top + cr.height / 2];
  };

  const getWinTargetCenter = (): [number, number] => {
    const stage = stageRef.current;
    const pill = winPillRef.current;
    if (stage && pill) {
      const sr = stage.getBoundingClientRect();
      const pr = pill.getBoundingClientRect();
      return [pr.left - sr.left + pr.width / 2, pr.top - sr.top + pr.height / 2];
    }
    return [stage ? stage.clientWidth / 2 : 240, 40];
  };

  const playTumbleSequence = async (
    tumbles: TumbleStep[],
    appliedMult: number,
    betVal: number,
    accumBaseWin: number,
    fast: boolean
  ) => {
    let winSoFar = accumBaseWin;
    let spinBaseWin = 0;

    for (let i = 0; i < tumbles.length; i++) {
      if (!mountedRef.current) return winSoFar;
      const step = tumbles[i];
      setGrid(step.grid);
      setWinningIndices(new Set());
      setActiveOrbIndices(new Set());
      setDropSeq((s) => s + 1);
      sound.play("reelStop");
      await sleep(fast ? 170 : 340);

      if (step.wins.length > 0) {
        setTumbleCombo(i + 1);
        setWinningIndices(new Set(step.removedIndices));
        const stepPayout = step.stepMult * betVal;
        spinBaseWin += stepPayout;
        winSoFar = accumBaseWin + spinBaseWin;
        setRunningWin(Math.floor(winSoFar * 100) / 100);
        setStepWinText(`+${step.stepMult.toFixed(2)}× ($${Math.floor(stepPayout)})`);
        sound.play("gemCombo", Math.min(8, i + 1));

        // Shatter every winning cluster cell with colored crystalline shards on Canvas
        const colorByIdx = new Map<number, string>();
        for (const w of step.wins) {
          const spark = CASCADE_ART[w.symbol]?.spark || "#ffd966";
          for (const idx of w.indices) colorByIdx.set(idx, spark);
        }
        await sleep(fast ? 210 : 390);
        if (!mountedRef.current) return winSoFar;

        for (const idx of step.removedIndices) {
          const pos = getCellCenter(idx);
          if (pos) fxRef.current?.shatterCell(pos[0], pos[1], colorByIdx.get(idx) || "#ffd966");
        }
        await sleep(fast ? 150 : 280);
      }
    }

    // Strike Jupiter Lightning Bolts from every visible Multiplier Orb straight into the Win Totem!
    if (spinBaseWin > 0 && appliedMult > 1) {
      const finalGrid = tumbles[tumbles.length - 1]?.grid || [];
      const orbIndices: number[] = [];
      finalGrid.forEach((c, idx) => {
        if (c.sym === "orb" && c.mult) orbIndices.push(idx);
      });

      const [tx, ty] = getWinTargetCenter();
      setActiveOrbIndices(new Set(orbIndices));
      setThunderFlash(true);
      setShakeSeq((s) => s + 1);
      sound.play("thunder");

      for (const idx of orbIndices) {
        const pos = getCellCenter(idx);
        const val = finalGrid[idx]?.mult || 2;
        if (pos) {
          fxRef.current?.lightningArc(pos[0], pos[1], tx, ty, orbVisualStyle(val).bolt);
        }
      }
      if (orbIndices.length === 0) {
        fxRef.current?.celebrationBurst("#ffd966", 0.7);
      }

      setActiveOrbMult(appliedMult);
      winSoFar = accumBaseWin + spinBaseWin * appliedMult;
      setRunningWin(Math.floor(winSoFar * 100) / 100);
      setStepWinText(`⚡ ×${appliedMult} → $${Math.floor(spinBaseWin * appliedMult)}`);
      await sleep(fast ? 380 : 720);
      setThunderFlash(false);
    }

    setWinningIndices(new Set());
    setActiveOrbIndices(new Set());
    return winSoFar;
  };

  const handleSpin = useCallback(async () => {
    if (spinning) return;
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

    clearTimers();
    setSpinning(true);
    setBigWinModal(null);
    setRunningWin(0);
    setTumbleCombo(0);
    setStepWinText(null);
    setActiveOrbMult(0);
    setFreeSpinBanner(null);
    setWinningIndices(new Set());
    setActiveOrbIndices(new Set());
    sound.play("spin");

    if (curUser) {
      toogleUserData({
        ...curUser,
        walletBalance: Math.max(0, Number(curUser.walletBalance) - cleanBet),
      });
    }

    try {
      const res: CascadeSpinOutcome = await spinSlotMachine("cascade", cleanBet);
      if (!mountedRef.current) return;
      setLastOutcome(res);

      let totalAccum = await playTumbleSequence(
        res.baseSpin.tumbles,
        res.baseSpin.appliedMult,
        cleanBet,
        0,
        turbo
      );

      // Dramatic Free Spins Bonus Mode (4+ Jupiter Eagles)
      if (res.triggeredFreeSpins && res.freeSpins.length > 0 && mountedRef.current) {
        setAutoRemaining(0); // Pause autoplay so player savors the bonus
        sound.play("bonus");
        fxRef.current?.celebrationBurst("#e879f9", 1.3);
        setIntroSplash(
          es
            ? `⚡ ¡${res.freeSpins.length} GIROS GRATIS DE JÚPITER!`
            : `⚡ ${res.freeSpins.length} JUPITER FREE SPINS!`
        );
        setFreeSpinBanner({ current: 0, total: res.freeSpins.length, globalMult: 0 });
        await sleep(turbo ? 700 : 1400);
        setIntroSplash(null);

        for (const fs of res.freeSpins) {
          if (!mountedRef.current) break;
          setFreeSpinBanner({
            current: fs.spinNumber,
            total: res.freeSpins.length,
            globalMult: fs.runningGlobalMult,
          });
          totalAccum = await playTumbleSequence(
            fs.tumbles,
            fs.appliedMult,
            cleanBet,
            totalAccum,
            turbo
          );
          await sleep(turbo ? 170 : 320);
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
          coinRainEmitter.trigger(80);
          setBigWinModal({ payout: res.totalPayout, bet: cleanBet });
        } else if (res.totalMultiplier >= 2) {
          sound.play("win");
          coinRainEmitter.trigger(30);
        } else {
          sound.play("coins");
        }
      }
    } catch (err: any) {
      setAutoRemaining(0);
      const msg = translateApiMessage(err?.response?.data?.message || err?.message, i18n.language);
      toast.error(msg || (es ? "Error al girar" : "Spin failed"), { theme: "dark" });
    } finally {
      if (mountedRef.current) setSpinning(false);
    }
  }, [spinning, isLogged, bet, turbo, es, i18n.language, toogleUserFlow, toogleUserData]);

  // Autoplay loop
  useEffect(() => {
    if (autoRemaining <= 0 || spinning || bigWinModal) return;
    const id = setTimeout(() => {
      setAutoRemaining((n) => Math.max(0, n - 1));
      handleSpin();
    }, turbo ? 360 : 780);
    return () => clearTimeout(id);
  }, [autoRemaining, spinning, bigWinModal, turbo, handleSpin]);

  // Spacebar spin shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      e.preventDefault();
      if (!spinning && !bigWinModal) handleSpin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spinning, bigWinModal, handleSpin]);

  const copyVal = (k: string, v: string) => {
    navigator.clipboard?.writeText(v).then(() => {
      setCopiedKey(k);
      setTimeout(() => setCopiedKey(null), 1400);
    });
  };

  return (
    <div className="relative w-full max-w-[1200px] mx-auto rounded-[1.85rem] border-2 border-[#d4af37]/55 bg-[#0a0810] shadow-[0_28px_75px_rgba(0,0,0,0.95)] overflow-hidden">
      {/* Big Win Full-Screen Celebration */}
      {bigWinModal && (
        <BigWinAlert
          value={bigWinModal.payout}
          betAmount={bigWinModal.bet}
          gameName={es ? "Trueno de Júpiter" : "Jupiter's Thunder"}
          emblemImg="/images/slot/jupiter_scatter.webp"
          onClose={() => setBigWinModal(null)}
        />
      )}

      {/* Atmospheric Temple of Jupiter Backdrop */}
      <img
        src={JUPITER_BG}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-48 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 25%, rgba(168,85,247,0.18), transparent 68%), linear-gradient(180deg, rgba(10,8,16,0.45) 0%, rgba(10,8,14,0.95) 100%)",
        }}
      />

      {/* Flanking Pure-Radial Bronze Braziers (zero GPU blur cost) */}
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute left-[2%] top-[42%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.34) 0%, rgba(168,85,247,0.12) 48%, transparent 72%)",
        }}
      />
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute right-[2%] top-[42%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.34) 0%, rgba(168,85,247,0.12) 48%, transparent 72%)",
        }}
      />

      {/* Thunder Flash */}
      <AnimatePresence>
        {thunderFlash && (
          <motion.div
            initial={{ opacity: 0.72 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55 }}
            className="pointer-events-none absolute inset-0 z-30"
            style={{
              background:
                "radial-gradient(circle at 50% 35%, rgba(255,240,180,0.58) 0%, rgba(168,85,247,0.28) 45%, transparent 72%)",
            }}
          />
        )}
      </AnimatePresence>

      {/* Top Temple Cornice & Session Telemetry */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/30 bg-[#120d1a]/92 md:backdrop-blur-md">
        <div className="flex items-center gap-3">
          <img
            src="/images/slot/jupiter_scatter.webp"
            alt="Jupiter"
            width={44}
            height={44}
            decoding="async"
            className="w-11 h-11 rounded-xl border-2 border-[#ffd966]/75 shadow-[0_0_18px_rgba(255,215,0,0.4)] object-cover shrink-0"
          />
          <div>
            <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text leading-tight">
              {es ? "Trueno de Júpiter" : "Jupiter's Thunder"}
            </h2>
            <p className="text-[11px] text-[#c8bba0] font-semibold">
              {es
                ? "6×5 Cascada · 8+ pagan en cualquier lugar · Orbes hasta 100× · 4 Águilas = 8 Giros Gratis"
                : "6×5 Tumble · 8+ pay anywhere · Orbs up to 100× · 4 Eagles = 8 Free Spins"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {sessionStats.spins > 0 && (
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1 rounded-xl bg-[#0d0a13] border border-[#d4af37]/25 text-[11px] font-mono">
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
                : "bg-[#17121f] border-[#d4af37]/30 text-[#b9a77a]"
            }`}
          >
            <FaBolt className={turbo ? "text-[#ffd966]" : ""} />
            Turbo
          </button>
        </div>
      </div>

      {/* Main Arena: 6x5 Marble Cabinet + Illustrated Paytable */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-6 items-start">
        <div className="lg:col-span-9 flex flex-col gap-3.5">
          {/* Cabinet Frame with Canvas VFX Overlay & Camera Shake */}
          <motion.div
            ref={stageRef}
            key={`shake-${shakeSeq}`}
            animate={shakeSeq > 0 ? { x: [-5, 5, -3, 3, 0], y: [-3, 3, -1, 0] } : undefined}
            transition={{ duration: 0.32 }}
            className="relative rounded-2xl border-2 border-[#d4af37]/70 bg-gradient-to-b from-[#1e152c] via-[#0d0914] to-[#08060c] shadow-[0_18px_50px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,233,168,0.2)] overflow-hidden"
          >
            {/* 60fps Auto-Hibernating Lightning & Crystal Shatter Canvas */}
            <SlotCanvasFX ref={fxRef} />

            {/* Free Spins Intro Dramatic Splash */}
            <AnimatePresence>
              {introSplash && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.15 }}
                  className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
                >
                  <div className="rounded-3xl border-2 border-[#ffd966] bg-gradient-to-b from-[#3b1566] via-[#1b0a33] to-[#0e0619] px-7 py-5 text-center shadow-[0_0_60px_rgba(168,85,247,0.75)]">
                    <p className="text-xl sm:text-3xl font-black uppercase tracking-[0.14em] gold-text">
                      {introSplash}
                    </p>
                    <p className="text-xs sm:text-sm text-purple-200 font-bold mt-1">
                      {es
                        ? "Multiplicador global acumulativo activado"
                        : "Cumulative global multiplier active"}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Ornate Golden Marquee Top Beam + Live Jupiter Multiplier Totem */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 border-b border-[#d4af37]/45 bg-gradient-to-r from-[#2c1c08] via-[#4a3210] to-[#2c1c08]">
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className="slot-marquee-bulb w-2 h-2 rounded-full bg-[#ffe9a8]"
                    style={{
                      animationDuration: spinning ? "0.45s" : "1.4s",
                      animationDelay: `${i * 0.14}s`,
                    }}
                  />
                ))}
                {tumbleCombo > 0 && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-purple-900/90 border border-purple-300/70 text-[10px] font-black uppercase text-purple-100">
                    {es ? `CASCADA ×${tumbleCombo}` : `TUMBLE ×${tumbleCombo}`}
                  </span>
                )}
              </div>

              {/* Target Pill for Canvas Lightning Strikes */}
              <div
                ref={winPillRef}
                className={`px-3.5 py-1 rounded-full border font-mono font-black text-xs sm:text-sm flex items-center gap-2 transition-all ${
                  runningWin > 0
                    ? "bg-[#1a1306] border-[#ffd966] text-[#fff3b0] shadow-[0_0_18px_rgba(255,215,0,0.45)]"
                    : "bg-[#120d08]/90 border-[#d4af37]/40 text-[#c8bba0]"
                }`}
              >
                {freeSpinBanner ? (
                  <>
                    <span className="text-purple-300">
                      FS {freeSpinBanner.current}/{freeSpinBanner.total}
                    </span>
                    <span className="text-[#ffd966]">
                      ⚡{Math.max(1, freeSpinBanner.globalMult)}×
                    </span>
                    <span className="text-emerald-300">
                      <Monetary value={runningWin} />
                    </span>
                  </>
                ) : activeOrbMult > 1 ? (
                  <>
                    <span className="text-[#ffd966]">⚡×{activeOrbMult}</span>
                    <span className="text-emerald-300">
                      <Monetary value={runningWin} />
                    </span>
                  </>
                ) : stepWinText ? (
                  <span className="text-emerald-300">{stepWinText}</span>
                ) : (
                  <span className="tracking-[0.22em] text-[10px] uppercase text-[#e6ca6a]">
                    TEMPLUM · IOVIS
                  </span>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className="slot-marquee-bulb w-2 h-2 rounded-full bg-[#ffe9a8]"
                    style={{
                      animationDuration: spinning ? "0.45s" : "1.4s",
                      animationDelay: `${(4 - i) * 0.14}s`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* 6x5 Relic & Gem Grid */}
            <div className="relative z-10 p-2 sm:p-3 bg-[#08060c]/95">
              <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                {grid.map((cell, idx) => {
                  const art = CASCADE_ART[cell.sym] || CASCADE_ART.ruby;
                  const isWin = winningIndices.has(idx);
                  const isOrbActive = activeOrbIndices.has(idx);
                  const col = idx % 6;
                  const row = Math.floor(idx / 6);

                  return (
                    <motion.div
                      key={`${dropSeq}-${idx}`}
                      ref={(el) => {
                        cellRefs.current[idx] = el;
                      }}
                      initial={{ y: -28 - row * 5, opacity: 0.35 }}
                      animate={
                        isWin
                          ? { y: 0, opacity: [1, 1, 0.25], scale: [1, 1.12, 0.72] }
                          : isOrbActive
                          ? { y: 0, opacity: 1, scale: [1, 1.18, 1] }
                          : { y: 0, opacity: 1, scale: 1 }
                      }
                      transition={{
                        duration: turbo ? 0.16 : 0.26,
                        delay: isWin || isOrbActive ? 0 : col * (turbo ? 0.015 : 0.032),
                      }}
                      className={`aspect-square rounded-xl border-2 bg-[#0e0b14] overflow-hidden relative select-none ${
                        isWin
                          ? "border-[#fff5b8] ring-2 ring-[#ffd966] shadow-[0_0_24px_rgba(255,217,102,0.9)] z-20"
                          : isOrbActive
                          ? "border-white ring-2 ring-[#ffd966] z-20"
                          : art.border
                      }`}
                    >
                      {cell.sym === "orb" ? (
                        (() => {
                          const ov = cell.mult || 2;
                          const st = orbVisualStyle(ov);
                          return (
                            <div
                              className={`w-full h-full rounded-lg bg-gradient-to-br ${st.bg} border ${st.ring} flex flex-col items-center justify-center relative overflow-hidden`}
                            >
                              <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.45),transparent_55%)] pointer-events-none" />
                              <FaBolt className={`text-xs sm:text-sm ${st.text}`} />
                              <span
                                className={`font-mono font-black text-xs sm:text-base leading-none drop-shadow ${st.text}`}
                              >
                                {ov}×
                              </span>
                            </div>
                          );
                        })()
                      ) : (
                        <>
                          <img
                            src={art.img}
                            alt={es ? art.labelEs : art.labelEn}
                            decoding="async"
                            draggable={false}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.10] via-transparent to-black/35 pointer-events-none" />
                          {cell.sym === "scatter" && (
                            <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[7px] sm:text-[8px] font-black uppercase tracking-widest bg-gradient-to-r from-[#b8901f] via-[#ffe9a8] to-[#b8901f] text-[#1a1204] rounded py-[1px] shadow">
                              SCATTER
                            </span>
                          )}
                        </>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </motion.div>

          {/* Luxury Imperial Console Control Deck */}
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#120d19]/95 p-3.5 sm:p-4 flex flex-col gap-3">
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
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border cursor-pointer transition-all ${
                      bet === v
                        ? "bg-gradient-to-b from-[#ffe28a] to-[#a67e1c] text-[#1a1204] border-[#fff5cc] shadow-[0_0_12px_rgba(212,175,55,0.4)]"
                        : "bg-[#1a1424] text-[#d8ccb2] border-[#d4af37]/25 hover:border-[#d4af37]/60"
                    }`}
                  >
                    ${v >= 1000 ? "1k" : v}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-[#9b8d6f] font-bold">
                    {es ? "Premio giro" : "Spin Win"}
                  </p>
                  <p
                    className={`font-mono font-black text-lg sm:text-xl ${
                      runningWin > 0 ? "text-emerald-300" : "text-[#ffe9a8]"
                    }`}
                  >
                    <Monetary value={runningWin} />
                  </p>
                </div>

                {lastOutcome && !spinning && lastOutcome.totalMultiplier >= 3 && (
                  <ShareWinButton
                    gameName={es ? "Trueno de Júpiter" : "Jupiter's Thunder"}
                    multiplier={lastOutcome.totalMultiplier}
                    payout={lastOutcome.totalPayout}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#d4af37]/15">
              {/* Autoplay Selector */}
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
                    className="h-11 px-4 rounded-xl bg-[#1a1424] border border-[#d4af37]/35 hover:border-[#ffd966] text-[#ffe9a8] text-xs font-black uppercase inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FaPlay className="text-[10px]" />
                    Auto
                  </button>
                )}

                {autoMenuOpen && (
                  <div className="absolute bottom-13 left-0 z-40 rounded-xl bg-[#161020] border border-[#d4af37]/65 p-1.5 flex gap-1.5 shadow-2xl">
                    {AUTO_OPTIONS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          setAutoMenuOpen(false);
                          setAutoRemaining(cnt - 1);
                          handleSpin();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#241b33] hover:bg-[#d4af37] hover:text-[#1a1204] text-[#ffe9a8] font-mono text-xs font-black cursor-pointer"
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                )}

                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#a6906a] font-bold">
                  <FaCoins className="text-[#ffd966]" />
                  ${bet} · {es ? "Espacio para girar" : "Space to spin"}
                </span>
              </div>

              <button
                type="button"
                disabled={spinning}
                onClick={handleSpin}
                className="cta-pulse h-12 px-8 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm disabled:opacity-55 disabled:animate-none cursor-pointer"
              >
                {spinning
                  ? es
                    ? "CASCADA..."
                    : "TUMBLING..."
                  : es
                  ? "GIRAR CASCADA"
                  : "SPIN CASCADE"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Illustrated 3D Relic Paytable & Provably Fair */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#120d19]/95 p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ffe9a8] pb-2 border-b border-[#d4af37]/20">
              <FaTrophy className="text-[#ffd966]" />
              <span>{es ? "Reliquias (8+ / 12+)" : "Relics (8+ / 12+)"}</span>
            </div>
            {["crown", "hourglass", "ring", "chalice", "ruby", "emerald", "sapphire", "amethyst", "topaz"].map(
              (k) => {
                const s = CASCADE_ART[k];
                return (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-white/5 last:border-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={s.img}
                        alt={s.labelEs}
                        width={26}
                        height={26}
                        loading="lazy"
                        decoding="async"
                        className="w-6 h-6 rounded-md object-cover border border-[#d4af37]/40 shrink-0"
                      />
                      <span className="font-bold text-[#e5dbc4] truncate">
                        {es ? s.labelEs : s.labelEn}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-[#ffd966] shrink-0">
                      {s.pay8}× / {s.pay12}×
                    </span>
                  </div>
                );
              }
            )}
            <div className="mt-1 p-2.5 rounded-xl bg-purple-950/55 border border-purple-400/35 text-[10px] text-purple-100 leading-relaxed">
              ⚡{" "}
              {es
                ? "Cada Orbe Relámpago dispara un rayo hacia el premio (2× a 100×). Con 4+ Águilas activás 8 Giros Gratis con multiplicador acumulativo."
                : "Each Lightning Orb zaps the win counter (2×–100×). 4+ Eagles trigger 8 Free Spins with cumulative multiplier."}
            </div>
          </div>

          {lastOutcome?.provablyFair && (
            <div className="rounded-xl border border-[#362a18] bg-[#0e0b13]/95 p-3 flex flex-col gap-1.5 text-[10px]">
              <div className="flex items-center gap-1.5 text-[#d4af37] font-bold">
                <FaShieldAlt />
                <span>Provably Fair SHA-256</span>
              </div>
              <button
                type="button"
                onClick={() => copyVal("h", lastOutcome.provablyFair.hash)}
                className="flex items-center justify-between font-mono text-[#a6906a] hover:text-[#ffe9a8]"
              >
                <span>Hash: {lastOutcome.provablyFair.hash.slice(0, 14)}…</span>
                {copiedKey === "h" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
              </button>
              <button
                type="button"
                onClick={() => copyVal("s", lastOutcome.provablyFair.serverSeed)}
                className="flex items-center justify-between font-mono text-[#a6906a] hover:text-[#ffe9a8]"
              >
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

export default CascadeSlot;
