import { useContext, useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  FaCompactDisc,
  FaDice,
  FaFire,
  FaGamepad,
  FaGift,
  FaHome,
  FaPaw,
  FaRocket,
  FaUser,
  FaWind,
} from "react-icons/fa";
import { BsCoin } from "react-icons/bs";
import { GiCrossedSwords, GiMineExplosion, GiPokerHand, GiUpgrade } from "react-icons/gi";
import { IoMdClose } from "react-icons/io";
import UserContext from "../../UserContext";
import sound from "../../services/sound";

const MobileBottomNav = () => {
  const { t, i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged, userData, toogleUserFlow } = useContext(UserContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close quick-launcher on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Escape & body scroll lock when bottom sheet is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const gamesGrid = [
    { name: t("nav.poker"), path: "/poker", icon: <GiPokerHand className="text-lg" />, tag: t("ux.badge_live") },
    { name: t("nav.roulette"), path: "/roulette", icon: <FaCompactDisc className="text-base" />, tag: t("ux.badge_new") },
    { name: t("nav.slots"), path: "/slot", icon: <FaDice className="text-base" />, tag: "4×" },
    { name: t("nav.mines"), path: "/mines", icon: <GiMineExplosion className="text-lg" /> },
    { name: t("nav.caza"), path: "/caza", icon: <FaPaw className="text-base" />, tag: t("ux.badge_live") },
    { name: t("nav.crash"), path: "/crash", icon: <FaRocket className="text-base" /> },
    { name: t("nav.balloon"), path: "/balloon", icon: <FaWind className="text-base" /> },
    { name: t("nav.road"), path: "/road", icon: <FaFire className="text-base" /> },
    { name: t("nav.coinflip"), path: "/coinflip", icon: <BsCoin className="text-base" /> },
    { name: es ? "Duelos 1v1" : "1v1 Duels", path: "/duel", icon: <GiCrossedSwords className="text-lg" /> },
    { name: t("nav.upgrade"), path: "/upgrade", icon: <GiUpgrade className="text-lg" /> },
  ];

  const isAnyGameActive = gamesGrid.some((g) => location.pathname.startsWith(g.path));

  const handleProfileTap = () => {
    sound.play("click");
    if (isLogged && userData?.id) {
      navigate(`/profile/${userData.id}`);
    } else {
      toogleUserFlow(true);
    }
  };

  return (
    <>
      {/* Quick Games Bottom Sheet */}
      {drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-[90] bg-black/78 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label={es ? "Elegir juego" : "Choose game"}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full rounded-t-3xl border-t-2 border-[#d4af37]/60 bg-gradient-to-b from-[#1a140d] via-[#120e0a] to-[#0b0907] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-20px_60px_rgba(0,0,0,0.95)] max-h-[78vh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-[#d4af37]/40 mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="font-display font-bold text-sm uppercase tracking-[0.16em] gold-text">
                {es ? "Juegos de la Arena" : "Arena Games"}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={es ? "Cerrar" : "Close"}
                className="w-10 h-10 rounded-full bg-[#120e0a] border border-[#d4af37]/35 text-[#ffe9a8] flex items-center justify-center"
              >
                <IoMdClose className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {gamesGrid.map((g) => {
                const active = location.pathname.startsWith(g.path);
                return (
                  <button
                    key={g.path}
                    type="button"
                    onClick={() => {
                      sound.play("chip");
                      setDrawerOpen(false);
                      navigate(g.path);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 min-h-[74px] text-center transition-colors ${
                      active
                        ? "bg-[#2e220d] border-[#ffd966] text-[#fff3c4]"
                        : "bg-[#15100b] border-[#2e2418] text-[#e5dbc4]"
                    }`}
                  >
                    {g.tag && (
                      <span className="absolute top-1 right-1 px-1.5 py-[1px] rounded bg-[#d4af37] text-[#1a1204] text-[9px] font-black uppercase">
                        {g.tag}
                      </span>
                    )}
                    <span className="text-[#ffd966]">{g.icon}</span>
                    <span className="text-[11px] font-bold leading-tight line-clamp-1">{g.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Thumb Bar (Mobile Only) */}
      <nav
        aria-label={es ? "Navegación móvil" : "Mobile navigation"}
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#100c08]/98 border-t border-[#d4af37]/35 shadow-[0_-10px_30px_rgba(0,0,0,0.85)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-bold transition-colors ${
                isActive ? "text-[#ffd966]" : "text-[#a6906a]"
              }`
            }
          >
            <FaHome className="text-base" />
            <span>{es ? "Inicio" : "Home"}</span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              sound.play("click");
              setDrawerOpen((o) => !o);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-bold transition-colors ${
              drawerOpen || isAnyGameActive ? "text-[#ffd966]" : "text-[#a6906a]"
            }`}
          >
            <FaGamepad className="text-lg" />
            <span>{es ? "Juegos" : "Games"}</span>
          </button>

          <NavLink
            to="/slot"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-black transition-colors ${
                isActive ? "text-[#fff3c4]" : "text-[#e6ca6a]"
              }`
            }
          >
            <span className="w-9 h-9 -mt-3 rounded-full bg-gradient-to-b from-[#ffe28a] via-[#d4af37] to-[#8a6210] border-2 border-[#120e0a] text-[#1a1204] flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.55)]">
              <FaDice className="text-base" />
            </span>
            <span className="text-[10px]">Slots</span>
          </NavLink>

          <NavLink
            to="/rewards"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-bold transition-colors ${
                isActive ? "text-[#ffd966]" : "text-[#a6906a]"
              }`
            }
          >
            <FaGift className="text-base" />
            <span className="text-[10px] leading-tight">{t("nav.rewards")}</span>
          </NavLink>

          <button
            type="button"
            onClick={handleProfileTap}
            className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-bold transition-colors ${
              location.pathname.startsWith("/profile") ? "text-[#ffd966]" : "text-[#a6906a]"
            }`}
          >
            <FaUser className="text-base" />
            <span>{isLogged ? (es ? "Perfil" : "Profile") : t("nav.signIn")}</span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default MobileBottomNav;
