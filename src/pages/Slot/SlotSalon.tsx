import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaBolt, FaCrown, FaDice, FaTrophy } from "react-icons/fa";
import ClassicSlot from "./Slot";
import CascadeSlot from "./CascadeSlot";
import { Video5x3Slot, HoldWinSlot } from "./VideoAndHoldWinSlot";
import sound from "../../services/sound";

type MachineId = "classic" | "cascade" | "video5x3" | "holdwin";

const MACHINES: {
  id: MachineId;
  nameEs: string;
  nameEn: string;
  tagEs: string;
  tagEn: string;
  badgeEs?: string;
  badgeEn?: string;
  icon: JSX.Element;
}[] = [
  {
    id: "cascade",
    nameEs: "Trueno de Júpiter",
    nameEn: "Jupiter's Thunder",
    tagEs: "Cascada 6×5 · Orbes 100×",
    tagEn: "6×5 Cascade · 100× Orbs",
    badgeEs: "NUEVO",
    badgeEn: "NEW",
    icon: <FaBolt />,
  },
  {
    id: "video5x3",
    nameEs: "Águila de Roma",
    nameEn: "Eagle of Rome",
    tagEs: "Video 5×3 · 20 Líneas",
    tagEn: "5×3 Video · 20 Lines",
    badgeEs: "NUEVO",
    badgeEn: "NEW",
    icon: <FaCrown />,
  },
  {
    id: "holdwin",
    nameEs: "Oro del Imperio",
    nameEn: "Empire Gold",
    tagEs: "Hold & Win · Grand 500×",
    tagEn: "Hold & Win · Grand 500×",
    badgeEs: "JACKPOT",
    badgeEn: "JACKPOT",
    icon: <FaTrophy />,
  },
  {
    id: "classic",
    nameEs: "Fortuna del Coliseo",
    nameEn: "Colosseum Fortune",
    tagEs: "Clásico 3×3 · 5 Líneas",
    tagEn: "Classic 3×3 · 5 Lines",
    icon: <FaDice />,
  },
];

const VALID_IDS = new Set<MachineId>(["classic", "cascade", "video5x3", "holdwin"]);

const SlotSalon = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const [searchParams, setSearchParams] = useSearchParams();

  const rawParam = (searchParams.get("machine") || "classic") as MachineId;
  const activeMachine: MachineId = VALID_IDS.has(rawParam) ? rawParam : "classic";

  const selectMachine = (id: MachineId) => {
    sound.play("chip");
    setSearchParams(id === "classic" ? {} : { machine: id }, { replace: true });
  };

  return (
    <div className="w-full flex flex-col items-center gap-4 px-2 sm:px-4 pb-10">
      {/* Imperial Slot Salon Machine Selector */}
      <div className="w-full max-w-[1160px] rounded-2xl border border-[#d4af37]/35 bg-[#120e0a]/95 p-2 sm:p-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.75)]">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {MACHINES.map((m) => {
            const active = activeMachine === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMachine(m.id)}
                className={`relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? "bg-gradient-to-b from-[#33240d] to-[#1a1308] border-[#ffd966] shadow-[0_0_18px_rgba(212,175,55,0.28)]"
                    : "bg-[#17120c] border-[#2e2418] hover:border-[#d4af37]/50"
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-sm ${
                    active
                      ? "bg-gradient-to-br from-[#ffe28a] to-[#a67e1c] text-[#1a1204]"
                      : "bg-[#221a10] text-[#d4af37]"
                  }`}
                >
                  {m.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-black text-xs sm:text-sm truncate ${active ? "text-[#fff3c4]" : "text-[#e5dbc4]"}`}>
                      {es ? m.nameEs : m.nameEn}
                    </span>
                    {m.badgeEs && (
                      <span className="hidden sm:inline-block shrink-0 px-1.5 py-[1px] rounded bg-[#d4af37] text-[#1a1204] text-[8px] font-black uppercase">
                        {es ? m.badgeEs : m.badgeEn}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#a6906a] font-semibold truncate">
                    {es ? m.tagEs : m.tagEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Slot Machine Stage */}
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
