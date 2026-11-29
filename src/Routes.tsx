import { lazy, Suspense } from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

const Home = lazy(() => import("./pages/Home/Home"));
const Profile = lazy(() => import("./pages/Profile/Profile"));
const CasePage = lazy(() => import("./pages/CasePage/CasePage"));
const Marketplace = lazy(() => import("./pages/Market/Marketplace"));
const CoinFlip = lazy(() => import("./pages/Coin/CoinFlip"));
const CrashGame = lazy(() => import("./pages/Crash/Crash"));
const Upgrade = lazy(() => import("./pages/Upgrade/Upgrade"));
const Slot = lazy(() => import("./pages/Slot/SlotSalon"));
const Roulette = lazy(() => import("./pages/Roulette/Roulette"));
const PokerHoldem = lazy(() => import("./pages/Poker/PokerHoldem"));
const PrivacyPolicy = lazy(() => import("./pages/About/PrivacyPolicy"));
const ItemPage = lazy(() => import("./pages/Market/ItemPage"));
const Mines = lazy(() => import("./pages/Mines/Mines"));
const GladiatorRoad = lazy(() => import("./pages/Road/GladiatorRoad"));
const Balloon = lazy(() => import("./pages/Balloon/Balloon"));
const BigBassCrash = lazy(() => import("./pages/BigBass/BigBassCrash"));
const Rewards = lazy(() => import("./pages/Rewards/Rewards"));
const DuelPage = lazy(() => import("./pages/Duel/DuelPage"));

const RouteFallback = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  return (
    <div className="w-full min-h-[55vh] flex flex-col items-center justify-center gap-3 px-4">
      <div className="w-10 h-10 rounded-full border-[3px] border-[#d4af37]/25 border-t-[#ffd966] animate-spin" />
      <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#a6906a]">
        {es ? "Cargando arena..." : "Loading arena..."}
      </span>
    </div>
  );
};

const AppRoutes = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/profile/:id" element={<Profile />} />
        <Route path="/case/:id" element={<CasePage />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/marketplace/item/:itemId" element={<ItemPage />} />
        <Route path="/coinflip" element={<CoinFlip />} />
        <Route path="/duel" element={<DuelPage />} />
        <Route path="/duel/:code" element={<DuelPage />} />
        <Route path="/crash" element={<CrashGame />} />
        <Route path="/upgrade" element={<Upgrade />} />
        <Route path="/slot" element={<Slot />} />
        <Route path="/roulette" element={<Roulette />} />
        <Route path="/poker" element={<PokerHoldem />} />
        <Route path="/mines" element={<Mines />} />
        <Route path="/road" element={<GladiatorRoad />} />
        <Route path="/balloon" element={<Balloon />} />
        <Route path="/caza" element={<BigBassCrash />} />
        <Route path="/bigbass" element={<Navigate to="/caza" replace />} />
        <Route path="/rewards" element={<Rewards />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        {/* Fallback route */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
