import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion } from "framer-motion";
import {
  FaBolt,
  FaCheck,
  FaCoins,
  FaCopy,
  FaCrown,
  FaFire,
  FaShieldAlt,
  FaTrophy,
} from "react-icons/fa";
import UserContext from "../../UserContext";
import Monetary from "../../components/Monetary";
import ShareWinButton from "../../components/ShareWinButton";
import { spinSlotMachine } from "../../services/games/GamesServices";
import { translateApiMessage } from "../../services/apiMessageI18n";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";

const VAULT_BG = "/images/slot/vault_backdrop.webp";
const BET_PRESETS = [10, 25, 50, 100, 250, 500, 1000];

const SYM_IMG: Record<string, { img: string; labelEs: string; labelEn: string; border: string }> = {
  wild: { img: "/images/slot/wild.webp", labelEs: "León Wild", labelEn: "Lion Wild", border: "border-[#fff2b2]" },
  caesar: { img: "/images/slot/green.webp", labelEs: "Áureo César", labelEn: "Caesar Gold", border: "border-[#ffd966]/70" },
  helm: { img: "/images/slot/hakkero.webp", labelEs: "Yelmo", labelEn: "Helm", border: "border-amber-400/60" },
  gladius: { img: "/images/slot/yin.webp", labelEs: "Gladius", labelEn: "Gladius", border: "border-orange-400/55" },
  shield: { img: "/images/crash/gold_shield.webp", labelEs: "Escudo", labelEn: "Shield", border: "border-yellow-400/60" },
  emerald: { img: "/images/slot/lily.webp", labelEs: "Esmeralda", labelEn: "Emerald", border: "border-emerald-400/55" },
  sapphire: { img: "/images/slot/shangai.webp", labelEs: "Zafiro", labelEn: "Sapphire", border: "border-sky-400/55" },
  ruby: { img: "/images/slot/red.webp", labelEs: "Rubí", labelEn: "Ruby", border: "border-red-400/55" },
  scatter: { img: "/images/cases/legendaria.webp", labelEs: "Scatter", labelEn: "Scatter", border: "border-purple-300" },
};

// ===========================================================================
// 1. "ÁGUILA DE ROMA" — Video Slot 5x3 (20 Paylines + Expanding Wilds + Free Spins 2x)
// ===========================================================================
const INITIAL_VIDEO_GRID = [
  "caesar", "helm", "wild", "gladius", "caesar",
  "emerald", "shield", "wild", "sapphire", "ruby",
  "ruby", "scatter", "wild", "emerald", "helm",
];

export const Video5x3Slot = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow, toogleUserData } = useContext(UserContext);

  const [bet, setBet] = useState<number>(50);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [grid, setGrid] = useState<string[]>(INITIAL_VIDEO_GRID);
  const [expandedCols, setExpandedCols] = useState<number[]>([]);
  const [winCells, setWinCells] = useState<Set<number>>(new Set());
  const [spinSeq, setSpinSeq] = useState<number>(0);
  const [runningWin, setRunningWin] = useState<number>(0);
  const [freeSpinState, setFreeSpinState] = useState<{ current: number; total: number } | null>(null);
  const [lastOutcome, setLastOutcome] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearTimers = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      timersRef.current.push(setTimeout(resolve, ms));
    });

  const handleSpin = async () => {
    if (spinning) return;
    if (!isLogged) return toogleUserFlow(true);
    const cleanBet = Math.max(1, Math.min(50000, Math.floor(bet)));
    if (userData && cleanBet > Number(userData.walletBalance ?? 0)) {
      toast.error(es ? "Saldo insuficiente" : "Insufficient balance", { theme: "dark" });
      return;
    }

    clearTimers();
    setSpinning(true);
    setRunningWin(0);
    setWinCells(new Set());
    setExpandedCols([]);
    setFreeSpinState(null);
    sound.play("spin");

    if (userData) {
      toogleUserData({
        ...userData,
        walletBalance: Math.max(0, Number(userData.walletBalance) - cleanBet),
      });
    }

    try {
      const res = await spinSlotMachine("video5x3", cleanBet);
      setLastOutcome(res);

      // Reveal base spin
      setGrid(res.baseSpin.evalGrid);
      setExpandedCols(res.baseSpin.expandedCols || []);
      setSpinSeq((n) => n + 1);
      await sleep(turbo ? 260 : 520);

      if ((res.baseSpin.expandedCols || []).length > 0) {
        sound.play("wildLand");
      } else {
        sound.play("reelStop");
      }

      const baseCells = new Set<number>();
      for (const l of res.baseSpin.winLines || []) {
        for (const idx of l.cells) baseCells.add(idx);
      }
      setWinCells(baseCells);
      let accum = res.baseSpin.totalSpinMult * cleanBet;
      setRunningWin(Math.floor(accum * 100) / 100);

      // Play through Free Spins 2x sequence if 3+ Scatters landed
      if (res.triggeredFreeSpins && res.freeSpins.length > 0) {
        sound.play("bonus");
        await sleep(turbo ? 380 : 750);
        for (const fs of res.freeSpins) {
          setFreeSpinState({ current: fs.spinNumber, total: res.freeSpins.length });
          setGrid(fs.evalGrid);
          setExpandedCols(fs.expandedCols || []);
          setWinCells(new Set());
          setSpinSeq((n) => n + 1);
          await sleep(turbo ? 240 : 460);

          const fsCells = new Set<number>();
          for (const l of fs.winLines || []) {
            for (const idx of l.cells) fsCells.add(idx);
          }
          setWinCells(fsCells);
          accum += fs.payout;
          setRunningWin(Math.floor(accum * 100) / 100);
          if (fs.payout > 0) sound.play("gem", fs.spinNumber);
          await sleep(turbo ? 240 : 480);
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
        if (res.totalMultiplier >= 10 || res.triggeredFreeSpins) {
          sound.play("bigWin");
          coinRainEmitter.trigger(65);
        } else if (res.totalMultiplier >= 2) {
          sound.play("win");
          coinRainEmitter.trigger(28);
        } else {
          sound.play("coins");
        }
      }
    } catch (err: any) {
      toast.error(translateApiMessage(err?.response?.data?.message || err?.message, i18n.language) || "Error", {
        theme: "dark",
      });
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
    <div className="relative w-full max-w-[1120px] mx-auto rounded-[1.75rem] border-2 border-[#d4af37]/50 bg-[#0d0a07] shadow-[0_24px_65px_rgba(0,0,0,0.92)] overflow-hidden">
      <img
        src={VAULT_BG}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(65% 55% at 50% 25%, rgba(212,175,55,0.16), transparent 68%), linear-gradient(180deg, rgba(13,10,7,0.55) 0%, rgba(10,8,6,0.95) 100%)",
        }}
      />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/25 bg-[#14100b]/92 md:backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ffe28a] via-[#d4af37] to-[#7c5810] text-[#1a1204] flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.45)]">
            <FaCrown className="text-lg" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text">
              {es ? "Águila de Roma · Video Slot 5×3" : "Eagle of Rome · 5×3 Video Slot"}
            </h2>
            <p className="text-[11px] text-[#c8bba0] font-semibold">
              {es
                ? "20 líneas de pago · Wilds expandibles en carretes 2–4 · 3+ Scatters = Giros Gratis ×2"
                : "20 paylines · Expanding Wilds on reels 2–4 · 3+ Scatters = 2× Free Spins"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {freeSpinState && (
            <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-[#ffd966] text-[#fff3b0] text-xs font-black uppercase">
              🔥 FREE SPINS ×2 · {freeSpinState.current}/{freeSpinState.total}
            </span>
          )}
          <button
            type="button"
            onClick={() => setTurbo((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black uppercase inline-flex items-center gap-1.5 ${
              turbo
                ? "bg-[#d4af37]/20 border-[#ffd966] text-[#ffe9a8]"
                : "bg-[#1a140d] border-[#d4af37]/30 text-[#b9a77a]"
            }`}
          >
            <FaBolt />
            Turbo
          </button>
        </div>
      </div>

      <div className="relative z-10 p-4 sm:p-6 flex flex-col gap-4">
        {/* 5x3 Reel Cabinet */}
        <div className="rounded-2xl border-2 border-[#d4af37]/60 bg-[#090705]/95 p-2.5 sm:p-4 shadow-[inset_0_0_45px_rgba(0,0,0,0.85)]">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {grid.map((sym, idx) => {
              const col = idx % 5;
              const spec = SYM_IMG[sym] || SYM_IMG.ruby;
              const isWin = winCells.has(idx);
              const isExpanded = expandedCols.includes(col) && sym === "wild";
              return (
                <motion.div
                  key={`${spinSeq}-${idx}`}
                  initial={{ y: -24, opacity: 0.4 }}
                  animate={isWin ? { y: 0, opacity: 1, scale: [1, 1.07, 1] } : { y: 0, opacity: 1, scale: 1 }}
                  transition={{ duration: turbo ? 0.15 : 0.28, delay: col * (turbo ? 0.025 : 0.06) }}
                  className={`aspect-square rounded-xl border-2 bg-[#120e09] p-1 sm:p-1.5 relative overflow-hidden ${
                    isWin
                      ? "border-[#fff5b8] ring-2 ring-[#ffd966] shadow-[0_0_20px_rgba(255,217,102,0.75)] z-10"
                      : isExpanded
                      ? "border-[#ffd966] shadow-[0_0_16px_rgba(212,175,55,0.5)]"
                      : spec.border
                  }`}
                >
                  <img
                    src={spec.img}
                    alt={es ? spec.labelEs : spec.labelEn}
                    decoding="async"
                    className="w-full h-full object-cover rounded-lg"
                  />
                  {sym === "wild" && (
                    <span className="absolute bottom-1 inset-x-1 text-center text-[8px] sm:text-[9px] font-black uppercase bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] text-[#1a1204] rounded py-[1px]">
                      {isExpanded ? "EXPAND WILD" : "WILD"}
                    </span>
                  )}
                  {sym === "scatter" && (
                    <span className="absolute bottom-1 inset-x-1 text-center text-[8px] sm:text-[9px] font-black uppercase bg-purple-700/95 text-white rounded py-[1px] border border-purple-300">
                      SCATTER
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bet & Spin Bar */}
        <div className="rounded-2xl border border-[#d4af37]/30 bg-[#14100b]/95 p-3.5 sm:p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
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
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border ${
                    bet === v
                      ? "bg-gradient-to-b from-[#e6ca6a] to-[#a67e1c] text-[#1a1204] border-[#fff4c2]"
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
                <p className={`font-mono font-black text-lg ${runningWin > 0 ? "text-emerald-300" : "text-[#ffe9a8]"}`}>
                  <Monetary value={runningWin} />
                </p>
              </div>
              {lastOutcome && !spinning && lastOutcome.totalMultiplier >= 3 && (
                <ShareWinButton
                  gameName="Águila de Roma 5x3"
                  multiplier={lastOutcome.totalMultiplier}
                  payout={lastOutcome.totalPayout}
                />
              )}
              <button
                type="button"
                disabled={spinning}
                onClick={handleSpin}
                className="cta-pulse h-12 px-7 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm disabled:opacity-55 disabled:animate-none cursor-pointer"
              >
                {spinning ? (es ? "GIRANDO..." : "SPINNING...") : es ? "GIRAR 20 LÍNEAS" : "SPIN 20 LINES"}
              </button>
            </div>
          </div>

          {lastOutcome?.provablyFair && (
            <div className="pt-2 border-t border-[#d4af37]/15 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#a6906a]">
              <span className="inline-flex items-center gap-1.5 text-[#d4af37] font-sans font-bold">
                <FaShieldAlt /> Provably Fair SHA-256
              </span>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => copyVal("h", lastOutcome.provablyFair.hash)} className="inline-flex items-center gap-1 hover:text-[#ffe9a8]">
                  Hash: {lastOutcome.provablyFair.hash.slice(0, 12)}… {copiedKey === "h" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
                </button>
                <button type="button" onClick={() => copyVal("s", lastOutcome.provablyFair.serverSeed)} className="inline-flex items-center gap-1 hover:text-[#ffe9a8]">
                  Seed: {lastOutcome.provablyFair.serverSeed.slice(0, 10)}… {copiedKey === "s" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// 2. "ORO DEL IMPERIO" — Hold & Win 5x3 Jackpot (Locked Coins + 3 Respins + Mini/Major/Grand)
// ===========================================================================
interface HoldCell {
  sym: string;
  mult?: number;
  tier?: "coin" | "mini" | "major";
}

const INITIAL_HOLD_GRID: HoldCell[] = [
  { sym: "caesar" }, { sym: "coin", mult: 3, tier: "coin" }, { sym: "helm" }, { sym: "coin", mult: 5, tier: "coin" }, { sym: "ruby" },
  { sym: "emerald" }, { sym: "wild" }, { sym: "coin", mult: 30, tier: "mini" }, { sym: "sapphire" }, { sym: "gladius" },
  { sym: "coin", mult: 2, tier: "coin" }, { sym: "ruby" }, { sym: "caesar" }, { sym: "coin", mult: 100, tier: "major" }, { sym: "emerald" },
];

export const HoldWinSlot = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow, toogleUserData } = useContext(UserContext);

  const [bet, setBet] = useState<number>(50);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [grid, setGrid] = useState<HoldCell[]>(INITIAL_HOLD_GRID);
  const [inBonus, setInBonus] = useState<boolean>(false);
  const [lockedBoard, setLockedBoard] = useState<({ mult: number; tier: string } | null)[]>([]);
  const [respinsLeft, setRespinsLeft] = useState<number>(3);
  const [newCoinIndices, setNewCoinIndices] = useState<Set<number>>(new Set());
  const [winCells, setWinCells] = useState<Set<number>>(new Set());
  const [spinSeq, setSpinSeq] = useState<number>(0);
  const [runningWin, setRunningWin] = useState<number>(0);
  const [grandHit, setGrandHit] = useState<boolean>(false);
  const [lastOutcome, setLastOutcome] = useState<any>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearTimers = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      timersRef.current.push(setTimeout(resolve, ms));
    });

  const handleSpin = async () => {
    if (spinning) return;
    if (!isLogged) return toogleUserFlow(true);
    const cleanBet = Math.max(1, Math.min(50000, Math.floor(bet)));
    if (userData && cleanBet > Number(userData.walletBalance ?? 0)) {
      toast.error(es ? "Saldo insuficiente" : "Insufficient balance", { theme: "dark" });
      return;
    }

    clearTimers();
    setSpinning(true);
    setInBonus(false);
    setGrandHit(false);
    setRunningWin(0);
    setWinCells(new Set());
    setNewCoinIndices(new Set());
    sound.play("spin");

    if (userData) {
      toogleUserData({
        ...userData,
        walletBalance: Math.max(0, Number(userData.walletBalance) - cleanBet),
      });
    }

    try {
      const res = await spinSlotMachine("holdwin", cleanBet);
      setLastOutcome(res);
      setGrid(res.baseSpin.grid);
      setSpinSeq((n) => n + 1);
      await sleep(turbo ? 260 : 520);

      const baseCells = new Set<number>();
      for (const l of res.baseSpin.winLines || []) {
        for (const idx of l.cells) baseCells.add(idx);
      }
      setWinCells(baseCells);
      setRunningWin(Math.floor(res.baseSpin.baseLineMult * cleanBet * 100) / 100);
      sound.play("reelStop");

      // Trigger Vault Hold & Win Respins!
      if (res.triggeredHoldWin && res.holdWinBonus) {
        sound.play("bonus");
        setInBonus(true);
        const initLocked = res.baseSpin.grid.map((c: HoldCell) =>
          c.sym === "coin" ? { mult: c.mult || 1, tier: c.tier || "coin" } : null
        );
        setLockedBoard(initLocked);
        setRespinsLeft(3);
        await sleep(turbo ? 420 : 850);

        for (const step of res.holdWinBonus.steps) {
          setLockedBoard(step.locked);
          setRespinsLeft(step.respinsLeft);
          setNewCoinIndices(new Set(step.newIndices));
          if (step.newIndices.length > 0) {
            sound.play("coinLock", step.stepNumber);
          } else {
            sound.play("reelStop");
          }
          const sumMult = step.locked.reduce((acc: number, c: any) => acc + (c ? c.mult : 0), 0);
          setRunningWin(Math.floor((res.baseSpin.baseLineMult + sumMult) * cleanBet * 100) / 100);
          await sleep(turbo ? 320 : 620);
        }

        if (res.holdWinBonus.grandWon) {
          setGrandHit(true);
          sound.play("bigWin");
          coinRainEmitter.trigger(100);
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
      if (res.totalPayout > 0 && !res.holdWinBonus?.grandWon) {
        if (res.totalMultiplier >= 10 || res.triggeredHoldWin) {
          sound.play("bigWin");
          coinRainEmitter.trigger(70);
        } else if (res.totalMultiplier >= 2) {
          sound.play("win");
          coinRainEmitter.trigger(28);
        } else {
          sound.play("coins");
        }
      }
    } catch (err: any) {
      toast.error(translateApiMessage(err?.response?.data?.message || err?.message, i18n.language) || "Error", {
        theme: "dark",
      });
    } finally {
      setSpinning(false);
    }
  };

  const renderCoinMedallion = (mult: number, tier?: string, isNew?: boolean) => {
    const isMajor = tier === "major";
    const isMini = tier === "mini";
    return (
      <div
        className={`w-full h-full rounded-full border-2 flex flex-col items-center justify-center shadow-[0_0_16px_rgba(255,215,0,0.5)] ${
          isMajor
            ? "bg-gradient-to-b from-rose-300 via-red-600 to-red-950 border-[#ffe9a8] text-white"
            : isMini
            ? "bg-gradient-to-b from-emerald-200 via-emerald-600 to-emerald-950 border-[#ffe9a8] text-white"
            : "bg-gradient-to-b from-[#fff5c2] via-[#d4af37] to-[#7c560d] border-[#fff9dc] text-[#1a1204]"
        } ${isNew ? "ring-2 ring-white scale-105" : ""}`}
      >
        {(isMajor || isMini) && (
          <span className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest leading-none">
            {isMajor ? "MAJOR" : "MINI"}
          </span>
        )}
        <span className="font-mono font-black text-xs sm:text-base leading-tight">
          ${Math.floor(mult * bet)}
        </span>
      </div>
    );
  };

  return (
    <div className="relative w-full max-w-[1120px] mx-auto rounded-[1.75rem] border-2 border-[#d4af37]/55 bg-[#0e0a06] shadow-[0_24px_65px_rgba(0,0,0,0.92)] overflow-hidden">
      <img
        src={VAULT_BG}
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
            "radial-gradient(65% 55% at 50% 20%, rgba(245,158,11,0.2), transparent 68%), linear-gradient(180deg, rgba(14,10,6,0.52) 0%, rgba(10,8,5,0.95) 100%)",
        }}
      />

      {/* Jackpot Tier Header */}
      <div className="relative z-10 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/30 bg-[#15100a]/92 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#fff2b2] via-[#d4af37] to-[#7a520b] text-[#1a1204] flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.5)]">
              <FaTrophy className="text-lg" />
            </div>
            <div>
              <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text">
                {es ? "Oro del Imperio · Hold & Win" : "Empire Gold · Hold & Win"}
              </h2>
              <p className="text-[11px] text-[#c8bba0] font-semibold">
                {es
                  ? "5+ Monedas bloquean la bóveda · 3 Respins reiniciables · 15 monedas = GRAND 500×"
                  : "5+ Coins lock the vault · 3 Resetting Respins · Fill 15 coins = GRAND 500×"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTurbo((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black uppercase inline-flex items-center gap-1.5 ${
              turbo
                ? "bg-[#d4af37]/20 border-[#ffd966] text-[#ffe9a8]"
                : "bg-[#1a140d] border-[#d4af37]/30 text-[#b9a77a]"
            }`}
          >
            <FaBolt />
            Turbo
          </button>
        </div>

        {/* Live Scaled Jackpot Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl border border-emerald-400/50 bg-gradient-to-b from-emerald-950/90 to-[#09150f] px-3 py-2 text-center">
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
              MINI · 30×
            </p>
            <p className="font-mono font-black text-sm sm:text-lg text-white">
              <Monetary value={bet * 30} />
            </p>
          </div>
          <div className="rounded-xl border border-red-400/60 bg-gradient-to-b from-red-950/90 to-[#180708] px-3 py-2 text-center">
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-red-300">
              MAJOR · 100×
            </p>
            <p className="font-mono font-black text-sm sm:text-lg text-white">
              <Monetary value={bet * 100} />
            </p>
          </div>
          <div className="rounded-xl border-2 border-[#ffd966] bg-gradient-to-b from-[#453008] to-[#1a1103] px-3 py-2 text-center shadow-[0_0_20px_rgba(212,175,55,0.3)]">
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-[#ffe9a8]">
              GRAND · 500×
            </p>
            <p className="font-mono font-black text-sm sm:text-lg text-[#fff5c2]">
              <Monetary value={bet * 500} />
            </p>
          </div>
        </div>
      </div>

      {/* 5x3 Vault Grid */}
      <div className="relative z-10 p-4 sm:p-6 flex flex-col gap-4">
        {inBonus && (
          <div className="rounded-xl border-2 border-[#ffd966] bg-gradient-to-r from-[#3a2507] via-[#5c390a] to-[#3a2507] px-4 py-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-black uppercase tracking-wider text-xs sm:text-sm text-[#fff5cc]">
              <FaFire className="text-orange-400" />
              {grandHit
                ? es
                  ? "👑 ¡GRAND JACKPOT IMPERIAL CONQUISTADO!"
                  : "👑 GRAND IMPERIAL JACKPOT WON!"
                : es
                ? "BÓVEDA HOLD & WIN ACTIVA"
                : "HOLD & WIN VAULT ACTIVE"}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#140d04] border border-[#ffd966] font-mono font-black text-xs text-[#ffe9a8]">
              RESPINS: {respinsLeft}
            </span>
          </div>
        )}

        <div className="rounded-2xl border-2 border-[#d4af37]/60 bg-[#090704]/95 p-2.5 sm:p-4 shadow-[inset_0_0_45px_rgba(0,0,0,0.85)]">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {(inBonus ? lockedBoard : grid).map((entry: any, idx: number) => {
              const col = idx % 5;
              if (inBonus) {
                const isNew = newCoinIndices.has(idx);
                return (
                  <div
                    key={`hw-${idx}`}
                    className={`aspect-square rounded-xl border-2 p-1.5 flex items-center justify-center ${
                      entry
                        ? "border-[#ffd966] bg-[#1e1406] shadow-[0_0_18px_rgba(212,175,55,0.4)]"
                        : "border-[#2e2315] bg-[#0d0a07]"
                    }`}
                  >
                    {entry ? (
                      renderCoinMedallion(entry.mult, entry.tier, isNew)
                    ) : (
                      <span className="text-[10px] font-mono text-[#4f422e]">·</span>
                    )}
                  </div>
                );
              }

              const cell = entry as HoldCell;
              const isWin = winCells.has(idx);
              if (cell.sym === "coin") {
                return (
                  <motion.div
                    key={`${spinSeq}-${idx}`}
                    initial={{ y: -20, opacity: 0.4 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: turbo ? 0.14 : 0.25, delay: col * 0.04 }}
                    className="aspect-square rounded-xl border-2 border-[#ffd966] bg-[#1e1406] p-1.5 flex items-center justify-center"
                  >
                    {renderCoinMedallion(cell.mult || 1, cell.tier)}
                  </motion.div>
                );
              }
              const spec = SYM_IMG[cell.sym] || SYM_IMG.ruby;
              return (
                <motion.div
                  key={`${spinSeq}-${idx}`}
                  initial={{ y: -20, opacity: 0.4 }}
                  animate={isWin ? { y: 0, opacity: 1, scale: [1, 1.07, 1] } : { y: 0, opacity: 1, scale: 1 }}
                  transition={{ duration: turbo ? 0.14 : 0.25, delay: col * 0.04 }}
                  className={`aspect-square rounded-xl border-2 bg-[#120e09] p-1 sm:p-1.5 overflow-hidden ${
                    isWin ? "border-[#fff5b8] ring-2 ring-[#ffd966]" : spec.border
                  }`}
                >
                  <img
                    src={spec.img}
                    alt={es ? spec.labelEs : spec.labelEn}
                    decoding="async"
                    className="w-full h-full object-cover rounded-lg"
                  />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bet & Spin Bar */}
        <div className="rounded-2xl border border-[#d4af37]/30 bg-[#14100b]/95 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <FaCoins className="text-[#ffd966] mr-1" />
            {BET_PRESETS.map((v) => (
              <button
                key={v}
                type="button"
                disabled={spinning}
                onClick={() => {
                  sound.play("chip");
                  setBet(v);
                }}
                className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border ${
                  bet === v
                    ? "bg-gradient-to-b from-[#e6ca6a] to-[#a67e1c] text-[#1a1204] border-[#fff4c2]"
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
              <p className={`font-mono font-black text-lg ${runningWin > 0 ? "text-emerald-300" : "text-[#ffe9a8]"}`}>
                <Monetary value={runningWin} />
              </p>
            </div>
            {lastOutcome && !spinning && lastOutcome.totalMultiplier >= 3 && (
              <ShareWinButton
                gameName="Oro del Imperio Hold & Win"
                multiplier={lastOutcome.totalMultiplier}
                payout={lastOutcome.totalPayout}
              />
            )}
            <button
              type="button"
              disabled={spinning}
              onClick={handleSpin}
              className="cta-pulse h-12 px-7 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm disabled:opacity-55 disabled:animate-none cursor-pointer"
            >
              {spinning ? (es ? "GIRANDO..." : "SPINNING...") : es ? "GIRAR BÓVEDA" : "SPIN VAULT"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
