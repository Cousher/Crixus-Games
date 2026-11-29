import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaCoins,
  FaCrown,
  FaDoorOpen,
  FaPlus,
  FaRobot,
  FaTrophy,
  FaUsers,
} from "react-icons/fa";
import UserContext from "../../UserContext";
import Monetary from "../../components/Monetary";
import { resolveAvatarUrl } from "../../utils/avatarUrl";
import ShareWinButton from "../../components/ShareWinButton";
import ProvablyFairBar from "../../components/ProvablyFairBar";
import SocketConnection from "../../services/socket";
import sound from "../../services/sound";
import { coinRainEmitter } from "../../components/CoinRain";
import { translateApiMessage } from "../../services/apiMessageI18n";
import PlayingCard, { CardModel } from "./PlayingCard";

const POKER_BG = "/images/poker/poker_room_bg.webp";

interface SeatView {
  seatIndex: number;
  userId: string;
  username: string;
  profilePicture: string;
  level: number;
  isBot: boolean;
  botStyle: string | null;
  chips: number;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  roundBet: number;
  lastAction: string | null;
  pendingStand: boolean;
  hasCards: boolean;
  shownCards: CardModel[] | null;
  handLabelEs: string | null;
  handLabelEn: string | null;
}

interface WinnerView {
  seatIndex: number;
  userId: string;
  username: string;
  amount: number;
  wonByFold: boolean;
  handNameEs: string;
  handNameEn: string;
  bestCards: CardModel[];
}

interface PokerTableState {
  tableId: string;
  nameEs: string;
  nameEn: string;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  defaultBuyIn: number;
  desiredBots: number;
  handNumber: number;
  phase: "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown";
  dealerSeat: number;
  sbSeat: number;
  bbSeat: number;
  activeSeat: number;
  turnEndsAt: number;
  pot: number;
  currentBet: number;
  minRaise: number;
  communityCards: CardModel[];
  handHash: string | null;
  lastWinners: WinnerView[];
  lastReveal: { hash: string; serverSeed: string; handNumber: number } | null;
  recentLog: { id: number; es: string; en: string }[];
  seats: (SeatView | null)[];
}

interface LobbyItem {
  tableId: string;
  nameEs: string;
  nameEn: string;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  defaultBuyIn: number;
  humans: number;
  bots: number;
  totalSeated: number;
  maxSeats: number;
  phase: string;
}

interface PrivateHolePayload {
  tableId: string;
  handNumber: number;
  seatIndex: number;
  cards: CardModel[];
  currentHandEs: string | null;
  currentHandEn: string | null;
}

const ACTION_BADGES: Record<string, { es: string; en: string; cls: string }> = {
  SB: { es: "SB", en: "SB", cls: "bg-slate-800 text-slate-200 border-slate-500" },
  BB: { es: "BB", en: "BB", cls: "bg-amber-900/90 text-amber-200 border-amber-500" },
  check: { es: "PASA", en: "CHECK", cls: "bg-sky-900/90 text-sky-200 border-sky-400" },
  call: { es: "IGUALA", en: "CALL", cls: "bg-emerald-900/90 text-emerald-200 border-emerald-400" },
  raise: { es: "SUBE", en: "RAISE", cls: "bg-amber-700/95 text-[#fff6cc] border-[#ffd966]" },
  allin: { es: "ALL-IN", en: "ALL-IN", cls: "bg-red-700 text-white border-red-300" },
  fold: { es: "FOLD", en: "FOLD", cls: "bg-zinc-900 text-zinc-400 border-zinc-600" },
  timeout_fold: { es: "TIEMPO", en: "TIMEOUT", cls: "bg-zinc-900 text-zinc-400 border-zinc-600" },
};

const PHASE_LABELS: Record<PokerTableState["phase"], { es: string; en: string }> = {
  waiting: { es: "ESPERANDO", en: "WAITING" },
  preflop: { es: "PRE-FLOP", en: "PRE-FLOP" },
  flop: { es: "FLOP", en: "FLOP" },
  turn: { es: "TURN", en: "TURN" },
  river: { es: "RIVER", en: "RIVER" },
  showdown: { es: "DEFINICIÓN", en: "SHOWDOWN" },
};

const cardKey = (c: CardModel) => `${c.rank}-${c.suit}`;

const PokerHoldem = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow } = useContext(UserContext);
  const socket = useMemo(() => SocketConnection.getInstance(), []);

  const [selectedTableId, setSelectedTableId] = useState<string>("bronze");
  const [lobby, setLobby] = useState<LobbyItem[]>([]);
  const [table, setTable] = useState<PokerTableState | null>(null);
  const [holeData, setHoleData] = useState<PrivateHolePayload | null>(null);
  const [buyIn, setBuyIn] = useState<number>(500);
  const [raiseAmount, setRaiseAmount] = useState<number>(20);
  const [busy, setBusy] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const prevBoardLenRef = useRef<number>(0);
  const prevHandNumRef = useRef<number>(0);
  const prevPhaseRef = useRef<string>("waiting");

  const myUserId = userData?.id ? String(userData.id) : null;

  const mySeat = useMemo(() => {
    if (!table || !myUserId) return null;
    return table.seats.find((s) => s && !s.isBot && s.userId === myUserId) || null;
  }, [table, myUserId]);

  const isMyTurn = Boolean(
    table &&
      mySeat &&
      table.activeSeat === mySeat.seatIndex &&
      ["preflop", "flop", "turn", "river"].includes(table.phase)
  );

  // Sync buyIn default whenever user switches arena tier
  useEffect(() => {
    if (!table) return;
    setBuyIn((prev) => {
      if (prev >= table.minBuyIn && prev <= table.maxBuyIn) return prev;
      return table.defaultBuyIn;
    });
  }, [table?.tableId, table?.minBuyIn, table?.maxBuyIn, table?.defaultBuyIn]);

  // Lightweight 4Hz turn timer only while a turn countdown is active
  useEffect(() => {
    if (!table || !table.turnEndsAt || table.activeSeat < 0) return;
    const tick = () => {
      if (!document.hidden) setNowMs(Date.now());
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [table?.turnEndsAt, table?.activeSeat]);

  // Keep raise slider bounded to legal [minLegalRaise .. maxTotalBet] whenever it becomes our turn
  const toCall = mySeat && table ? Math.max(0, table.currentBet - mySeat.roundBet) : 0;
  const maxTotalBet = mySeat ? mySeat.roundBet + mySeat.chips : 0;
  const minLegalRaise = table
    ? Math.min(maxTotalBet, Math.max(table.bigBlind, table.currentBet + table.minRaise))
    : 20;

  useEffect(() => {
    if (isMyTurn) {
      setRaiseAmount(minLegalRaise);
      sound.play("notify");
    }
  }, [isMyTurn, minLegalRaise, table?.handNumber, table?.phase]);

  // Socket subscriptions
  useEffect(() => {
    const onLobby = (items: LobbyItem[]) => {
      if (Array.isArray(items)) setLobby(items);
    };

    const onState = (next: PokerTableState) => {
      if (!next || next.tableId !== selectedTableId) return;

      // Audio cues for dealing, streets, and showdown victory
      if (next.handNumber !== prevHandNumRef.current && next.phase === "preflop") {
        prevHandNumRef.current = next.handNumber;
        prevBoardLenRef.current = 0;
        sound.play("cardDeal");
      }
      if (next.communityCards.length > prevBoardLenRef.current) {
        prevBoardLenRef.current = next.communityCards.length;
        sound.play("cardFlip");
      }
      if (next.phase === "showdown" && prevPhaseRef.current !== "showdown") {
        const iWon = myUserId && next.lastWinners.some((w) => w.userId === myUserId);
        if (iWon) {
          const myWin = next.lastWinners.find((w) => w.userId === myUserId);
          sound.play(myWin && myWin.amount >= next.bigBlind * 12 ? "bigWin" : "win");
          coinRainEmitter.trigger(myWin && myWin.amount >= next.bigBlind * 12 ? 60 : 28);
        } else if (next.lastWinners.length > 0) {
          sound.play("coins");
        }
      }

      prevPhaseRef.current = next.phase;
      setTable(next);
    };

    const onHole = (payload: PrivateHolePayload) => {
      if (payload && payload.tableId === selectedTableId) {
        setHoleData(payload);
      }
    };

    const onStoodUp = (payload: { refunded: number; reason: string }) => {
      setHoleData(null);
      if (payload.reason === "busted") {
        toast.info(es ? "Te quedaste sin fichas en la mesa. Podés volver a sentarte." : "Out of chips at the table. You can re-sit anytime.", {
          theme: "dark",
        });
      } else if (payload.refunded > 0) {
        toast.success(
          es ? `Saliste de la mesa · +$${payload.refunded} devueltos a tu saldo` : `Left table · +$${payload.refunded} returned to wallet`,
          { theme: "dark" }
        );
      }
    };

    const joinCurrent = () => {
      socket.emit("poker:lobby");
      socket.emit("poker:joinTable", { tableId: selectedTableId });
    };

    socket.on("poker:lobbyState", onLobby);
    socket.on("poker:state", onState);
    socket.on("poker:holeCards", onHole);
    socket.on("poker:stoodUp", onStoodUp);
    socket.on("connect", joinCurrent);
    joinCurrent();

    return () => {
      socket.off("poker:lobbyState", onLobby);
      socket.off("poker:state", onState);
      socket.off("poker:holeCards", onHole);
      socket.off("poker:stoodUp", onStoodUp);
      socket.off("connect", joinCurrent);
    };
  }, [socket, selectedTableId, myUserId, es]);

  const handleSit = (seatIndex?: number) => {
    if (busy || !table) return;
    if (!isLogged) {
      toogleUserFlow(true);
      return;
    }
    const cleanBuyIn = Math.max(table.minBuyIn, Math.min(table.maxBuyIn, Math.floor(buyIn)));
    if (userData && cleanBuyIn > Number(userData.walletBalance ?? 0)) {
      toast.error(es ? "Saldo insuficiente para este buy-in" : "Insufficient balance for this buy-in", {
        theme: "dark",
      });
      return;
    }

    setBusy(true);
    sound.play("chip");
    socket.emit("poker:sit", { tableId: table.tableId, seatIndex, buyIn: cleanBuyIn }, (res: any) => {
      setBusy(false);
      if (!res?.ok) {
        toast.error(
          translateApiMessage(res?.message, es ? "No pudiste sentarte en la mesa" : "Could not sit at the table", i18n.language),
          { theme: "dark" }
        );
      }
    });
  };

  const handleStand = () => {
    if (busy || !table) return;
    setBusy(true);
    socket.emit("poker:stand", { tableId: table.tableId }, (res: any) => {
      setBusy(false);
      if (!res?.ok) {
        toast.error(
          translateApiMessage(res?.message, es ? "No pudiste salir de la mesa" : "Could not leave table", i18n.language),
          { theme: "dark" }
        );
      } else if (res.pending) {
        toast.info(es ? "Vas a salir automáticamente al terminar esta mano" : "You will stand up after this hand finishes", {
          theme: "dark",
        });
      }
    });
  };

  const handleRebuy = () => {
    if (busy || !table || !mySeat) return;
    const roomLeft = table.maxBuyIn - mySeat.chips;
    const add = Math.min(roomLeft, table.defaultBuyIn);
    if (add < table.bigBlind) return;
    setBusy(true);
    sound.play("chip");
    socket.emit("poker:rebuy", { tableId: table.tableId, amount: add }, (res: any) => {
      setBusy(false);
      if (res?.ok) {
        toast.success(
          es
            ? `+$${add.toLocaleString("es-AR")} agregados a tu stack`
            : `+$${add.toLocaleString("en-US")} added to your stack`,
          { theme: "dark" }
        );
      } else {
        toast.error(
          translateApiMessage(res?.message, es ? "No se pudo recargar fichas" : "Could not rebuy chips", i18n.language),
          { theme: "dark" }
        );
      }
    });
  };

  const handleSetBots = (count: number) => {
    if (!table) return;
    sound.play("chip");
    socket.emit("poker:setBots", { tableId: table.tableId, count }, (res: any) => {
      if (!res?.ok && res?.message) {
        toast.info(
          translateApiMessage(
            res.message,
            es ? "Sentate en la mesa para configurar los Bots Gladiadores" : "Sit at the table to adjust Gladiator Bots",
            i18n.language
          ),
          { theme: "dark" }
        );
      }
    });
  };

  const sendAction = (action: "fold" | "check" | "call" | "raise" | "allin", amount = 0) => {
    if (!table || !isMyTurn) return;
    if (action === "fold") sound.play("cardDeal");
    else if (action === "check") sound.play("click");
    else sound.play("chip");
    socket.emit("poker:action", { tableId: table.tableId, action, amount });
  };

  // Highlight winning cards during showdown
  const bestCardKeys = useMemo(() => {
    const s = new Set<string>();
    if (table?.phase === "showdown") {
      for (const w of table.lastWinners) {
        for (const c of w.bestCards || []) s.add(cardKey(c));
      }
    }
    return s;
  }, [table?.phase, table?.lastWinners]);

  const winnerSeatSet = useMemo(
    () => new Set((table?.lastWinners || []).map((w) => w.seatIndex)),
    [table?.lastWinners]
  );

  // Rotate seat rendering so mySeat always appears at bottom-center (slot 0), opponents clockwise around top!
  const rotatedSeats = useMemo(() => {
    const raw = table?.seats || Array(6).fill(null);
    const anchor = mySeat ? mySeat.seatIndex : 0;
    return Array.from({ length: 6 }, (_, relIdx) => {
      const seatIndex = (anchor + relIdx) % 6;
      return { seatIndex, seat: raw[seatIndex] as SeatView | null };
    });
  }, [table?.seats, mySeat]);

  const turnRemainingSec =
    table && table.turnEndsAt > nowMs ? Math.ceil((table.turnEndsAt - nowMs) / 1000) : 0;

  const myCards =
    mySeat && holeData && holeData.seatIndex === mySeat.seatIndex && holeData.cards.length === 2
      ? holeData.cards
      : mySeat?.shownCards || [];

  const renderSeatCard = (seatIndex: number, seat: SeatView | null, isHeroSlot = false) => {
    if (!seat) {
      return (
        <button
          type="button"
          disabled={busy || Boolean(mySeat)}
          onClick={() => handleSit(seatIndex)}
          className={`flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#d4af37]/35 bg-[#0f0c09]/85 hover:border-[#ffd966] hover:bg-[#1a140d]/90 px-3 py-3 text-center transition-all disabled:opacity-50 ${
            isHeroSlot ? "w-full max-w-[260px] mx-auto" : "w-full"
          }`}
        >
          <span className="w-7 h-7 rounded-full bg-[#1f170d] border border-[#d4af37]/40 text-[#ffd966] flex items-center justify-center text-xs">
            <FaPlus />
          </span>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#c8bba0]">
            {mySeat ? (es ? "Asiento libre" : "Open Seat") : es ? `Sentate #${seatIndex + 1}` : `Sit #${seatIndex + 1}`}
          </span>
        </button>
      );
    }

    const isActiveTurn = table?.activeSeat === seatIndex;
    const isDealer = table?.dealerSeat === seatIndex;
    const isWinner = table?.phase === "showdown" && winnerSeatSet.has(seatIndex);
    const isMe = !seat.isBot && myUserId === seat.userId;
    const badge = seat.lastAction ? ACTION_BADGES[seat.lastAction] : null;
    const cardsToShow: CardModel[] | null = isMe
      ? myCards.length === 2
        ? myCards
        : null
      : seat.shownCards;

    return (
      <div
        className={`relative rounded-2xl border-2 px-2.5 py-2 sm:px-3 sm:py-2.5 transition-colors ${
          isWinner
            ? "bg-gradient-to-b from-[#2f2309]/95 to-[#161005]/95 border-[#ffd966] shadow-[0_0_24px_rgba(255,217,102,0.55)]"
            : isActiveTurn
            ? "bg-[#1a140c]/95 border-[#ffd966] shadow-[0_0_18px_rgba(212,175,55,0.45)]"
            : seat.folded
            ? "bg-[#100d0a]/80 border-[#2b2218] opacity-60"
            : "bg-[#130f0b]/95 border-[#3d2f1c]"
        } ${isHeroSlot ? "w-full max-w-[360px] mx-auto" : "w-full"}`}
      >
        {/* Dealer Button Puck */}
        {isDealer && (
          <span
            title={es ? "Repartidor (Dealer)" : "Dealer"}
            className="absolute -top-2.5 -left-2 w-6 h-6 rounded-full bg-gradient-to-b from-[#fff5cc] to-[#d4af37] border-2 border-[#1a1204] text-[#1a1204] font-black text-[10px] flex items-center justify-center shadow-lg z-20"
          >
            D
          </span>
        )}

        {/* Turn Countdown Pill */}
        {isActiveTurn && turnRemainingSec > 0 && (
          <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-[#ffd966] text-[#1a1204] font-mono font-black text-[10px] shadow z-20">
            {turnRemainingSec}s
          </span>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={resolveAvatarUrl(seat.profilePicture)}
              alt={seat.username}
              width={32}
              height={32}
              decoding="async"
              className="w-8 h-8 rounded-full object-cover border border-[#d4af37]/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-black text-xs text-[#fff4d6] truncate">{seat.username}</span>
                {seat.isBot && (
                  <span className="px-1.5 py-[1px] rounded bg-amber-950 border border-[#d4af37]/40 text-[9px] font-black text-[#ffd966] uppercase">
                    BOT
                  </span>
                )}
              </div>
              <p className="font-mono font-black text-xs text-emerald-300">
                <Monetary value={seat.chips} />
              </p>
            </div>
          </div>

          {/* Hole Cards */}
          <div className="flex items-center -space-x-2 shrink-0">
            {cardsToShow && cardsToShow.length === 2 ? (
              cardsToShow.map((c, idx) => (
                <PlayingCard
                  key={`${table?.handNumber}-${seatIndex}-${idx}`}
                  card={c}
                  size={isHeroSlot ? "md" : "xs"}
                  dimmed={seat.folded}
                  highlight={bestCardKeys.has(cardKey(c))}
                  delay={idx * 0.06}
                />
              ))
            ) : seat.hasCards ? (
              <>
                <PlayingCard hidden size="xs" dimmed={seat.folded} />
                <PlayingCard hidden size="xs" dimmed={seat.folded} delay={0.05} />
              </>
            ) : null}
          </div>
        </div>

        {/* Bottom Status Strip: Action, Street Bet, or Hand Rank */}
        {(badge || seat.roundBet > 0 || seat.handLabelEs || (isMe && holeData?.currentHandEs)) && (
          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              {badge && (
                <span className={`px-1.5 py-0.5 rounded border font-black uppercase tracking-wider text-[10px] ${badge.cls}`}>
                  {es ? badge.es : badge.en}
                </span>
              )}
              {(seat.handLabelEs || (isMe && holeData?.currentHandEs)) && (
                <span className="px-1.5 py-0.5 rounded bg-[#d4af37]/20 border border-[#ffd966]/60 text-[#ffe9a8] font-black">
                  {es
                    ? seat.handLabelEs || holeData?.currentHandEs
                    : seat.handLabelEn || holeData?.currentHandEn}
                </span>
              )}
            </div>
            {seat.roundBet > 0 && (
              <span className="font-mono font-black text-[#ffd966] shrink-0">
                <FaCoins className="inline mr-1 text-[9px]" />${seat.roundBet}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col items-center justify-center px-2 sm:px-4 pb-12 -mt-2">
      <div className="relative w-full max-w-[1280px] rounded-[1.75rem] border-2 border-[#d4af37]/45 bg-[#0a0908] shadow-[0_24px_65px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* VIP Roman Poker Salon Backdrop */}
        <img
          src={POKER_BG}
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
              "radial-gradient(65% 55% at 50% 35%, rgba(16,185,129,0.10), transparent 70%), linear-gradient(180deg, rgba(10,9,8,0.58) 0%, rgba(10,8,7,0.94) 100%)",
          }}
        />

        {/* Header + Arena Stake Selector */}
        <div className="relative z-10 flex flex-col gap-3 px-4 sm:px-6 py-4 border-b border-[#d4af37]/25 bg-[#120e0a]/92 md:backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ffe28a] via-[#d4af37] to-[#7c5810] text-[#1a1204] flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.45)]">
                <FaCrown className="text-lg" />
              </div>
              <div>
                <h1 className="font-display text-lg sm:text-2xl font-black uppercase tracking-[0.08em] gold-text leading-tight">
                  {es ? "Poker Texas Hold'em Imperial" : "Imperial Texas Hold'em Poker"}
                </h1>
                <p className="text-[11px] sm:text-xs text-[#b9a77a] font-semibold">
                  {es
                    ? "Mesa 6-Max en vivo · Sin Límite · Bots Gladiadores instantáneos · Provably Fair"
                    : "Live 6-Max No-Limit Table · Instant Gladiator Bots · Provably Fair"}
                </p>
              </div>
            </div>

            {/* Seated Quick Actions (Bots Count, Rebuy, Stand) */}
            {mySeat && table && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-xl bg-[#18130d] border border-[#d4af37]/30 px-2 py-1 text-[11px]">
                  <FaRobot className="text-[#ffd966] mr-1" />
                  <span className="text-[#b9a77a] font-bold hidden sm:inline">Bots:</span>
                  {[0, 1, 3, 5].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => handleSetBots(cnt)}
                      className={`px-2 py-0.5 rounded-lg font-mono font-black transition-all ${
                        table.desiredBots === cnt
                          ? "bg-[#d4af37] text-[#1a1204]"
                          : "text-[#c8bba0] hover:bg-white/10"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>

                {mySeat.chips < table.maxBuyIn && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRebuy}
                    className="h-9 px-3 rounded-xl bg-emerald-900/80 hover:bg-emerald-800 border border-emerald-400/50 text-emerald-100 text-xs font-black uppercase inline-flex items-center gap-1.5"
                  >
                    <FaPlus />
                    {es ? "Recargar" : "Rebuy"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStand}
                  className="h-9 px-3 rounded-xl bg-red-950/80 hover:bg-red-900 border border-red-500/45 text-red-200 text-xs font-black uppercase inline-flex items-center gap-1.5"
                >
                  <FaDoorOpen />
                  {es ? "Salir de la mesa" : "Leave Table"}
                </button>
              </div>
            )}
          </div>

          {/* 3 Arena Stake Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {(lobby.length > 0
              ? lobby
              : [
                  { tableId: "bronze", nameEs: "Arena Bronce", nameEn: "Bronze Arena", smallBlind: 5, bigBlind: 10, humans: 0, bots: 0, totalSeated: 0, maxSeats: 6 },
                  { tableId: "gold", nameEs: "Arena Imperial", nameEn: "Imperial Arena", smallBlind: 25, bigBlind: 50, humans: 0, bots: 0, totalSeated: 0, maxSeats: 6 },
                  { tableId: "emperor", nameEs: "Arena Emperador", nameEn: "Emperor Arena", smallBlind: 100, bigBlind: 200, humans: 0, bots: 0, totalSeated: 0, maxSeats: 6 },
                ]
            ).map((t) => {
              const active = selectedTableId === t.tableId;
              const requiresLvl5 = t.tableId !== "bronze";
              return (
                <button
                  key={t.tableId}
                  type="button"
                  disabled={Boolean(mySeat && mySeat.userId === myUserId && selectedTableId !== t.tableId)}
                  onClick={() => {
                    sound.play("chip");
                    setSelectedTableId(t.tableId);
                  }}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded-xl border text-left transition-all disabled:opacity-45 ${
                    active
                      ? "bg-gradient-to-b from-[#33240d] to-[#1a1308] border-[#ffd966] shadow-[0_0_16px_rgba(212,175,55,0.25)]"
                      : "bg-[#17120c] border-[#2e2418] hover:border-[#d4af37]/50"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className={`font-black text-xs sm:text-sm ${active ? "text-[#fff3c4]" : "text-[#e5dbc4]"}`}>
                        {es ? t.nameEs : t.nameEn}
                      </p>
                      {requiresLvl5 && (
                        <span className="px-1.5 py-[1px] rounded bg-[#2a1f0e] border border-[#d4af37]/40 text-[9px] font-black text-[#ffd966] uppercase">
                          {es ? "Nv. 5+" : "Lvl 5+"}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[10px] text-[#d4af37] font-bold">
                      ${t.smallBlind}/${t.bigBlind}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#a6906a]">
                    <FaUsers className="text-[#d4af37]" />
                    {t.totalSeated}/{t.maxSeats}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Poker Felt Arena */}
        <div className="relative z-10 p-3 sm:p-6 flex flex-col gap-4">
          {/* Opponents Top Row (5 Opponent Seats arranged cleanly around table top) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
            {rotatedSeats.slice(1).map(({ seatIndex, seat }) => (
              <div key={seatIndex}>{renderSeatCard(seatIndex, seat, false)}</div>
            ))}
          </div>

          {/* Center Luxury Felt Oval: Pot + 5 Community Cards + Showdown Banner */}
          <div className="relative rounded-[2.25rem] sm:rounded-[3.5rem] border-[4px] border-[#6b421a] ring-2 ring-[#d4af37]/50 bg-gradient-to-b from-[#0d3b27] via-[#082a1b] to-[#051c12] px-4 py-6 sm:py-8 shadow-[inset_0_0_60px_rgba(0,0,0,0.75),0_18px_45px_rgba(0,0,0,0.8)] flex flex-col items-center justify-center gap-4 min-h-[210px]">
            {/* Inner Gold Felt Trim */}
            <div className="pointer-events-none absolute inset-3 rounded-[1.8rem] sm:rounded-[2.8rem] border border-[#d4af37]/25" />

            {/* Pot & Street Phase Pill */}
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
              <span className="px-4 py-1.5 rounded-full bg-[#110d08]/92 border border-[#ffd966]/70 font-mono font-black text-sm sm:text-base text-[#fff3b0] shadow-[0_0_20px_rgba(212,175,55,0.28)] inline-flex items-center gap-2">
                <FaCoins className="text-[#ffd966]" />
                {es ? "POZO:" : "POT:"} <Monetary value={table?.pot || 0} />
              </span>
              {table && table.handNumber > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-black/55 border border-white/15 text-[10px] font-black uppercase tracking-widest text-[#d8ccb2]">
                  #{table.handNumber} · {es ? PHASE_LABELS[table.phase].es : PHASE_LABELS[table.phase].en}
                </span>
              )}
            </div>

            {/* 5 Community Cards (Flop, Turn, River) */}
            <div className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
              {[0, 1, 2, 3, 4].map((slotIdx) => {
                const c = table?.communityCards[slotIdx];
                if (!c) {
                  return (
                    <div
                      key={slotIdx}
                      className="w-12 h-[68px] sm:w-16 sm:h-[90px] rounded-xl border-2 border-dashed border-[#d4af37]/25 bg-black/25 flex items-center justify-center"
                    >
                      <span className="text-[#d4af37]/25 text-xs font-black">⚜</span>
                    </div>
                  );
                }
                return (
                  <PlayingCard
                    key={`${table?.handNumber}-board-${slotIdx}`}
                    card={c}
                    size="md"
                    highlight={bestCardKeys.has(cardKey(c))}
                    delay={slotIdx < 3 ? slotIdx * 0.08 : 0.05}
                  />
                );
              })}
            </div>

            {/* Showdown Winner Celebration Overlay */}
            <AnimatePresence>
              {table?.phase === "showdown" && table.lastWinners.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="relative z-20 rounded-2xl border-2 border-[#ffd966] bg-[#161006]/95 px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 shadow-[0_0_28px_rgba(255,217,102,0.45)]"
                >
                  <FaTrophy className="text-[#ffd966] text-lg" />
                  <div className="text-center sm:text-left">
                    <p className="text-xs sm:text-sm font-black text-[#fff5cc]">
                      {table.lastWinners
                        .map((w) => `${w.username} (+$${w.amount})`)
                        .join(" · ")}
                    </p>
                    <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                      {es ? table.lastWinners[0].handNameEs : table.lastWinners[0].handNameEn}
                    </p>
                  </div>
                  {myUserId && table.lastWinners.some((w) => w.userId === myUserId) && (
                    <ShareWinButton
                      gameName="Poker Texas Hold'em"
                      multiplier={2}
                      payout={table.lastWinners.find((w) => w.userId === myUserId)?.amount || 0}
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Hero Bottom Seat */}
          <div>{renderSeatCard(rotatedSeats[0].seatIndex, rotatedSeats[0].seat, true)}</div>

          {/* Action Dock: Either Sit / Buy-in Controls OR Live Betting Controls */}
          {!mySeat ? (
            <div className="rounded-2xl border border-[#d4af37]/35 bg-[#130f0b]/95 p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div className="flex flex-col gap-2 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black uppercase tracking-wider text-[#ffe9a8]">
                    {es ? "Elegí tu Buy-in para sentarte" : "Choose your Buy-in to sit"}
                  </span>
                  <span className="font-mono font-black text-base text-emerald-300">
                    <Monetary value={buyIn} />
                  </span>
                </div>
                {table && (
                  <input
                    type="range"
                    min={table.minBuyIn}
                    max={table.maxBuyIn}
                    step={table.bigBlind}
                    value={buyIn}
                    onChange={(e) => setBuyIn(Number(e.target.value))}
                    className="w-full accent-[#d4af37] cursor-pointer"
                  />
                )}
                {table && (
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#9b8d6f]">
                    <span>{es ? "Mín" : "Min"} ${table.minBuyIn.toLocaleString(es ? "es-AR" : "en-US")}</span>
                    <span>
                      {es
                        ? "Entrás con 3 Bots Gladiadores listos (editable al instante)"
                        : "Starts instantly with 3 Gladiator Bots (adjustable anytime)"}
                    </span>
                    <span>{es ? "Máx" : "Max"} ${table.maxBuyIn.toLocaleString(es ? "es-AR" : "en-US")}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy || !table}
                onClick={() => handleSit()}
                className="cta-pulse h-12 px-8 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-[0.16em] text-sm cursor-pointer disabled:opacity-50"
              >
                {es ? "SENTATE Y JUGÁ" : "SIT & PLAY"}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-[#d4af37]/40 bg-[#130f0b]/95 p-3.5 sm:p-4 flex flex-col gap-3">
              {isMyTurn && table ? (
                <>
                  {/* Quick Raise Presets & Slider */}
                  {maxTotalBet > table.currentBet && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#b9a77a]">
                        {es ? "Subida:" : "Raise:"}
                      </span>
                      {[
                        { label: es ? "Mín" : "Min", val: minLegalRaise },
                        { label: es ? "½ Pozo" : "½ Pot", val: Math.min(maxTotalBet, Math.max(minLegalRaise, Math.round(table.pot * 0.5))) },
                        { label: es ? "Pozo" : "Pot", val: Math.min(maxTotalBet, Math.max(minLegalRaise, table.pot)) },
                        { label: "ALL-IN", val: maxTotalBet },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setRaiseAmount(p.val)}
                          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-black border ${
                            raiseAmount === p.val
                              ? "bg-[#d4af37] text-[#1a1204] border-[#fff4c2]"
                              : "bg-[#1d160e] text-[#ffe9a8] border-[#d4af37]/30"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                      <input
                        type="range"
                        min={minLegalRaise}
                        max={maxTotalBet}
                        step={table.smallBlind}
                        value={Math.max(minLegalRaise, Math.min(maxTotalBet, raiseAmount))}
                        onChange={(e) => setRaiseAmount(Number(e.target.value))}
                        className="flex-1 min-w-[120px] accent-[#d4af37] cursor-pointer"
                      />
                      <span className="font-mono font-black text-sm text-[#ffd966]">${raiseAmount}</span>
                    </div>
                  )}

                  {/* Primary Action Buttons */}
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => sendAction("fold")}
                      className="h-12 rounded-xl bg-gradient-to-b from-red-900 to-red-950 hover:from-red-800 border border-red-500/60 text-red-100 font-black uppercase tracking-wider text-xs sm:text-sm cursor-pointer"
                    >
                      {es ? "No ir" : "Fold"}
                    </button>

                    {toCall === 0 ? (
                      <button
                        type="button"
                        onClick={() => sendAction("check")}
                        className="h-12 rounded-xl bg-gradient-to-b from-sky-700 to-sky-950 hover:from-sky-600 border border-sky-400/60 text-white font-black uppercase tracking-wider text-xs sm:text-sm cursor-pointer"
                      >
                        {es ? "Pasar" : "Check"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendAction("call")}
                        className="h-12 rounded-xl bg-gradient-to-b from-emerald-600 to-emerald-900 hover:from-emerald-500 border border-emerald-400/70 text-white font-black uppercase tracking-wider text-xs sm:text-sm cursor-pointer"
                      >
                        {es ? "Igualar" : "Call"} ${Math.min(mySeat.chips, toCall)}
                      </button>
                    )}

                    {maxTotalBet > table.currentBet ? (
                      <button
                        type="button"
                        onClick={() =>
                          sendAction(raiseAmount >= maxTotalBet ? "allin" : "raise", raiseAmount)
                        }
                        className="h-12 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff5cc] text-[#1a1204] font-black uppercase tracking-wider text-xs sm:text-sm cursor-pointer"
                      >
                        {raiseAmount >= maxTotalBet
                          ? `ALL-IN $${maxTotalBet}`
                          : `${es ? "Subir" : "Raise"} $${raiseAmount}`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendAction("allin")}
                        className="h-12 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 border border-amber-200 text-white font-black uppercase tracking-wider text-xs sm:text-sm cursor-pointer"
                      >
                        ALL-IN
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-1 text-xs font-bold text-[#c8bba0]">
                  {table?.phase === "waiting"
                    ? es
                      ? "⏳ Preparando la siguiente mano en el Coliseo..."
                      : "⏳ Dealing next hand in the Colosseum..."
                    : table?.phase === "showdown"
                    ? es
                      ? "🏆 Resolviendo el pozo · Próxima mano en instantes..."
                      : "🏆 Settling pot · Next hand dealing shortly..."
                    : es
                    ? `Esperando turno de ${table?.seats[table.activeSeat]?.username || "jugador"}...`
                    : `Waiting for ${table?.seats[table.activeSeat]?.username || "player"}...`}
                </div>
              )}
            </div>
          )}

          {/* Bottom Strip: Recent Action Feed + Provably Fair Deck Hash */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
            <div className="rounded-xl border border-[#2e2418] bg-[#0e0b08]/95 px-3.5 py-2.5 flex flex-col gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#a6906a]">
                {es ? "Registro de Mesa" : "Table Log"}
              </span>
              {(table?.recentLog || []).slice(0, 3).map((l) => (
                <p key={l.id} className="text-[#d8ccb2] truncate">
                  • {es ? l.es : l.en}
                </p>
              ))}
            </div>

            <ProvablyFairBar
              title="Provably Fair Deck SHA-256"
              hash={table?.lastReveal?.hash || table?.handHash}
              serverSeed={table?.lastReveal?.serverSeed}
              seedLabel={table?.lastReveal ? `Seed #${table.lastReveal.handNumber}` : "Seed"}
              compact
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PokerHoldem;
