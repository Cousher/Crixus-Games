import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ClassicSlot from "./Slot";
import CascadeSlot from "./CascadeSlot";
import Video5x3Slot from "./Video5x3Slot";
import HoldWinSlot from "./HoldWinSlot";
import sound from "../../services/sound";

type MachineId = "classic" | "cascade" | "video5x3" | "holdwin";

const MACHINES: {
  id: MachineId;
  nameEs: string;
  nameEn: string;
  tagEs: string;
  tagEn: string;
  rtp: string;
  badgeEs?: string;
  badgeEn?: string;
  thumb: string;
}[] = [
  {
    id: "cascade",
    nameEs: "Trueno de Júpiter",
    nameEn: "Jupiter's Thunder",
    tagEs: "6×5 Cascada · Orbes 100×",
    tagEn: "6×5 Cascade · 100× Orbs",
    rtp: "96.2%",
    badgeEs: "AAA",
    badgeEn: "AAA",
    thumb: "/images/slot/jupiter_scatter.webp",
  },
  {
    id: "video5x3",
    nameEs: "Águila de Roma",
    nameEn: "Eagle of Rome",
    tagEs: "5×3 · 20 Líneas · Wild×3",
    tagEn: "5×3 · 20 Lines · Wild×3",
    rtp: "96.0%",
    badgeEs: "20L",
    badgeEn: "20L",
    thumb: "/images/slot/crown.webp",
  },
  {
    id: "holdwin",
    nameEs: "Oro del Imperio",
    nameEn: "Empire Gold",
    tagEs: "Hold & Win · Grand 500×",
    tagEn: "Hold & Win · Grand 500×",
    rtp: "96.2%",
    badgeEs: "JACKPOT",
    badgeEn: "JACKPOT",
    thumb: "/images/slot/chalice.webp",
  },
  {
    id: "classic",
    nameEs: "Fortuna del Coliseo",
    nameEn: "Colosseum Fortune",
    tagEs: "Clásico 3×3 · 5 Líneas",
    tagEn: "Classic 3×3 · 5 Lines",
    rtp: "96.4%",
    thumb: "/images/slot/wild.webp",
  },
];

const VALID_IDS = new Set<MachineId>(["classic", "cascade", "video5x3", "holdwin"]);

const SlotSalon = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const [searchParams, setSearchParams] = useSearchParams();

  const rawParam = (searchParams.get("machine") || "cascade") as MachineId;
  const activeMachine: MachineId = VALID_IDS.has(rawParam) ? rawParam : "cascade";

  const selectMachine = (id: MachineId) => {
    sound.play("chip");
    setSearchParams({ machine: id }, { replace: true });
  };

  return (
    <div className="w-full flex flex-col items-center gap-4 px-2 sm:px-4 pb-10">
      {/* AAA Imperial Slot Salon Lobby Bar */}
      <div className="w-full max-w-[1280px] rounded-2xl border border-[#d4af37]/40 bg-gradient-to-b from-[#1a140d]/95 to-[#100c08]/95 p-2 sm:p-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.82)]">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {MACHINES.map((m) => {
            const active = activeMachine === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMachine(m.id)}
                className={`relative flex items-center gap-2.5 px-2.5 sm:px-3 py-2 rounded-xl border-2 text-left transition-colors cursor-pointer overflow-hidden focus-visible:ring-2 focus-visible:ring-[#ffd966] ${
                  active
                    ? "bg-gradient-to-b from-[#36250c] to-[#1a1207] border-[#ffd966] shadow-[0_0_22px_rgba(212,175,55,0.32)]"
                    : "bg-[#15100b] border-[#2e2418] hover:border-[#d4af37]/55"
                }`}
              >
                <img
                  src={m.thumb}
                  alt={es ? m.nameEs : m.nameEn}
                  width={44}
                  height={44}
                  decoding="async"
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-cover border shrink-0 ${
                    active ? "border-[#fff2b2]" : "border-[#d4af37]/35 opacity-85"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-display font-black text-xs sm:text-sm truncate ${
                        active ? "text-[#fff5cc]" : "text-[#e5dbc4]"
                      }`}
                    >
                      {es ? m.nameEs : m.nameEn}
                    </span>
                    {m.badgeEs && (
                      <span className="hidden sm:inline-block shrink-0 px-1.5 py-[1px] rounded bg-gradient-to-r from-[#b8901f] to-[#ffe28a] text-[#1a1204] text-[9px] font-black uppercase">
                        {es ? m.badgeEs : m.badgeEn}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#b9a77a] font-semibold truncate">
                    {es ? m.tagEs : m.tagEn}
                  </p>
                  <span className="text-[10px] font-mono font-bold text-emerald-400/90">
                    RTP {m.rtp}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active AAA Slot Machine Stage */}
      <div className="w-full">
        {activeMachine === "classic" && <ClassicSlot />}
        {activeMachine === "cascade" && <CascadeSlot />}
        {activeMachine === "video5x3" && <Video5x3Slot />}
        {activeMachine === "holdwin" && <HoldWinSlot />}
      </div>
    </div>
  );
};

export default SlotSalon;
