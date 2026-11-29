import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaBolt,
  FaCheck,
  FaCoins,
  FaCopy,
  FaFire,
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

const VAULT_BG = "/images/slot/vault_backdrop.webp";
const BET_PRESETS = [10, 25, 50, 100, 250, 500, 1000];
const AUTO_OPTIONS = [10, 25, 50];

const SYM_ART: Record<string, { img: string; labelEs: string; labelEn: string; border: string; pay5?: number }> = {
  wild: { img: "/images/slot/wild.webp", labelEs: "León Wild", labelEn: "Lion Wild", border: "border-[#fff2b2]", pay5: 34 },
  caesar: { img: "/images/slot/crown.webp", labelEs: "Corona César", labelEn: "Caesar Crown", border: "border-[#ffd966]/75", pay5: 17 },
  helm: { img: "/images/slot/hakkero.webp", labelEs: "Yelmo", labelEn: "Helm", border: "border-amber-400/65", pay5: 9.5 },
  gladius: { img: "/images/slot/yin.webp", labelEs: "Gladius", labelEn: "Gladius", border: "border-orange-400/60", pay5: 6.0 },
  emerald: { img: "/images/slot/lily.webp", labelEs: "Esmeralda", labelEn: "Emerald", border: "border-emerald-400/60", pay5: 3.2 },
  sapphire: { img: "/images/slot/shangai.webp", labelEs: "Zafiro", labelEn: "Sapphire", border: "border-sky-400/60", pay5: 2.15 },
  ruby: { img: "/images/slot/red.webp", labelEs: "Rubí", labelEn: "Ruby", border: "border-red-400/60", pay5: 1.45 },
};

const POOL_SYMS = ["caesar", "helm", "gladius", "emerald", "sapphire", "ruby", "wild", "coin"];
const randomHoldCell = (): ReelCellItem => {
  const sym = POOL_SYMS[Math.floor(Math.random() * POOL_SYMS.length)];
  if (sym === "coin") return { sym: "coin", mult: [1, 2, 3, 5][Math.floor(Math.random() * 4)], tier: "coin" };
  return { sym };
};

const INITIAL_HOLD_GRID: ReelCellItem[] = [
  { sym: "caesar" }, { sym: "coin", mult: 3, tier: "coin" }, { sym: "helm" }, { sym: "coin", mult: 5, tier: "coin" }, { sym: "ruby" },
  { sym: "emerald" }, { sym: "wild" }, { sym: "coin", mult: 30, tier: "mini" }, { sym: "sapphire" }, { sym: "gladius" },
  { sym: "coin", mult: 2, tier: "coin" }, { sym: "ruby" }, { sym: "caesar" }, { sym: "coin", mult: 100, tier: "major" }, { sym: "emerald" },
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

const HoldWinSlot = () => {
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
  const [grid, setGrid] = useState<ReelCellItem[]>(INITIAL_HOLD_GRID);
  const [winLines, setWinLines] = useState<{ lineNumber: number; mult: number; cells: number[] }[]>([]);
  const [anticipationCols, setAnticipationCols] = useState<Set<number>>(new Set());

  // Hold & Win Vault Feature State
  const [inBonus, setInBonus] = useState<boolean>(false);
  const [lockedBoard, setLockedBoard] = useState<({ mult: number; tier: string } | null)[]>([]);
  const [respinsLeft, setRespinsLeft] = useState<number>(3);
  const [newCoinIndices, setNewCoinIndices] = useState<Set<number>>(new Set());
  const [grandHit, setGrandHit] = useState<boolean>(false);
  const [introSplash, setIntroSplash] = useState<string | null>(null);

  const [runningWin, setRunningWin] = useState<number>(0);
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
  const earlyCoinCountRef = useRef<number>(0);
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
        sets[idx % 5].add(Math.floor(idx / 5));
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

    if (colIdx === 2 && earlyCoinCountRef.current >= 3) {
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

  const renderCoinMedallion = useCallback(
    (mult: number, tier?: string, isNew?: boolean) => {
      const isMajor = tier === "major";
      const isMini = tier === "mini";
      return (
        <div
          className={`w-full h-full rounded-full border-2 flex flex-col items-center justify-center relative overflow-hidden shadow-[0_0_18px_rgba(255,215,0,0.55)] ${
            isMajor
              ? "bg-gradient-to-b from-rose-200 via-red-600 to-red-950 border-[#fff2b2] text-white"
              : isMini
              ? "bg-gradient-to-b from-emerald-200 via-emerald-600 to-emerald-950 border-[#fff2b2] text-white"
              : "bg-gradient-to-b from-[#fff7cc] via-[#d4af37] to-[#6e4b0a] border-[#fffbe6] text-[#1a1204]"
          } ${isNew ? "ring-2 ring-white scale-105" : ""}`}
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.45),transparent_55%)] pointer-events-none" />
          {(isMajor || isMini) && (
            <span className="relative text-[7px] sm:text-[9px] font-black uppercase tracking-widest leading-none">
              {isMajor ? "MAJOR" : "MINI"}
            </span>
          )}
          <span className="relative font-mono font-black text-xs sm:text-base leading-tight">
            ${Math.floor(mult * bet)}
          </span>
        </div>
      );
    },
    [bet]
  );

  const renderBaseCell = useCallback(
    (cell: ReelCellItem, ctx: { isWin: boolean }) => {
      if (cell.sym === "coin") {
        return (
          <div className="w-full h-full rounded-xl border-2 border-[#ffd966] bg-[#1c1305] p-1 flex items-center justify-center">
            {renderCoinMedallion(cell.mult || 1, cell.tier)}
          </div>
        );
      }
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
        </div>
      );
    },
    [es, renderCoinMedallion]
  );

  const handleSpinOrSlam = useCallback(async () => {
    if (spinning) {
      if (resultReady && !inBonus) setSlamStopSeq((s) => s + 1);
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
    setInBonus(false);
    setGrandHit(false);
    setBigWinModal(null);
    setRunningWin(0);
    setWinLines([]);
    setNewCoinIndices(new Set());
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
      const res = await spinSlotMachine("holdwin", cleanBet);
      if (!mountedRef.current) return;
      setLastOutcome(res);

      let earlyCoins = 0;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          if (res.baseSpin.grid[r * 5 + c]?.sym === "coin") earlyCoins++;
        }
      }
      earlyCoinCountRef.current = earlyCoins;

      await new Promise<void>((resolve) => {
        resolveReelWaitRef.current = resolve;
        setGrid(res.baseSpin.grid);
        setResultReady(true);
      });
      if (!mountedRef.current) return;

      setWinLines(res.baseSpin.winLines || []);
      setRunningWin(Math.floor(res.baseSpin.baseLineMult * cleanBet * 100) / 100);

      // Trigger Hold & Win Vault Feature (5+ Golden Coins)!
      if (res.triggeredHoldWin && res.holdWinBonus && mountedRef.current) {
        setAutoRemaining(0);
        sound.play("bonus");
        fxRef.current?.celebrationBurst("#ffd966", 1.35);
        setIntroSplash(
          es ? "🏆 ¡BÓVEDA HOLD & WIN · 3 RESPINS!" : "🏆 HOLD & WIN VAULT · 3 RESPINS!"
        );
        await sleep(turbo ? 700 : 1350);
        setIntroSplash(null);

        setInBonus(true);
        const initLocked = res.baseSpin.grid.map((c: ReelCellItem) =>
          c.sym === "coin" ? { mult: c.mult || 1, tier: c.tier || "coin" } : null
        );
        setLockedBoard(initLocked);
        setRespinsLeft(3);
        await sleep(turbo ? 320 : 620);

        const cab = cabinetRef.current;
        for (const step of res.holdWinBonus.steps) {
          if (!mountedRef.current) break;
          setLockedBoard(step.locked);
          setRespinsLeft(step.respinsLeft);
          setNewCoinIndices(new Set(step.newIndices));

          if (step.newIndices.length > 0) {
            sound.play("coinLock", step.stepNumber);
            if (cab) {
              for (const idx of step.newIndices) {
                const col = idx % 5;
                const row = Math.floor(idx / 5);
                const c = step.locked[idx];
                const color = c?.tier === "major" ? "#fb7185" : c?.tier === "mini" ? "#34d399" : "#ffd966";
                fxRef.current?.coinImpact(
                  ((col + 0.5) / 5) * cab.clientWidth,
                  ((row + 0.5) / 3) * cab.clientHeight,
                  color,
                  c?.tier === "major" || c?.tier === "mini"
                );
              }
            }
          } else {
            sound.play("reelStop");
          }

          const sumMult = step.locked.reduce((acc: number, c: any) => acc + (c ? c.mult : 0), 0);
          setRunningWin(Math.floor((res.baseSpin.baseLineMult + sumMult) * cleanBet * 100) / 100);
          await sleep(turbo ? 340 : 660);
        }

        if (res.holdWinBonus.grandWon && mountedRef.current) {
          setGrandHit(true);
          fxRef.current?.celebrationBurst("#fff3b0", 1.8);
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
        if (res.totalMultiplier >= 8 || res.triggeredHoldWin) {
          setAutoRemaining(0);
          sound.play("bigWin");
          coinRainEmitter.trigger(res.holdWinBonus?.grandWon ? 110 : 75);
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
  }, [spinning, resultReady, inBonus, isLogged, bet, turbo, es, i18n.language, toogleUserFlow, toogleUserData]);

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

  const lockedCount = lockedBoard.filter(Boolean).length;
  const hasAnyWin = !spinning && !inBonus && winLines.length > 0;

  return (
    <div className="relative w-full max-w-[1200px] mx-auto rounded-[1.85rem] border-2 border-[#d4af37]/60 bg-[#0d0a06] shadow-[0_28px_75px_rgba(0,0,0,0.95)] overflow-hidden">
      {bigWinModal && (
        <BigWinAlert
          value={bigWinModal.payout}
          betAmount={bigWinModal.bet}
          gameName={es ? "Oro del Imperio Hold & Win" : "Empire Gold Hold & Win"}
          emblemImg="/images/slot/crown.webp"
          onClose={() => setBigWinModal(null)}
        />
      )}

      {/* Vault Backdrop */}
      <img
        src={VAULT_BG}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover opacity-44 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 22%, rgba(245,158,11,0.22), transparent 68%), linear-gradient(180deg, rgba(14,10,6,0.48) 0%, rgba(10,8,5,0.95) 100%)",
        }}
      />

      {/* Flanking Pure-Radial Braziers */}
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute left-[2%] top-[44%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.36) 0%, rgba(212,175,55,0.14) 48%, transparent 72%)",
        }}
      />
      <div
        aria-hidden="true"
        className="slot-brazier-flame hidden md:block absolute right-[2%] top-[44%] w-48 h-48 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(251,146,60,0.36) 0%, rgba(212,175,55,0.14) 48%, transparent 72%)",
        }}
      />

      {/* Header + Live Metallic Jackpot Pillars */}
      <div className="relative z-10 px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/30 bg-[#15100a]/92 md:backdrop-blur-md flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src="/images/slot/chalice.webp"
              alt="Empire Gold"
              width={44}
              height={44}
              decoding="async"
              className="w-11 h-11 rounded-xl border-2 border-[#ffd966]/75 shadow-[0_0_16px_rgba(212,175,55,0.5)] object-cover shrink-0"
            />
            <div>
              <h2 className="text-base sm:text-xl font-black uppercase tracking-[0.12em] gold-text leading-tight">
                {es ? "Oro del Imperio · Hold & Win" : "Empire Gold · Hold & Win"}
              </h2>
              <p className="text-[11px] text-[#c8bba0] font-semibold">
                {es
                  ? "5+ Monedas bloquean la bóveda · 3 Respins reiniciables · 15 monedas = GRAND 500×"
                  : "5+ Coins lock the vault · 3 Resetting Respins · 15 coins = GRAND 500×"}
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

        {/* 3 Metallic Jackpot Pillars */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="relative overflow-hidden rounded-xl border border-emerald-400/55 bg-gradient-to-b from-emerald-950/95 to-[#08150f] px-3 py-2 text-center shadow-[inset_0_1px_0_rgba(167,243,208,0.2)]">
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.22em] text-emerald-300">
              MINI · 30×
            </p>
            <p className="font-mono font-black text-sm sm:text-xl text-white">
              <Monetary value={bet * 30} />
            </p>
          </div>
          <div className="relative overflow-hidden rounded-xl border border-red-400/65 bg-gradient-to-b from-red-950/95 to-[#180708] px-3 py-2 text-center shadow-[inset_0_1px_0_rgba(254,202,202,0.2)]">
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.22em] text-red-300">
              MAJOR · 100×
            </p>
            <p className="font-mono font-black text-sm sm:text-xl text-white">
              <Monetary value={bet * 100} />
            </p>
          </div>
          <div
            className={`relative overflow-hidden rounded-xl border-2 border-[#ffd966] bg-gradient-to-b from-[#4d3408] via-[#2b1b04] to-[#170e02] px-3 py-2 text-center shadow-[0_0_24px_rgba(212,175,55,0.35)] ${
              grandHit ? "ring-2 ring-white" : ""
            }`}
          >
            <div
              className="slot-wild-sheen absolute inset-y-0 -left-1/2 w-1/2 pointer-events-none"
              style={{
                background: "linear-gradient(90deg, transparent, rgba(255,248,200,0.28), transparent)",
              }}
            />
            <p className="relative text-[9px] sm:text-[10px] font-black uppercase tracking-[0.22em] text-[#ffe9a8]">
              👑 GRAND · 500×
            </p>
            <p className="relative font-mono font-black text-sm sm:text-xl text-[#fff5c2]">
              <Monetary value={bet * 500} />
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-6 items-start">
        <div className="lg:col-span-9 flex flex-col gap-3.5">
          {/* Vault Hold & Win Status Bar */}
          {inBonus && (
            <div className="rounded-xl border-2 border-[#ffd966] bg-gradient-to-r from-[#3a2507] via-[#5c390a] to-[#3a2507] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-[0_0_24px_rgba(212,175,55,0.4)]">
              <span className="inline-flex items-center gap-2 font-black uppercase tracking-wider text-xs sm:text-sm text-[#fff5cc]">
                <FaFire className="text-orange-400" />
                {grandHit
                  ? es
                    ? "👑 ¡GRAND JACKPOT IMPERIAL CONQUISTADO!"
                    : "👑 GRAND IMPERIAL JACKPOT WON!"
                  : es
                  ? `BÓVEDA ACTIVA · ${lockedCount}/15 MONEDAS`
                  : `VAULT ACTIVE · ${lockedCount}/15 COINS`}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase text-[#ffe9a8]">RESPINS</span>
                {[1, 2, 3].map((pip) => (
                  <span
                    key={pip}
                    className={`w-3.5 h-3.5 rounded-full border transition-all ${
                      pip <= respinsLeft
                        ? "bg-[#ffd966] border-white shadow-[0_0_10px_rgba(255,217,102,0.9)] scale-110"
                        : "bg-[#1a1104] border-[#5c4318]"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Ornate 5x3 Golden Vault Cabinet */}
          <div className="relative rounded-2xl border-2 border-[#d4af37]/75 bg-gradient-to-b from-[#2e200a] via-[#120d06] to-[#080603] shadow-[0_20px_55px_rgba(0,0,0,0.92)] overflow-hidden">
            {/* Marquee Header */}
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
                {inBonus ? `VAULT · ${lockedCount} / 15` : "AURUM · HOLD & WIN"}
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

            <div ref={cabinetRef} className="relative bg-[#070503] px-1.5 sm:px-3 py-2">
              <SlotCanvasFX ref={fxRef} />

              <AnimatePresence>
                {introSplash && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.15 }}
                    className="absolute inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
                  >
                    <div className="rounded-3xl border-2 border-[#ffd966] bg-gradient-to-b from-[#4f3407] via-[#241603] to-[#120b02] px-7 py-5 text-center shadow-[0_0_60px_rgba(212,175,55,0.65)]">
                      <p className="text-xl sm:text-3xl font-black uppercase tracking-[0.14em] gold-text">
                        {introSplash}
                      </p>
                      <p className="text-xs sm:text-sm text-amber-200 font-bold mt-1">
                        {es
                          ? "Cada nueva moneda reinicia los Respins a 3"
                          : "Every new coin resets Respins back to 3"}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {inBonus ? (
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 p-1">
                  {lockedBoard.map((entry, idx) => {
                    const isNew = newCoinIndices.has(idx);
                    return (
                      <motion.div
                        key={`vault-${idx}-${entry ? entry.mult : "empty"}`}
                        initial={isNew ? { scale: 1.35, opacity: 0.5 } : false}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 280, damping: 18 }}
                        style={{ height: `${cellHeight}px` }}
                        className={`rounded-xl border-2 p-1.5 flex items-center justify-center ${
                          entry
                            ? "border-[#ffd966] bg-[#1f1506] shadow-[0_0_18px_rgba(212,175,55,0.45)]"
                            : "border-[#2e2315] bg-[#0c0905]"
                        }`}
                      >
                        {entry ? (
                          renderCoinMedallion(entry.mult, entry.tier, isNew)
                        ) : (
                          <span className="text-[#4a3b24] text-xs font-black">⚜</span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-5 relative">
                  {[0, 1, 2, 3, 4].map((col) => {
                    const colCells: [ReelCellItem, ReelCellItem, ReelCellItem] = [
                      grid[0 * 5 + col],
                      grid[1 * 5 + col],
                      grid[2 * 5 + col],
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
                          winningRows={winningRowsByCol[col]}
                          hasAnyWin={hasAnyWin}
                          cellHeight={cellHeight}
                          randomCell={randomHoldCell}
                          renderCell={renderBaseCell}
                          onReelStopped={handleReelStopped}
                        />
                        {col !== 4 && (
                          <div className="absolute right-0 inset-y-0 w-[2px] bg-gradient-to-b from-[#2e2108] via-[#d4af37]/65 to-[#2e2108] pointer-events-none z-10" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {!inBonus && (
                <>
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-9 z-20"
                    style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)" }}
                  />
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-9 z-20"
                    style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85), transparent)" }}
                  />
                </>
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
                    gameName={es ? "Oro del Imperio Hold & Win" : "Empire Gold Hold & Win"}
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
                  <FaCoins className="text-[#ffd966]" /> ${bet} · 15 {es ? "líneas + Bóveda" : "lines + Vault"}
                </span>
              </div>

              <button
                type="button"
                disabled={(spinning && !resultReady) || inBonus}
                onClick={handleSpinOrSlam}
                className="cta-pulse h-12 px-8 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm disabled:opacity-55 disabled:animate-none cursor-pointer"
              >
                {inBonus
                  ? es
                    ? "BÓVEDA ACTIVA..."
                    : "VAULT ACTIVE..."
                  : spinning
                  ? es
                    ? "PARAR"
                    : "STOP"
                  : es
                  ? "GIRAR BÓVEDA"
                  : "SPIN VAULT"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Paytable & Provably Fair */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#14100b]/95 p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ffe9a8] pb-2 border-b border-[#d4af37]/20">
              <FaTrophy className="text-[#ffd966]" />
              <span>{es ? "Reliquias (5 en línea)" : "Relics (5-of-a-Kind)"}</span>
            </div>
            {["wild", "caesar", "helm", "gladius", "emerald", "sapphire", "ruby"].map((k) => {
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
            <div className="mt-1 p-2.5 rounded-xl bg-amber-950/50 border border-[#d4af37]/40 text-[10px] text-[#ffe9a8] leading-relaxed">
              🏆{" "}
              {es
                ? "5+ Monedas de Oro activan Hold & Win. Cada moneda nueva reinicia a 3 Respins. ¡Llená las 15 celdas para el GRAND 500×!"
                : "5+ Gold Coins trigger Hold & Win. Every new coin resets Respins to 3. Fill all 15 vaults for the 500× GRAND!"}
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

export default HoldWinSlot;
