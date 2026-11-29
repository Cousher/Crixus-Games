import { BrowserRouter as Router, useLocation } from "react-router-dom";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import UserContext from "./UserContext";
import { SkeletonTheme } from "react-loading-skeleton";
import "react-tooltip/dist/react-tooltip.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer, toast } from "react-toastify";
import SocketConnection from "./services/socket";
import ScrollToTop from "./components/ScrollToTop";
import { GoogleOAuthProvider } from "@react-oauth/google";
import Footer from "./components/Footer";
import { disableReactDevTools } from "@fvilers/disable-react-devtools";
import sound from "./services/sound";
import LevelUpCelebration from "./components/LevelUpCelebration";
import CoinRain from "./components/CoinRain";
import MobileBottomNav from "./components/header/MobileBottomNav";
import ErrorBoundary from "./components/ErrorBoundary";
import { captureReferralFromUrl } from "./utils/referral";
import { logout as logoutApi, me, migrateLegacySession } from "./services/auth/auth";
import { clearTokens, consumeLegacyAccessToken } from "./services/auth/authUtils";
import AppRoutes from "./Routes";
import type { CaseOpeningItem, LiveNotificationPayload } from "./components/header/index";
import type { User } from "./components/Types";

const Header = lazy(() => import("./components/header/index"));
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const environment = import.meta.env.VITE_NODE_ENV || "";

if (environment === "production") {
  disableReactDevTools();
}

const GAME_STAGE_PREFIXES = [
  "/mines",
  "/slot",
  "/caza",
  "/coinflip",
  "/duel",
  "/upgrade",
  "/crash",
  "/road",
  "/balloon",
  "/roulette",
  "/poker",
];

// Avoid duplicating 14 fixed-position embers behind AAA game stages that already render their own atmosphere
const AmbientBackdrop = () => {
  const { pathname } = useLocation();
  const isGameStage = GAME_STAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  return (
    <div className="amb" aria-hidden="true">
      <div className="amb-glow" />
      {!isGameStage &&
        Array.from({ length: 14 }).map((_, i) => (
          <span
            key={i}
            className={`ember ${i >= 6 ? "hidden md:block" : ""}`}
            style={{
              left: `${(i * 7.1 + 4) % 96}%`,
              animationDuration: `${8 + (i % 6) * 2}s`,
              animationDelay: `${(i % 7) * 1.3}s`,
            }}
          />
        ))}
    </div>
  );
};

interface UserDataSocketPayload {
  walletBalance: number;
  xp: number;
  level: number;
}

function App() {
  const { t, i18n } = useTranslation();
  const [isLogged, setIsLogged] = useState<boolean>(false);
  const [onlineUsers, setOnlineUsers] = useState<number>(0);
  const [userData, setUserData] = useState<User | null>(null);
  const [recentCaseOpenings, setRecentCaseOpenings] = useState<CaseOpeningItem[]>([]);
  const [openUserFlow, setOpenUserFlow] = useState<boolean>(false);
  const [joinedRoom, setJoinedRoom] = useState<boolean>(false);
  const [notification, setNotification] = useState<LiveNotificationPayload | null>(null);

  const socket = SocketConnection.getInstance();
  const initialLangRef = useRef(i18n.language);

  useEffect(() => {
    let cancelled = false;
    const captured = captureReferralFromUrl();

    (async () => {
      // Seamless one-time migration: if an existing user still has a legacy
      // localStorage JWT from an older build, exchange it for an HttpOnly cookie
      // and immediately purge localStorage.
      const legacyToken = consumeLegacyAccessToken();
      if (legacyToken) {
        try {
          await migrateLegacySession(legacyToken);
        } catch {
          // Expired/invalid legacy token: fall through to cookie/guest check
        }
      }

      try {
        const profile = await me();
        if (!cancelled) {
          setUserData(profile);
          setIsLogged(true);
        }
      } catch {
        if (!cancelled) {
          setUserData(null);
          setIsLogged(false);
          if (captured) {
            const isEs = (initialLangRef.current || "es").startsWith("es");
            toast.info(
              isEs
                ? `🏛️ Invitado por @${captured}: registrate y llegá a Nivel 3 para cobrar +$500 extra`
                : `🏛️ Invited by @${captured}: sign up and reach Level 3 to unlock +$500 bonus`,
              { theme: "dark", autoClose: 7000 }
            );
            setOpenUserFlow(true);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const pendingCaseTimers = new Set<ReturnType<typeof setTimeout>>();

    const handleOnlineUsers = (count: number) => {
      setOnlineUsers(count);
    };

    const handleCaseOpened = (raw: Omit<CaseOpeningItem, "timestamp">) => {
      const entry: CaseOpeningItem = { ...raw, timestamp: Date.now() };
      // Wait 7.5 seconds so the ticker aligns with the case wheel animation
      const timerId = setTimeout(() => {
        pendingCaseTimers.delete(timerId);
        setRecentCaseOpenings((prev) => [entry, ...prev].slice(0, 20));
      }, 7500);
      pendingCaseTimers.add(timerId);
    };

    const handleUserDataUpdated = (payload: UserDataSocketPayload) => {
      setUserData((prevUserData) =>
        prevUserData
          ? {
              ...prevUserData,
              walletBalance: payload.walletBalance,
              xp: payload.xp,
              level: payload.level,
            }
          : null
      );
    };

    socket.on("onlineUsers", handleOnlineUsers);
    socket.on("caseOpened", handleCaseOpened);
    socket.on("userDataUpdated", handleUserDataUpdated);

    return () => {
      socket.off("onlineUsers", handleOnlineUsers);
      socket.off("caseOpened", handleCaseOpened);
      socket.off("userDataUpdated", handleUserDataUpdated);
      pendingCaseTimers.forEach((id) => clearTimeout(id));
      pendingCaseTimers.clear();
      socket.disconnect();
    };
  }, [socket]);

  useEffect(() => {
    if (userData && userData.id && !joinedRoom) {
      // Reconnect so the handshake re-runs with the now-available cookie; the
      // server authenticates it and joins this user's private room.
      socket.disconnect();
      socket.connect();
      setJoinedRoom(true);
    }
  }, [joinedRoom, socket, userData]);

  useEffect(() => {
    const handleNewNotification = (payload: LiveNotificationPayload) => {
      setNotification(payload);
    };
    socket.on("newNotification", handleNewNotification);
    return () => {
      socket.off("newNotification", handleNewNotification);
    };
  }, [socket]);

  useEffect(() => {
    const handleMissionComplete = (data: { key: string; reward: number }) => {
      sound.play("bonus");
      toast.success(`🎯 +$${data.reward} — ${t("ux.missionDone")}`, {
        theme: "dark",
      });
    };
    socket.on("missionComplete", handleMissionComplete);
    return () => {
      socket.off("missionComplete", handleMissionComplete);
    };
  }, [socket, t]);

  // Level-up celebration: fire when the level increases during the session.
  const prevLevel = useRef<number | null>(null);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  useEffect(() => {
    const level = userData?.level;
    if (typeof level !== "number") {
      prevLevel.current = null;
      return;
    }
    if (prevLevel.current !== null && level > prevLevel.current) {
      setLevelUp(level);
      sound.play("levelUp");
    }
    prevLevel.current = level;
  }, [userData?.level]);
  const closeLevelUp = useCallback(() => setLevelUp(null), []);

  // Responsible play: gentle reminder every hour of continuous session.
  useEffect(() => {
    if (!isLogged) return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      const minutes = Math.round((Date.now() - startedAt) / 60000);
      sound.play("notify");
      toast.info(t("ux.sessionReminder", { minutes }), { theme: "dark", autoClose: 10000 });
    }, 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [isLogged, t]);

  const toggleLogin = useCallback(() => {
    setIsLogged((prev) => !prev);
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } catch {
      // Even if the network request fails, clear local state & reconnect socket
    }
    clearTokens();
    setIsLogged(false);
    setUserData(null);
    setJoinedRoom(false);
    socket.disconnect();
    socket.connect();
  }, [socket]);

  const toogleUserData = useCallback((data: User | null | ((prev: User | null) => User | null)) => {
    setUserData(data);
  }, []);

  const toogleUserFlow = useCallback((state: boolean) => {
    setOpenUserFlow(state);
  }, []);

  const userContextValue = useMemo(
    () => ({
      isLogged,
      toggleLogin,
      logout,
      userData,
      toogleUserData,
      openUserFlow,
      toogleUserFlow,
    }),
    [isLogged, toggleLogin, logout, userData, toogleUserData, openUserFlow, toogleUserFlow]
  );

  return (
    <div className="flex flex-col min-h-screen w-full max-w-full overflow-x-clip items-start justify-start bg-[#0b0907] text-[#f5ead4] relative isolate">
      <UserContext.Provider value={userContextValue}>
        <Suspense fallback={<div />}>
          <GoogleOAuthProvider clientId={clientId}>
            <Router>
              <AmbientBackdrop />
              <SkeletonTheme highlightColor="#14110c" baseColor="#221d16">
                <ScrollToTop />
                <LevelUpCelebration level={levelUp} onClose={closeLevelUp} />
                <ToastContainer
                  position="top-right"
                  autoClose={4000}
                  hideProgressBar={false}
                  closeOnClick={false}
                  pauseOnHover={true}
                  draggable={false}
                  theme="dark"
                />
                <CoinRain />
                <Header
                  onlineUsers={onlineUsers}
                  recentCaseOpenings={recentCaseOpenings}
                  notification={notification}
                  setNotification={setNotification}
                />
                <div className="flex w-full">
                  <ErrorBoundary>
                    <AppRoutes />
                  </ErrorBoundary>
                </div>
                <div className="w-full pt-12 pb-16 md:pb-0">
                  <Footer />
                </div>
                <MobileBottomNav />
              </SkeletonTheme>
            </Router>
          </GoogleOAuthProvider>
        </Suspense>
      </UserContext.Provider>
    </div>
  );
}

export default App;
