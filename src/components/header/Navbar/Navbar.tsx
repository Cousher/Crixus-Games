import { Link, NavLink, useLocation } from "react-router-dom";
import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { MdOutlineSell } from "react-icons/md";
import { BsCoin } from "react-icons/bs";
import { GiCrossedSwords, GiUpgrade, GiMineExplosion, GiPokerHand } from "react-icons/gi";
import {
  FaGift,
  FaBars,
  FaDice,
  FaRocket,
  FaFire,
  FaWind,
  FaPaw,
  FaCompactDisc,
  FaChevronDown,
} from "react-icons/fa";
import UserContext from "../../../UserContext";
import { me } from "../../../services/auth/auth";
import RightContent from "./RightContent";
import LanguageSwitcher from "../../LanguageSwitcher";
import SoundToggle from "../../SoundToggle";

interface NavbarProps {
  onlineUsers: number;
  openNotifications: boolean;
  setOpenNotifications: React.Dispatch<React.SetStateAction<boolean>>;
  openSidebar: boolean;
  setOpenSidebar: React.Dispatch<React.SetStateAction<boolean>>;
}

const Navbar: React.FC<NavbarProps> = ({
  onlineUsers,
  openNotifications,
  setOpenNotifications,
  openSidebar,
  setOpenSidebar,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const { isLogged, logout, toogleUserData, userData, openUserFlow, toogleUserFlow } =
    useContext(UserContext);

  const toggleUserFlow = () => toogleUserFlow(!openUserFlow);
  const toggleSidebar = () => setOpenSidebar(!openSidebar);

  const Logout = () => {
    logout();
  };

  const getUserInfo = async () => {
    setLoading(true);
    await me()
      .then((response: any) => {
        toogleUserData(response);
        setLoading(false);
      })
      .catch((error: any) => {
        console.error(error);
        toast.error(t("toast.loginAgain"));
        Logout();
        setLoading(false);
      });
  };

  useEffect(() => {
    if (isLogged === true) {
      toogleUserFlow(false);
      if (userData) {
        setLoading(false);
      } else {
        getUserInfo();
      }
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLogged, userData]);

  // Close "More Games" popover on navigation or outside click
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [moreOpen]);

  // Primary featured links fit cleanly on 1024px+ laptops with zero horizontal scrollbar
  const featuredGameLinks = [
    { name: t("nav.poker"), path: "/poker", icon: <GiPokerHand className="text-base" />, isNew: true },
    { name: t("nav.roulette"), path: "/roulette", icon: <FaCompactDisc className="text-sm" />, isNew: true },
    { name: t("nav.slots"), path: "/slot", icon: <FaDice className="text-sm" />, isNew: true },
    { name: t("nav.mines"), path: "/mines", icon: <GiMineExplosion className="text-base" /> },
    { name: t("nav.caza"), path: "/caza", icon: <FaPaw className="text-sm" /> },
    { name: t("nav.crash"), path: "/crash", icon: <FaRocket className="text-sm" /> },
  ];

  const moreGameLinks = [
    { name: t("nav.balloon"), path: "/balloon", icon: <FaWind className="text-sm" /> },
    { name: t("nav.road"), path: "/road", icon: <FaFire className="text-sm" /> },
    { name: t("nav.coinflip"), path: "/coinflip", icon: <BsCoin className="text-sm" /> },
    { name: es ? "Duelos 1v1" : "1v1 Duels", path: "/duel", icon: <GiCrossedSwords className="text-base" /> },
    { name: t("nav.upgrade"), path: "/upgrade", icon: <GiUpgrade className="text-base" /> },
  ];

  const utilityLinks = [
    { name: t("nav.market"), path: "/marketplace", icon: <MdOutlineSell className="text-base" /> },
    { name: t("nav.rewards"), path: "/rewards", icon: <FaGift className="text-sm" /> },
  ];

  const isMoreActive = moreGameLinks.some((g) => location.pathname.startsWith(g.path));

  const renderNavLink = (link: { name: string; path: string; icon: JSX.Element; isNew?: boolean }) => (
    <NavLink
      to={link.path}
      key={link.path}
      className={({ isActive }) =>
        `group relative shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs xl:text-sm font-bold whitespace-nowrap transition-colors border ${
          isActive
            ? "bg-gradient-to-b from-[#33260e] to-[#1e1608] border-[#d4af37]/75 text-[#ffe9a8] shadow-[0_0_16px_rgba(212,175,55,0.22)]"
            : "bg-transparent border-transparent text-[#c8bba0] hover:text-[#ffe9a8] hover:bg-[#231b10]/70 hover:border-[#d4af37]/25"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`transition-colors ${
              isActive ? "text-[#ffd966]" : "text-[#9b8d6f] group-hover:text-[#e0b341]"
            }`}
          >
            {link.icon}
          </span>
          <span>{link.name}</span>
          {link.isNew && (
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.9)]" />
          )}
        </>
      )}
    </NavLink>
  );

  return (
    <div className="w-full flex justify-center">
      <nav className="w-full max-w-[1440px] rounded-2xl border border-[#d4af37]/35 bg-gradient-to-b from-[#1e1811]/98 via-[#15110c]/98 to-[#100d09]/98 md:from-[#1e1811]/95 md:via-[#15110c]/95 md:to-[#100d09]/95 md:backdrop-blur-md shadow-[0_14px_40px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,233,168,0.12)]">
        {/* Top Imperial Accent Hairline */}
        <div className="w-full h-[2px] rounded-t-2xl bg-gradient-to-r from-transparent via-[#d4af37]/75 to-transparent" />

        {/* ===== Tier 1: Brand + Live Online + Account Controls ===== */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5">
          {/* Left: Mobile Menu + Brand Emblem */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={es ? "Menú" : "Menu"}
              className="md:hidden shrink-0 w-10 h-10 p-0 rounded-xl bg-[#17120c] border border-[#d4af37]/35 text-[#ffe9a8] flex items-center justify-center"
            >
              <FaBars className="w-4 h-4 shrink-0" />
            </button>

            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="relative shrink-0">
                <div className="hidden sm:block absolute inset-0 bg-[#d4af37] rounded-full blur-md opacity-30 group-hover:opacity-60 transition-opacity" />
                <img
                  src="/images/logo-crixus-v2.webp"
                  alt="Crixus Games"
                  width={44}
                  height={44}
                  decoding="async"
                  className="relative w-10 h-10 sm:w-11 sm:h-11 shrink-0 object-cover rounded-full border-2 border-[#d4af37]/65 shadow-[0_0_14px_rgba(212,175,55,0.45)] transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="hidden sm:flex flex-col justify-center leading-tight whitespace-nowrap">
                <span className="font-display font-black text-lg md:text-xl tracking-wider gold-text">
                  Crixus Games
                </span>
                <span className="text-[10px] text-[#9b8d6f] uppercase tracking-[0.24em] font-bold">
                  {es ? "El Coliseo del Casino Social" : "Imperial Social Casino"}
                </span>
              </div>
            </Link>

            {/* Live Online Indicator Pill */}
            <div className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0e1d13] border border-emerald-500/30 text-[11px] font-mono tabular-nums font-bold text-emerald-300 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{onlineUsers}</span>
              <span className="font-sans text-[10px] uppercase tracking-wider text-emerald-300/75">
                {es ? "en línea" : "online"}
              </span>
            </div>
          </div>

          {/* Right: Sound, Language & Account Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <SoundToggle />
            <div className="hidden sm:block shrink-0">
              <LanguageSwitcher />
            </div>

            {isLogged === true ? (
              <RightContent
                loading={loading}
                userData={userData}
                openNotifications={openNotifications}
                setOpenNotifications={setOpenNotifications}
                Logout={Logout}
              />
            ) : (
              <button
                type="button"
                onClick={toggleUserFlow}
                className="shrink-0 h-10 px-4 sm:px-5 rounded-full font-black uppercase tracking-[0.14em] text-xs text-[#1a1204] bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] border border-[#fff2c2]/70 shadow-[0_0_18px_rgba(212,175,55,0.35)] hover:brightness-110 transition-opacity whitespace-nowrap"
              >
                {t("nav.signIn")}
              </button>
            )}
          </div>
        </div>

        {/* ===== Tier 2 (Desktop): Clean Zero-Overflow Grouped Colosseum Nav Bar ===== */}
        <div className="hidden md:flex items-center justify-between gap-2 px-4 py-2 border-t border-[#d4af37]/15 bg-[#0e0b08]/85 rounded-b-2xl">
          <div className="flex items-center gap-1 xl:gap-1.5">
            {featuredGameLinks.map(renderNavLink)}

            {/* Grouped "More Games" Dropdown (keeps bar zero-overflow at 1024px–1366px!) */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs xl:text-sm font-bold whitespace-nowrap transition-colors border ${
                  isMoreActive || moreOpen
                    ? "bg-gradient-to-b from-[#33260e] to-[#1e1608] border-[#d4af37]/75 text-[#ffe9a8]"
                    : "bg-transparent border-transparent text-[#c8bba0] hover:text-[#ffe9a8] hover:bg-[#231b10]/70 hover:border-[#d4af37]/25"
                }`}
              >
                <span>{es ? "Más juegos" : "More Games"}</span>
                <FaChevronDown
                  className={`text-[10px] transition-transform ${moreOpen ? "rotate-180 text-[#ffd966]" : ""}`}
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-52 rounded-2xl border border-[#d4af37]/45 bg-gradient-to-b from-[#1e170f] to-[#100c08] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.92)] z-50 flex flex-col gap-1"
                >
                  {moreGameLinks.map((link) => (
                    <NavLink
                      key={link.path}
                      to={link.path}
                      role="menuitem"
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                          isActive
                            ? "bg-[#2f230e] text-[#ffe9a8] border border-[#d4af37]/60"
                            : "text-[#d8ccb2] hover:bg-[#231b10] hover:text-[#ffe9a8]"
                        }`
                      }
                    >
                      <span className="text-[#d4af37]">{link.icon}</span>
                      <span>{link.name}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 xl:gap-1.5 pl-3 border-l border-[#d4af37]/20 shrink-0">
            {utilityLinks.map(renderNavLink)}
          </div>
        </div>
      </nav>
    </div>
  );
};

export default Navbar;
