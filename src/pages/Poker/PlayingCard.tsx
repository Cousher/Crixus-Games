import React from "react";
import { motion } from "framer-motion";

export interface CardModel {
  rank: number; // 2..14 (14=A)
  suit: "s" | "h" | "d" | "c";
}

interface PlayingCardProps {
  card?: CardModel | null;
  hidden?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  delay?: number;
}

const RANK_LABELS: Record<number, string> = {
  14: "A",
  13: "K",
  12: "Q",
  11: "J",
};

const SUIT_META: Record<string, { glyph: string; red: boolean }> = {
  s: { glyph: "♠", red: false },
  h: { glyph: "♥", red: true },
  d: { glyph: "♦", red: true },
  c: { glyph: "♣", red: false },
};

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps["size"]>, string> = {
  xs: "w-8 h-11 rounded-md text-[10px]",
  sm: "w-10 h-14 sm:w-12 sm:h-[68px] rounded-lg text-xs",
  md: "w-12 h-[68px] sm:w-16 sm:h-[90px] rounded-xl text-sm sm:text-base",
  lg: "w-14 h-20 sm:w-[70px] sm:h-[100px] rounded-xl text-base sm:text-lg",
};

const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  hidden = false,
  highlight = false,
  dimmed = false,
  size = "md",
  delay = 0,
}) => {
  const sizeCls = SIZE_CLASSES[size];

  if (hidden || !card) {
    return (
      <motion.div
        initial={{ y: -12, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: dimmed ? 0.45 : 1, scale: 1 }}
        transition={{ duration: 0.22, delay }}
        className={`${sizeCls} relative overflow-hidden border border-[#d4af37]/75 bg-gradient-to-br from-[#6e1218] via-[#3c090e] to-[#1a0507] shadow-[0_6px_14px_rgba(0,0,0,0.75)] select-none shrink-0 flex items-center justify-center`}
      >
        <div
          className="absolute inset-1 rounded-[5px] border border-[#d4af37]/45 pointer-events-none"
          style={{
            backgroundImage:
              "repeating-linear-gradient(45deg, rgba(212,175,55,0.12) 0px, rgba(212,175,55,0.12) 2px, transparent 2px, transparent 6px)",
          }}
        />
        <span className="relative text-[#ffd966] font-black text-xs sm:text-sm drop-shadow">⚜</span>
      </motion.div>
    );
  }

  const rankLabel = RANK_LABELS[card.rank] || String(card.rank);
  const suit = SUIT_META[card.suit] || SUIT_META.s;
  const colorCls = suit.red ? "text-[#c81e24]" : "text-[#14171f]";

  return (
    <motion.div
      initial={{ y: -14, opacity: 0, scale: 0.88 }}
      animate={{ y: 0, opacity: dimmed ? 0.48 : 1, scale: highlight ? 1.05 : 1 }}
      transition={{ duration: 0.24, delay }}
      className={`${sizeCls} relative overflow-hidden bg-gradient-to-b from-[#fffdf7] via-[#faf4e4] to-[#ece2c8] border-2 select-none shrink-0 flex flex-col justify-between p-1 sm:p-1.5 shadow-[0_8px_18px_rgba(0,0,0,0.72)] ${
        highlight
          ? "border-[#ffd966] ring-2 ring-[#ffe9a8] shadow-[0_0_22px_rgba(255,217,102,0.85)]"
          : "border-[#d4c49c]"
      }`}
    >
      {/* Top-Left Index */}
      <div className={`flex flex-col items-center leading-none font-black ${colorCls} self-start`}>
        <span>{rankLabel}</span>
        <span className="text-[0.8em] -mt-0.5">{suit.glyph}</span>
      </div>

      {/* Center Pip */}
      <div className={`absolute inset-0 flex items-center justify-center pointer-events-none ${colorCls}`}>
        <span className={size === "xs" ? "text-sm opacity-85" : size === "sm" ? "text-xl opacity-90" : "text-2xl sm:text-3xl opacity-90"}>
          {suit.glyph}
        </span>
      </div>

      {/* Bottom-Right Index */}
      {size !== "xs" && (
        <div className={`flex flex-col items-center leading-none font-black ${colorCls} self-end rotate-180`}>
          <span>{rankLabel}</span>
          <span className="text-[0.8em] -mt-0.5">{suit.glyph}</span>
        </div>
      )}
    </motion.div>
  );
};

export default PlayingCard;
