import { useCallback, useContext, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaBolt,
  FaCheck,
  FaCoins,
  FaCopy,
  FaCrown,
  FaRedo,
  FaShieldAlt,
  FaTrashAlt,
  FaUndo,
} from "react-icons/fa";
import UserContext from "../../UserContext";
import Monetary from "../../components/Monetary";
import ShareWinButton from "../../components/ShareWinButton";
import { spinRoulette, RouletteBetPayload } from "../../services/games/GamesServices";
import { translateApiMessage } from "../../services/apiMessageI18n";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";
import RouletteWheel, { getPocketColor } from "./RouletteWheel";

const ROULETTE_BG = "/images/roulette/roulette_hall_bg.webp";
const CHIPS = [1, 5, 25, 100, 500, 1000] as const;

const CHIP_STYLES: Record<number, string> = {
  1: "from-[#e2e8f0] via-[#cbd5e1] to-[#64748b] text-[#0f172a] border-white",
  5: "from-[#ef4444] via-[#b91c1c] to-[#7f1d1d] text-white border-[#fca5a5]",
  25: "from-[#22c55e] via-[#15803d] to-[#14532d] text-white border-[#86efac]",
  100: "from-[#334155] via-[#0f172a] to-[#020617] text-[#ffe9a8] border-[#d4af37]",
  500: "from-[#a855f7] via-[#7e22ce] to-[#3b0764] text-white border-[#e9d5ff]",
  1000: "from-[#ffe28a] via-[#d4af37] to-[#7a5810] text-[#1a1204] border-[#fff7d6]",
};

// Classic European table grid: 3 rows (top=3,6..36; mid=2,5..35; bot=1,4..34) x 12 columns
const BOARD_ROWS = [
  Array.from({ length: 12 }, (_, c) => (c + 1) * 3),
  Array.from({ length: 12 }, (_, c) => (c + 1) * 3 - 1),
  Array.from({ length: 12 }, (_, c) => (c + 1) * 3 - 2),
];

const SECTOR_PRESETS = {
  voisins: [22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25],
  tiers: [27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33],
  orphelins: [1, 20, 14, 31, 9, 17, 34, 6],
};

interface HistoryItem {
  id: number;
  num: number;
  color: "green" | "red" | "black";
}

interface SpinOutcome {
  winningNumber: number;
  color: "green" | "red" | "black";
  totalBet: number;
  totalPayout: number;
  netProfit: number;
  provablyFair: { hash: string; serverSeed: string; clientSeed: string };
  walletBalance: number;
  xp: number;
  level: number;
}

const betKey = (b: Omit<RouletteBetPayload, "amount">) =>
  `${b.type}:${b.value ?? (b.numbers ? b.numbers.join("-") : "")}`;

const formatChipLabel = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : String(v));

const Roulette = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow, toogleUserData } = useContext(UserContext);

  const [selectedChip, setSelectedChip] = useState<number>(25);
  const [betsMap, setBetsMap] = useState<Record<string, RouletteBetPayload>>({});
  const [undoStack, setUndoStack] = useState<Record<string, RouletteBetPayload>[]>([]);
  const [lastBetsMap, setLastBetsMap] = useState<Record<string, RouletteBetPayload>>({});
  const [spinning, setSpinning] = useState<boolean>(false);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [spinSeq, setSpinSeq] = useState<number>(0);
  const [targetNumber, setTargetNumber] = useState<number | null>(null);
  const [settledOutcome, setSettledOutcome] = useState<SpinOutcome | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pendingOutcomeRef = useRef<SpinOutcome | null>(null);

  const betsList = useMemo(() => Object.values(betsMap), [betsMap]);
  const totalBet = useMemo(() => betsList.reduce((sum, b) => sum + b.amount, 0), [betsList]);

  const stats = useMemo(() => {
    if (history.length === 0) return { red: 0, black: 0, green: 0 };
    const red = Math.round((history.filter((h) => h.color === "red").length / history.length) * 100);
    const black = Math.round((history.filter((h) => h.color === "black").length / history.length) * 100);
    const green = Math.max(0, 100 - red - black);
    return { red, black, green };
  }, [history]);

  const placeBet = useCallback(
    (spec: Omit<RouletteBetPayload, "amount">, chipOverride?: number) => {
      if (spinning) return;
      const chip = chipOverride ?? selectedChip;
      if (totalBet + chip > 50000) {
        toast.warn(es ? "Apuesta máxima total: $50,000" : "Max total bet: $50,000", { theme: "dark" });
        return;
      }
      const key = betKey(spec);
      sound.play("chip");
      setUndoStack((prev) => [...prev.slice(-19), betsMap]);
      setBetsMap((prev) => {
        const existing = prev[key];
        return {
          ...prev,
          [key]: {
            ...spec,
            amount: (existing?.amount || 0) + chip,
          },
        };
      });
    },
    [spinning, selectedChip, totalBet, betsMap, es]
  );

  const placeSectorPreset = (nums: number[]) => {
    if (spinning) return;
    const cost = nums.length * selectedChip;
    if (totalBet + cost > 50000) {
      toast.warn(es ? "Supera el máximo de $50,000" : "Exceeds $50,000 max", { theme: "dark" });
      return;
    }
    sound.play("chip");
    setUndoStack((prev) => [...prev.slice(-19), betsMap]);
    setBetsMap((prev) => {
      const next = { ...prev };
      for (const n of nums) {
        const key = betKey({ type: "straight", value: n });
        next[key] = {
          type: "straight",
          value: n,
          amount: (next[key]?.amount || 0) + selectedChip,
        };
      }
      return next;
    });
  };

  const handleUndo = () => {
    if (spinning || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setBetsMap(prev);
  };

  const handleClear = () => {
    if (spinning || betsList.length === 0) return;
    setUndoStack((s) => [...s.slice(-19), betsMap]);
    setBetsMap({});
  };

  const handleDouble = () => {
    if (spinning || betsList.length === 0) return;
    if (totalBet * 2 > 50000) {
      toast.warn(es ? "Supera el máximo de $50,000" : "Exceeds $50,000 max", { theme: "dark" });
      return;
    }
    sound.play("chip");
    setUndoStack((s) => [...s.slice(-19), betsMap]);
    setBetsMap((prev) => {
      const next: Record<string, RouletteBetPayload> = {};
      for (const [k, b] of Object.entries(prev)) {
        next[k] = { ...b, amount: b.amount * 2 };
      }
      return next;
    });
  };

  const handleRebet = () => {
    if (spinning || Object.keys(lastBetsMap).length === 0) return;
    sound.play("chip");
    setUndoStack((s) => [...s.slice(-19), betsMap]);
    setBetsMap({ ...lastBetsMap });
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (!isLogged) {
      toogleUserFlow(true);
      return;
    }
    if (betsList.length === 0) {
      toast.info(es ? "Colocá al menos una ficha en el paño" : "Place at least one chip on the felt", {
        theme: "dark",
      });
      return;
    }
    if (userData && totalBet > Number(userData.walletBalance ?? 0)) {
      toast.error(es ? "Saldo insuficiente" : "Insufficient balance", { theme: "dark" });
      return;
    }

    setSpinning(true);
    setSettledOutcome(null);
    setLastBetsMap({ ...betsMap });
    sound.play("spin");

    // Optimistic balance deduction
    if (userData) {
      toogleUserData({
        ...userData,
        walletBalance: Math.max(0, Number(userData.walletBalance) - totalBet),
      });
    }

    try {
      const res = await spinRoulette(betsList);
      pendingOutcomeRef.current = res;
      setTargetNumber(res.winningNumber);
      setSpinSeq((n) => n + 1);
    } catch (err: any) {
      setSpinning(false);
      const msg = translateApiMessage(err?.response?.data?.message || err?.message, i18n.language);
      toast.error(msg || (es ? "Error al girar la ruleta" : "Spin failed"), { theme: "dark" });
    }
  };

  const handleWheelComplete = useCallback(() => {
    const out = pendingOutcomeRef.current;
    setSpinning(false);
    if (!out) return;

    setSettledOutcome(out);
    setHistory((prev) =>
      [{ id: Date.now(), num: out.winningNumber, color: out.color }, ...prev].slice(0, 18)
    );

    if (userData) {
      toogleUserData({
        ...userData,
        walletBalance: out.walletBalance,
        xp: out.xp,
        level: out.level,
      });
    }

    if (out.totalPayout > 0) {
      const mult = out.totalPayout / Math.max(1, out.totalBet);
      if (mult >= 10 || out.totalPayout >= 1000) {
        sound.play("bigWin");
        coinRainEmitter.trigger(65);
      } else if (out.totalPayout >= out.totalBet) {
        sound.play("win");
        coinRainEmitter.trigger(28);
      } else {
        sound.play("coins");
      }
    } else {
      sound.play("lose");
    }
  }, [userData, toogleUserData]);

  const copyValue = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const renderChipBadge = (amount: number | undefined) => {
    if (!amount) return null;
    return (
      <span className="pointer-events-none absolute -top-1.5 -right-1.5 z-20 min-w-[22px] h-[22px] px-1 rounded-full bg-gradient-to-b from-[#ffe9a8] via-[#d4af37] to-[#8a6510] border border-[#fff8dc] text-[#1a1204] font-mono font-black text-[9px] flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
        {formatChipLabel(amount)}
      </span>
    );
  };

  const winNum = !spinning && settledOutcome ? settledOutcome.winningNumber : null;

  return (
    <div className="w-full flex flex-col items-center justify-center px-2 sm:px-4 pb-12 -mt-2">
      <div className="relative w-full max-w-[1380px] rounded-[1.75rem] border-2 border-[#d4af37]/45 bg-[#0c0907] shadow-[0_24px_65px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Atmospheric Roman Salon Backdrop */}
        <img
          src={ROULETTE_BG}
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
              "radial-gradient(65% 55% at 50% 25%, rgba(212,175,55,0.12), transparent 68%), linear-gradient(180deg, rgba(10,8,6,0.58) 0%, rgba(10,8,6,0.92) 100%)",
          }}
        />

        {/* Header Bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#d4af37]/25 bg-[#120e0a]/90 md:backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#7c5810] text-[#1a1204] flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.45)]">
              <FaCrown className="text-lg" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-black uppercase tracking-[0.12em] gold-text leading-tight">
                {es ? "Ruleta Europea Imperial" : "Imperial European Roulette"}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#b9a77a] font-semibold">
                {es ? "Un solo cero (0) · 97.30% RTP · Provably Fair" : "Single Zero (0) · 97.30% RTP · Provably Fair"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTurbo((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-black uppercase tracking-wider transition-all ${
                turbo
                  ? "bg-[#d4af37]/20 border-[#ffd966] text-[#ffe9a8]"
                  : "bg-[#17120c] border-[#d4af37]/30 text-[#b9a77a]"
              }`}
            >
              <FaBolt className={turbo ? "text-[#ffd966]" : ""} />
              Turbo
            </button>
          </div>
        </div>

        {/* History Ribbon */}
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-[#d4af37]/15 bg-[#0e0b08]/90 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wider font-bold text-[#9b8d6f] mr-1">
              {es ? "Últimos:" : "Recent:"}
            </span>
            {history.length === 0 ? (
              <span className="text-xs text-[#7b6e56] italic">
                {es ? "Girá la rueda para comenzar" : "Spin the wheel to start"}
              </span>
            ) : (
              history.map((item, idx) => (
                <span
                  key={item.id}
                  className={`w-7 h-7 rounded-lg font-mono font-black text-xs flex items-center justify-center border shrink-0 ${
                    item.color === "green"
                      ? "bg-emerald-700 border-emerald-400 text-white"
                      : item.color === "red"
                      ? "bg-[#b91c1c] border-red-400/70 text-white"
                      : "bg-[#15181e] border-slate-500/60 text-slate-100"
                  } ${idx === 0 ? "ring-2 ring-[#ffd966] scale-105" : "opacity-85"}`}
                >
                  {item.num}
                </span>
              ))
            )}
          </div>

          {history.length > 0 && (
            <div className="hidden md:flex items-center gap-3 text-[11px] font-mono font-bold shrink-0">
              <span className="text-red-400">R {stats.red}%</span>
              <span className="text-slate-300">N {stats.black}%</span>
              <span className="text-emerald-400">0 {stats.green}%</span>
            </div>
          )}
        </div>

        {/* Main Arena Grid: Wheel + Outcome on Left, Betting Felt + Controls on Right */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-6 items-center">
          {/* Wheel Stage */}
          <div className="lg:col-span-5 flex flex-col items-center gap-4">
            <RouletteWheel
              spinSeq={spinSeq}
              targetNumber={targetNumber}
              turbo={turbo}
              onSpinComplete={handleWheelComplete}
            />

            {/* Winning Number & Payout Banner */}
            <div className="w-full max-w-[360px] min-h-[76px] flex items-center justify-center">
              <AnimatePresence mode="wait">
                {settledOutcome && !spinning ? (
                  <motion.div
                    key={`out-${spinSeq}`}
                    initial={{ opacity: 0, scale: 0.9, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`w-full rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-3 ${
                      settledOutcome.totalPayout > 0
                        ? "bg-gradient-to-r from-[#1a2e1f]/95 via-[#132216]/95 to-[#1a2e1f]/95 border-emerald-400/70 shadow-[0_0_24px_rgba(16,185,129,0.28)]"
                        : "bg-[#16110c]/95 border-[#3d2e1b]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-12 h-12 rounded-xl font-mono font-black text-xl flex items-center justify-center border-2 shadow-lg ${
                          settledOutcome.color === "green"
                            ? "bg-emerald-700 border-emerald-300 text-white"
                            : settledOutcome.color === "red"
                            ? "bg-[#b91c1c] border-red-300 text-white"
                            : "bg-[#111318] border-slate-400 text-white"
                        }`}
                      >
                        {settledOutcome.winningNumber}
                      </span>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-[#b9a77a]">
                          {settledOutcome.color === "green"
                            ? es
                              ? "CERO IMPERIAL"
                              : "IMPERIAL ZERO"
                            : settledOutcome.color === "red"
                            ? es
                              ? "ROJO"
                              : "RED"
                            : es
                            ? "NEGRO"
                            : "BLACK"}
                        </p>
                        {settledOutcome.totalPayout > 0 ? (
                          <p className="text-lg font-mono font-black text-emerald-300">
                            +<Monetary value={settledOutcome.totalPayout} />
                          </p>
                        ) : (
                          <p className="text-xs font-bold text-[#9b8d6f]">
                            {es ? "Sin premio en este giro" : "No win this spin"}
                          </p>
                        )}
                      </div>
                    </div>

                    {settledOutcome.totalPayout >= settledOutcome.totalBet * 2 && (
                      <ShareWinButton
                        gameName="Ruleta Imperial"
                        multiplier={settledOutcome.totalPayout / Math.max(1, settledOutcome.totalBet)}
                        payout={settledOutcome.totalPayout}
                      />
                    )}
                  </motion.div>
                ) : (
                  <div className="w-full rounded-2xl border border-[#d4af37]/20 bg-[#120e0a]/85 px-4 py-3 text-center">
                    <p className="text-xs font-bold text-[#c8bba0]">
                      {spinning
                        ? es
                          ? "✨ La bola imperial está girando..."
                          : "✨ Imperial ball is spinning..."
                        : es
                        ? "Tocá números o sectores del paño para apostar"
                        : "Tap numbers or outside zones on the felt to bet"}
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Interactive Betting Felt & Controls */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Quick Sector Bets (French Call Bets) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#a6906a]">
                {es ? "Sectores:" : "Sectors:"}
              </span>
              <button
                type="button"
                disabled={spinning}
                onClick={() => placeSectorPreset(SECTOR_PRESETS.voisins)}
                className="px-2.5 py-1.5 rounded-lg bg-[#17120c] border border-[#d4af37]/30 hover:border-[#ffd966] text-[11px] font-bold text-[#ffe9a8] disabled:opacity-50"
              >
                {es ? "Vecinos del 0 (17)" : "Voisins du Zéro (17)"}
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => placeSectorPreset(SECTOR_PRESETS.tiers)}
                className="px-2.5 py-1.5 rounded-lg bg-[#17120c] border border-[#d4af37]/30 hover:border-[#ffd966] text-[11px] font-bold text-[#ffe9a8] disabled:opacity-50"
              >
                {es ? "Tercio (12)" : "Tiers (12)"}
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => placeSectorPreset(SECTOR_PRESETS.orphelins)}
                className="px-2.5 py-1.5 rounded-lg bg-[#17120c] border border-[#d4af37]/30 hover:border-[#ffd966] text-[11px] font-bold text-[#ffe9a8] disabled:opacity-50"
              >
                {es ? "Huérfanos (8)" : "Orphelins (8)"}
              </button>
            </div>

            {/* Classic European Green/Obsidian Felt Table */}
            <div className="w-full overflow-x-auto pb-1">
              <div className="min-w-[540px] rounded-2xl border-2 border-[#d4af37]/50 bg-gradient-to-b from-[#0b2a1c] via-[#082015] to-[#061810] p-2.5 sm:p-3.5 shadow-[inset_0_0_40px_rgba(0,0,0,0.65)]">
                {/* Top Grid: 0 + 3x12 Numbers + 2:1 Columns */}
                <div className="grid grid-cols-[44px_1fr_44px] gap-1.5">
                  {/* Zero (0) */}
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => placeBet({ type: "straight", value: 0 })}
                    className={`relative rounded-l-xl border font-mono font-black text-lg flex items-center justify-center transition-all ${
                      winNum === 0
                        ? "bg-emerald-500 border-[#fff3b0] text-black ring-2 ring-[#ffd966]"
                        : "bg-emerald-700/90 hover:bg-emerald-600 border-[#d4af37]/50 text-white"
                    }`}
                  >
                    0
                    {renderChipBadge(betsMap[betKey({ type: "straight", value: 0 })]?.amount)}
                  </button>

                  {/* 3x12 Number Cells */}
                  <div className="grid grid-rows-3 gap-1">
                    {BOARD_ROWS.map((row, rIdx) => (
                      <div key={rIdx} className="grid grid-cols-12 gap-1">
                        {row.map((num) => {
                          const c = getPocketColor(num);
                          const k = betKey({ type: "straight", value: num });
                          const isWin = winNum === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              disabled={spinning}
                              onClick={() => placeBet({ type: "straight", value: num })}
                              className={`relative h-10 sm:h-11 rounded-md border font-mono font-black text-xs sm:text-sm flex items-center justify-center transition-all ${
                                isWin
                                  ? "ring-2 ring-[#fff3b0] scale-105 z-10 bg-amber-400 text-[#1a1204] border-white"
                                  : c === "red"
                                  ? "bg-[#9e161d] hover:bg-[#c01d26] border-[#d4af37]/35 text-white"
                                  : "bg-[#12151c] hover:bg-[#1e2330] border-[#d4af37]/35 text-slate-100"
                              }`}
                            >
                              {num}
                              {renderChipBadge(betsMap[k]?.amount)}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* 2:1 Column Buttons (top=col 3, mid=col 2, bot=col 1) */}
                  <div className="grid grid-rows-3 gap-1">
                    {[3, 2, 1].map((colVal) => {
                      const k = betKey({ type: "column", value: colVal });
                      return (
                        <button
                          key={colVal}
                          type="button"
                          disabled={spinning}
                          onClick={() => placeBet({ type: "column", value: colVal })}
                          className="relative rounded-r-md border border-[#d4af37]/40 bg-[#0d3523] hover:bg-[#134730] text-[#ffe9a8] font-black text-[10px] flex items-center justify-center"
                        >
                          2:1
                          {renderChipBadge(betsMap[k]?.amount)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dozens Row */}
                <div className="grid grid-cols-3 gap-1.5 mt-1.5 pl-[50px] pr-[50px]">
                  {[
                    { value: 1, label: es ? "1ª DOCENA (1–12)" : "1ST 12 (1–12)" },
                    { value: 2, label: es ? "2ª DOCENA (13–24)" : "2ND 12 (13–24)" },
                    { value: 3, label: es ? "3ª DOCENA (25–36)" : "3RD 12 (25–36)" },
                  ].map((d) => {
                    const k = betKey({ type: "dozen", value: d.value });
                    return (
                      <button
                        key={d.value}
                        type="button"
                        disabled={spinning}
                        onClick={() => placeBet({ type: "dozen", value: d.value })}
                        className="relative h-9 rounded-lg border border-[#d4af37]/40 bg-[#0c3120] hover:bg-[#12452e] text-[#ffe9a8] font-black text-[11px] uppercase tracking-wider"
                      >
                        {d.label}
                        {renderChipBadge(betsMap[k]?.amount)}
                      </button>
                    );
                  })}
                </div>

                {/* Even-Money Outside Bets Row */}
                <div className="grid grid-cols-6 gap-1.5 mt-1.5 pl-[50px] pr-[50px]">
                  {[
                    { type: "low" as const, value: "low", label: "1 – 18", cls: "bg-[#0c3120] hover:bg-[#12452e]" },
                    { type: "even" as const, value: "even", label: es ? "PAR" : "EVEN", cls: "bg-[#0c3120] hover:bg-[#12452e]" },
                    { type: "red" as const, value: "red", label: es ? "ROJO" : "RED", cls: "bg-[#9e161d] hover:bg-[#be1b24]" },
                    { type: "black" as const, value: "black", label: es ? "NEGRO" : "BLACK", cls: "bg-[#12151c] hover:bg-[#1e2330]" },
                    { type: "odd" as const, value: "odd", label: es ? "IMPAR" : "ODD", cls: "bg-[#0c3120] hover:bg-[#12452e]" },
                    { type: "high" as const, value: "high", label: "19 – 36", cls: "bg-[#0c3120] hover:bg-[#12452e]" },
                  ].map((b) => {
                    const k = betKey({ type: b.type, value: b.value });
                    return (
                      <button
                        key={b.type}
                        type="button"
                        disabled={spinning}
                        onClick={() => placeBet({ type: b.type, value: b.value })}
                        className={`relative h-10 rounded-lg border border-[#d4af37]/45 text-white font-black text-[11px] uppercase tracking-wider ${b.cls}`}
                      >
                        {b.label}
                        {renderChipBadge(betsMap[k]?.amount)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Chip Rack + Spin Action Bar */}
            <div className="rounded-2xl border border-[#d4af37]/30 bg-[#130f0b]/95 p-3.5 sm:p-4 flex flex-col gap-3.5">
              {/* Chip Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {CHIPS.map((val) => {
                    const active = selectedChip === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          sound.play("chip");
                          setSelectedChip(val);
                        }}
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-dashed bg-gradient-to-b font-mono font-black text-xs flex items-center justify-center transition-transform ${
                          CHIP_STYLES[val]
                        } ${active ? "scale-110 ring-2 ring-[#ffd966] shadow-[0_0_16px_rgba(255,217,102,0.55)]" : "opacity-80 hover:opacity-100"}`}
                      >
                        {formatChipLabel(val)}
                      </button>
                    );
                  })}
                </div>

                {/* Utility Bet Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={spinning || undoStack.length === 0}
                    onClick={handleUndo}
                    title={es ? "Deshacer" : "Undo"}
                    className="h-9 px-2.5 rounded-xl bg-[#1c150e] border border-[#d4af37]/30 text-[#ffe9a8] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <FaUndo className="text-[11px]" />
                  </button>
                  <button
                    type="button"
                    disabled={spinning || betsList.length === 0}
                    onClick={handleClear}
                    title={es ? "Limpiar" : "Clear"}
                    className="h-9 px-2.5 rounded-xl bg-[#1c150e] border border-[#d4af37]/30 text-red-300 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <FaTrashAlt className="text-[11px]" />
                  </button>
                  <button
                    type="button"
                    disabled={spinning || Object.keys(lastBetsMap).length === 0}
                    onClick={handleRebet}
                    className="h-9 px-3 rounded-xl bg-[#1c150e] border border-[#d4af37]/30 text-[#ffe9a8] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <FaRedo className="text-[11px]" />
                    <span>{es ? "Repetir" : "Rebet"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={spinning || betsList.length === 0}
                    onClick={handleDouble}
                    className="h-9 px-3 rounded-xl bg-[#1c150e] border border-[#d4af37]/30 text-[#ffd966] font-mono text-xs font-black disabled:opacity-40"
                  >
                    2×
                  </button>
                </div>
              </div>

              {/* Total Stake + Primary Spin CTA */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-[#d4af37]/15">
                <div className="flex items-center justify-between sm:justify-start gap-4">
                  <div className="flex items-center gap-2">
                    <FaCoins className="text-[#ffd966]" />
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#9b8d6f] font-bold">
                        {es ? "Apuesta total" : "Total bet"}
                      </p>
                      <p className="text-base sm:text-lg font-mono font-black text-[#ffe9a8]">
                        <Monetary value={totalBet} />
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-[#9b8d6f] font-semibold">
                    {betsList.length} {es ? "posiciones" : "spots"}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={spinning || betsList.length === 0}
                  onClick={handleSpin}
                  className="cta-pulse h-12 px-8 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.18em] text-sm disabled:opacity-50 disabled:animate-none cursor-pointer"
                >
                  {spinning
                    ? es
                      ? "GIRANDO..."
                      : "SPINNING..."
                    : es
                    ? "GIRAR RULETA"
                    : "SPIN WHEEL"}
                </button>
              </div>
            </div>

            {/* Provably Fair Verification Bar */}
            {settledOutcome?.provablyFair && (
              <div className="rounded-xl border border-[#362a18] bg-[#0e0b08]/95 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-[#d4af37] font-bold">
                  <FaShieldAlt />
                  <span>Provably Fair SHA-256</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[#a6906a]">
                  <button
                    type="button"
                    onClick={() => copyValue("hash", settledOutcome.provablyFair.hash)}
                    className="inline-flex items-center gap-1 hover:text-[#ffe9a8]"
                  >
                    <span>Hash: {settledOutcome.provablyFair.hash.slice(0, 12)}…</span>
                    {copiedKey === "hash" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyValue("seed", settledOutcome.provablyFair.serverSeed)}
                    className="inline-flex items-center gap-1 hover:text-[#ffe9a8]"
                  >
                    <span>Seed: {settledOutcome.provablyFair.serverSeed.slice(0, 10)}…</span>
                    {copiedKey === "seed" ? <FaCheck className="text-emerald-400" /> : <FaCopy />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Roulette;
