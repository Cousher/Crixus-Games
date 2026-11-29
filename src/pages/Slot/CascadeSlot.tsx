import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaBolt,
  FaCheck,
  FaCoins,
  FaCopy,
  FaCrown,
  FaGem,
  FaHourglassHalf,
  FaRing,
  FaShieldAlt,
  FaTrophy,
  FaWineGlassAlt,
} from "react-icons/fa";
import UserContext from "../../UserContext";
import Monetary from "../../components/Monetary";
import ShareWinButton from "../../components/ShareWinButton";
import { spinSlotMachine } from "../../services/games/GamesServices";
import { translateApiMessage } from "../../services/apiMessageI18n";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";

const JUPITER_BG = "/images/slot/jupiter_temple_bg.webp";
const BET_PRESETS = [10, 25, 50, 100, 250, 500, 1000];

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

interface SymbolStyle {
  labelEs: string;
  labelEn: string;
  bg: string;
  border: string;
  iconColor: string;
  img?: string;
  pay8?: number;
  pay12?: number;
}

const CASCADE_SYMBOLS: Record<string, SymbolStyle> = {
  crown: {
    labelEs: "Corona Imperial",
    labelEn: "Imperial Crown",
    bg: "from-[#4d3408] via-[#2b1b04] to-[#140d03]",
    border: "border-[#ffd966]/75",
    iconColor: "text-[#ffe9a8]",
    pay8: 7.0,
    pay12: 48.0,
  },
  hourglass: {
    labelEs: "Reloj de Júpiter",
    labelEn: "Jupiter Hourglass",
    bg: "from-[#3c1b52] via-[#210d30] to-[#12061c]",
    border: "border-purple-400/70",
    iconColor: "text-purple-200",
    pay8: 4.1,
    pay12: 29.0,
  },
  ring: {
    labelEs: "Anillo del César",
    labelEn: "Caesar Ring",
    bg: "from-[#521520] via-[#2c0910] to-[#160408]",
    border: "border-rose-400/65",
    iconColor: "text-rose-200",
    pay8: 2.8,
    pay12: 18.5,
  },
  chalice: {
    labelEs: "Cáliz Dorado",
    labelEn: "Golden Chalice",
    bg: "from-[#472c0a] via-[#251605] to-[#120b03]",
    border: "border-amber-400/65",
    iconColor: "text-amber-200",
    pay8: 1.92,
    pay12: 11.5,
  },
  ruby: {
    labelEs: "Rubí",
    labelEn: "Ruby",
    bg: "from-[#4b1014] via-[#26070a] to-[#140305]",
    border: "border-red-500/55",
    iconColor: "text-red-400",
    img: "/images/slot/red.webp",
    pay8: 1.15,
    pay12: 7.2,
  },
  emerald: {
    labelEs: "Esmeralda",
    labelEn: "Emerald",
    bg: "from-[#0b3b28] via-[#062016] to-[#03110b]",
    border: "border-emerald-400/55",
    iconColor: "text-emerald-300",
    img: "/images/slot/lily.webp",
    pay8: 0.92,
    pay12: 5.6,
  },
  sapphire: {
    labelEs: "Zafiro",
    labelEn: "Sapphire",
    bg: "from-[#0c2752] via-[#07152e] to-[#040b18]",
    border: "border-sky-400/55",
    iconColor: "text-sky-300",
    img: "/images/slot/shangai.webp",
    pay8: 0.75,
    pay12: 4.35,
  },
  amethyst: {
    labelEs: "Amatista",
    labelEn: "Amethyst",
    bg: "from-[#2f114d] via-[#1a082b] to-[#0d0416]",
    border: "border-fuchsia-400/55",
    iconColor: "text-fuchsia-300",
    pay8: 0.64,
    pay12: 3.65,
  },
  topaz: {
    labelEs: "Topacio Solar",
    labelEn: "Sun Topaz",
    bg: "from-[#453107] via-[#241804] to-[#130d02]",
    border: "border-yellow-400/55",
    iconColor: "text-yellow-300",
    pay8: 0.52,
    pay12: 3.0,
  },
  scatter: {
    labelEs: "Águila Scatter",
    labelEn: "Eagle Scatter",
    bg: "from-[#7a4f0a] via-[#452804] to-[#1e1002]",
    border: "border-[#fff2b2]",
    iconColor: "text-[#fff7d6]",
    img: "/images/slot/wild.webp",
  },
  orb: {
    labelEs: "Orbe Relámpago",
    labelEn: "Lightning Orb",
    bg: "from-[#4c1d95] via-[#1d4ed8] to-[#0f172a]",
    border: "border-[#ffd966]",
    iconColor: "text-[#ffe9a8]",
  },
};

const INITIAL_GRID: CascadeCell[] = [
  "crown", "ruby", "emerald", "sapphire", "chalice", "topaz",
  "amethyst", "hourglass", "ruby", "ring", "emerald", "crown",
  "sapphire", "chalice", "scatter", "orb", "topaz", "amethyst",
  "ring", "emerald", "crown", "ruby", "hourglass", "sapphire",
  "topaz", "amethyst", "chalice", "emerald", "ring", "ruby",
].map((sym) => (sym === "orb" ? { sym: "orb", mult: 10 } : { sym }));

const renderCellGraphic = (cell: CascadeCell) => {
  const spec = CASCADE_SYMBOLS[cell.sym] || CASCADE_SYMBOLS.ruby;
  if (cell.sym === "orb") {
    const val = cell.mult || 2;
    const hot = val >= 15;
    return (
      <div
        className={`w-full h-full rounded-lg flex flex-col items-center justify-center relative overflow-hidden ${
          hot
            ? "bg-gradient-to-br from-amber-300 via-orange-500 to-red-700 text-[#1a0a02]"
            : "bg-gradient-to-br from-cyan-300 via-indigo-500 to-purple-800 text-white"
        }`}
      >
        <FaBolt className="text-xs sm:text-sm opacity-90" />
        <span className="font-mono font-black text-xs sm:text-base leading-none drop-shadow">
          {val}x
        </span>
      </div>
    );
  }
  if (cell.sym === "scatter") {
    return (
      <div className="relative w-full h-full flex items-center justify-center">
        <img
          src="/images/slot/wild.webp"
          alt="Scatter"
          decoding="async"
          className="w-full h-full object-cover rounded-lg"
        />
        <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[7px] sm:text-[8px] font-black uppercase tracking-wider bg-[#1a1103]/90 text-[#ffe9a8] rounded py-[1px] border border-[#ffd966]/70">
          SCATTER
        </span>
      </div>
    );
  }
  if (spec.img) {
    return (
      <img
        src={spec.img}
        alt={spec.labelEs}
        decoding="async"
        className="w-full h-full object-cover rounded-lg"
      />
    );
  }
  const Icon =
    cell.sym === "crown"
      ? FaCrown
      : cell.sym === "hourglass"
      ? FaHourglassHalf
      : cell.sym === "ring"
      ? FaRing
      : cell.sym === "chalice"
      ? FaWineGlassAlt
      : FaGem;

  return (
    <div className="w-full h-full flex items-center justify-center">
      <Icon className={`text-xl sm:text-3xl drop-shadow-[0_3px_8px_rgba(0,0,0,0.75)] ${spec.iconColor}`} />
    </div>
  );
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
  const [dropSeq, setDropSeq] = useState<number>(0);
  const [runningWin, setRunningWin] = useState<number>(0);
  const [activeOrbMult, setActiveOrbMult] = useState<number>(0);
  const [freeSpinBanner, setFreeSpinBanner] = useState<{
    current: number;
    total: number;
    globalMult: number;
  } | null>(null);
  const [thunderFlash, setThunderFlash] = useState<boolean>(false);
  const [lastOutcome, setLastOutcome] = useState<CascadeSpinOutcome | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const id = setTimeout(resolve, ms);
      timersRef.current.push(id);
    });

  const playTumbleSequence = async (
    tumbles: TumbleStep[],
    appliedMult: number,
    orbSum: number,
    betVal: number,
    accumBaseWin: number,
    fast: boolean
  ) => {
    let winSoFar = accumBaseWin;
    let spinBaseWin = 0;

    for (let i = 0; i < tumbles.length; i++) {
      const step = tumbles[i];
      setGrid(step.grid);
      setWinningIndices(new Set());
      setDropSeq((s) => s + 1);
      await sleep(fast ? 160 : 320);

      if (step.wins.length > 0) {
        setWinningIndices(new Set(step.removedIndices));
        spinBaseWin += step.stepMult * betVal;
        winSoFar = accumBaseWin + spinBaseWin;
        setRunningWin(Math.floor(winSoFar * 100) / 100);
        sound.play("gemCombo", i + 1);
        await sleep(fast ? 340 : 620);
      }
    }

    if (spinBaseWin > 0 && appliedMult > 1) {
      setActiveOrbMult(appliedMult);
      setThunderFlash(true);
      sound.play("thunder");
      winSoFar = accumBaseWin + spinBaseWin * appliedMult;
      setRunningWin(Math.floor(winSoFar * 100) / 100);
      await sleep(fast ? 340 : 680);
      setThunderFlash(false);
    } else if (orbSum > 0 && spinBaseWin > 0) {
      setActiveOrbMult(orbSum);
    }

    setWinningIndices(new Set());
    return winSoFar;
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (!isLogged) {
      toogleUserFlow(true);
      return;
    }
    const cleanBet = Math.max(1, Math.min(50000, Math.floor(bet)));
    if (userData && cleanBet > Number(userData.walletBalance ?? 0)) {
      toast.error(es ? "Saldo insuficiente" : "Insufficient balance", { theme: "dark" });
      return;
    }

    clearTimers();
    setSpinning(true);
    setRunningWin(0);
    setActiveOrbMult(0);
    setFreeSpinBanner(null);
    setWinningIndices(new Set());
    sound.play("spin");

    if (userData) {
      toogleUserData({
        ...userData,
        walletBalance: Math.max(0, Number(userData.walletBalance) - cleanBet),
      });
    }

    try {
      const res: CascadeSpinOutcome = await spinSlotMachine("cascade", cleanBet);
      setLastOutcome(res);

      let totalAccum = await playTumbleSequence(
        res.baseSpin.tumbles,
        res.baseSpin.appliedMult,
        res.baseSpin.orbSum,
        cleanBet,
        0,
        turbo
      );

      // Play through Bonus Free Spins if 4+ Scatters landed!
      if (res.triggeredFreeSpins && res.freeSpins.length > 0) {
        sound.play("bonus");
        setFreeSpinBanner({ current: 0, total: res.freeSpins.length, globalMult: 0 });
        await sleep(turbo ? 450 : 950);

        for (const fs of res.freeSpins) {
          setFreeSpinBanner({
            current: fs.spinNumber,
            total: res.freeSpins.length,
            globalMult: fs.runningGlobalMult,
          });
          totalAccum = await playTumbleSequence(
            fs.tumbles,
            fs.appliedMult,
            fs.orbSum,
            cleanBet,
            totalAccum,
            turbo
          );
          await sleep(turbo ? 160 : 320);
        }
      }

      setRunningWin(res.totalPayout);
      if (userData) {
        toogleUserData({
          ...userData,
          walletBalance: res.walletBalance,
          xp: res.xp,
          level: res.level,
        });
      }

      if (res.totalPayout > 0) {
        if (res.totalMultiplier >= 12 || res.triggeredFreeSpins) {
          sound.play("bigWin");
          coinRainEmitter.trigger(75);
        } else if (res.totalMultiplier >= 2) {
          sound.play("win");
          coinRainEmitter.trigger(32);
        } else {
          sound.play("coins");
        }
      }
    } catch (err: any) {
      const msg = translateApiMessage(err?.response?.data?.message || err?.message, i18n.language);
      toast.error(msg || (es ? "Error al girar" : "Spin failed"), { theme: "dark" });
    } finally {
      setSpinning(false);
    }
  };

  const copyVal = (k: string, v: string) => {
    navigator.clipboard?.writeText(v).then(() => {
      setCopiedKey(k);
      setTimeout(() => setCopiedKey(null), 1400);
    });
  };

  return (
    <div className="relative w-full max-w-[1160px] mx-auto rounded-[1.75rem] border-2 border-[#d4af37]/50 bg-[#0b090e] shadow-[0_24px_65px_rgba(0,0,0,0.92)] overflow-hidden">
      <img
        src={JUPITER_BG}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(65% 55% at 50% 25%, rgba(168,85,247,0.16), transparent 68%), linear-gradient(180deg, rgba(11,9,16,0.52) 0%, rgba(10,8,12,0.94) 100%)",
        }}
      />

      {/* Thunder Lightning Strike Flash Overlay */}
      <AnimatePresence>
        {thunderFlash && (
          <motion.div
            initial={{ opacity: 0.7 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="pointer-events-none absolute inset-0 z-30"
            style={{
              background:
                "radial-gradient(circle at 50% 40%, rgba(255,233,168,0.55) 0%, rgba(168,85,247,0.22) 45%, transparent 72%)",
            }}
          />
        )}
      </AnimatePresence>

      {/* Top Machine Banner */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/30 bg-[#120e17]/92 md:backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 via-purple-500 to-indigo-800 text-white flex items-center justify-center shadow-[0_0_18px_rgba(168,85,247,0.55)]">
            <FaBolt className="text-lg text-[#ffe9a8]" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text">
              {es ? "Trueno de Júpiter · Cascada 6×5" : "Jupiter's Thunder · 6×5 Cascade"}
            </h2>
            <p className="text-[11px] text-[#c8bba0] font-semibold">
              {es
                ? "8+ iguales pagan en cualquier lugar · Orbes hasta 100× · 4 Scatters = 8 Giros Gratis"
                : "8+ matching pay anywhere · Lightning Orbs up to 100× · 4 Scatters = 8 Free Spins"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {freeSpinBanner && (
            <span className="px-3 py-1 rounded-full bg-purple-900/90 border border-[#ffd966] text-[#ffe9a8] text-xs font-black uppercase tracking-wider">
              ⚡ FS {freeSpinBanner.current}/{freeSpinBanner.total} · MULT {Math.max(1, freeSpinBanner.globalMult)}×
            </span>
          )}
          {activeOrbMult > 1 && !freeSpinBanner && (
            <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-[#ffd966] text-[#fff3b0] font-mono text-xs font-black">
              ⚡ ×{activeOrbMult}
            </span>
          )}
          <button
            type="button"
            onClick={() => setTurbo((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black uppercase inline-flex items-center gap-1.5 ${
              turbo
                ? "bg-[#d4af37]/20 border-[#ffd966] text-[#ffe9a8]"
                : "bg-[#17121e] border-[#d4af37]/30 text-[#b9a77a]"
            }`}
          >
            <FaBolt />
            Turbo
          </button>
        </div>
      </div>

      {/* Main 6x5 Cascade Grid + Paytable Side Strip */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3.5 sm:p-6 items-start">
        <div className="lg:col-span-9 flex flex-col gap-3.5">
          {/* 6x5 Obsidian Marble Reel Grid */}
          <div className="rounded-2xl border-2 border-[#d4af37]/60 bg-[#09070d]/95 p-2 sm:p-3 shadow-[inset_0_0_45px_rgba(0,0,0,0.85)]">
            <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
              {grid.map((cell, idx) => {
                const spec = CASCADE_SYMBOLS[cell.sym] || CASCADE_SYMBOLS.ruby;
                const isWin = winningIndices.has(idx);
                const col = idx % 6;
                return (
                  <motion.div
                    key={`${dropSeq}-${idx}`}
                    initial={{ y: -22, opacity: 0.45 }}
                    animate={
                      isWin
                        ? { y: 0, opacity: 1, scale: [1, 1.12, 0.92] }
                        : { y: 0, opacity: 1, scale: 1 }
                    }
                    transition={{
                      duration: turbo ? 0.14 : 0.24,
                      delay: isWin ? 0 : col * (turbo ? 0.015 : 0.03),
                    }}
                    className={`aspect-square rounded-xl border bg-gradient-to-b p-1 sm:p-1.5 flex items-center justify-center relative overflow-hidden ${
                      spec.bg
                    } ${
                      isWin
                        ? "border-[#fff5b8] ring-2 ring-[#ffd966] shadow-[0_0_20px_rgba(255,217,102,0.8)] z-10"
                        : spec.border
                    }`}
                  >
                    {renderCellGraphic(cell)}
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Live Win Bar + Bet & Spin Controls */}
          <div className="rounded-2xl border border-[#d4af37]/30 bg-[#120e16]/95 p-3.5 sm:p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border transition-all ${
                      bet === v
                        ? "bg-gradient-to-b from-[#e6ca6a] to-[#a67e1c] text-[#1a1204] border-[#fff4c2]"
                        : "bg-[#1a1421] text-[#d8ccb2] border-[#d4af37]/25 hover:border-[#d4af37]/60"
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
                    className={`font-mono font-black text-base sm:text-xl ${
                      runningWin > 0 ? "text-emerald-300" : "text-[#ffe9a8]"
                    }`}
                  >
                    <Monetary value={runningWin} />
                  </p>
                </div>

                {lastOutcome && !spinning && lastOutcome.totalMultiplier >= 3 && (
                  <ShareWinButton
                    gameName="Trueno de Júpiter"
                    multiplier={lastOutcome.totalMultiplier}
                    payout={lastOutcome.totalPayout}
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#d4af37]/15">
              <div className="flex items-center gap-2 text-xs text-[#c8bba0] font-bold">
                <FaCoins className="text-[#ffd966]" />
                <span>
                  {es ? "Apuesta:" : "Bet:"} <strong className="font-mono text-[#ffe9a8]">${bet}</strong>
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
                    ? "INVOCANDO..."
                    : "TUMBLING..."
                  : es
                  ? "GIRAR CASCADA"
                  : "SPIN CASCADE"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Paytable & Provably Fair Panel */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="rounded-2xl border border-[#d4af37]/30 bg-[#120e16]/95 p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ffe9a8] pb-1.5 border-b border-[#d4af37]/20">
              <FaTrophy className="text-[#ffd966]" />
              <span>{es ? "Tabla de Pagos (8+ / 12+)" : "Paytable (8+ / 12+)"}</span>
            </div>
            {["crown", "hourglass", "ring", "chalice", "ruby", "emerald", "sapphire", "amethyst", "topaz"].map(
              (k) => {
                const s = CASCADE_SYMBOLS[k];
                return (
                  <div
                    key={k}
                    className="flex items-center justify-between text-[11px] py-1 border-b border-white/5 last:border-0"
                  >
                    <span className="font-bold text-[#e5dbc4]">{es ? s.labelEs : s.labelEn}</span>
                    <span className="font-mono font-bold text-[#ffd966]">
                      {s.pay8}× / {s.pay12}×
                    </span>
                  </div>
                );
              }
            )}
            <div className="mt-1 p-2 rounded-lg bg-purple-950/50 border border-purple-400/35 text-[10px] text-purple-100 leading-relaxed">
              ⚡{" "}
              {es
                ? "Los Orbes Relámpago (2× a 100×) se suman al final de cada cascada ganadora. En Giros Gratis el multiplicador es acumulativo."
                : "Lightning Orbs (2× to 100×) sum together on every winning tumble. During Free Spins the multiplier accumulates."}
            </div>
          </div>

          {lastOutcome?.provablyFair && (
            <div className="rounded-xl border border-[#362a18] bg-[#0e0b08]/95 p-3 flex flex-col gap-1.5 text-[10px]">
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
