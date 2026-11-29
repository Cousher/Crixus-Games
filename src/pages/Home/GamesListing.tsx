import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Title from "../../components/Title";

interface GameListingProps {
    name: string;
    description?: string;
}

type Badge = "hot" | "live" | "new";

const games: { id: string; title: string; tkey: string; image: string; link: string; badge?: Badge; taglineKey: string }[] = [
    { id: "poker", title: "Poker Texas Hold'em", tkey: "nav.poker", image: "/images/tiles/poker_v2.webp", link: "/poker", badge: "live", taglineKey: "ux.tagPoker" },
    { id: "roulette", title: "Ruleta Imperial", tkey: "nav.roulette", image: "/images/tiles/roulette_v2.webp", link: "/roulette", badge: "new", taglineKey: "ux.tagRoulette" },
    { id: "slot", title: "Salón de Tragamonedas", tkey: "nav.slots", image: "/images/tiles/slot_v2.webp", link: "/slot?machine=cascade", badge: "hot", taglineKey: "ux.tagSlot" },
    { id: "caza", title: "Caza Imperial", tkey: "nav.caza", image: "/images/tiles/caza_v2.webp", link: "/caza", badge: "live", taglineKey: "ux.tagCaza" },
    { id: "balloon", title: "Globo Imperial", tkey: "nav.balloon", image: "/images/tiles/balloon_v2.webp", link: "/balloon", badge: "new", taglineKey: "ux.tagBalloon" },
    { id: "road", title: "Gladiator Road", tkey: "nav.road", image: "/images/tiles/road_v2.webp", link: "/road", badge: "live", taglineKey: "ux.tagRoad" },
    { id: "crash", title: "Crash", tkey: "nav.crash", image: "/images/tiles/crash_v2.webp", link: "/crash", badge: "hot", taglineKey: "ux.tagCrash" },
    { id: "mines", title: "Mines", tkey: "nav.mines", image: "/images/tiles/mines_v2.webp", link: "/mines", badge: "hot", taglineKey: "ux.tagMines" },
    { id: "coinflip", title: "CoinFlip", tkey: "nav.coinflip", image: "/images/tiles/coinflip_v2.webp", link: "/coinflip", badge: "live", taglineKey: "ux.tagCoin" },
    { id: "upgrade", title: "Upgrade", tkey: "nav.upgrade", image: "/images/tiles/upgrade_v2.webp", link: "/upgrade", taglineKey: "ux.tagUpgrade" },
];

const slotShortcuts = [
    { id: "cascade", to: "/slot?machine=cascade", es: "⚡ Trueno de Júpiter (6×5 Cascada)", en: "⚡ Jupiter's Thunder (6×5 Cascade)" },
    { id: "video5x3", to: "/slot?machine=video5x3", es: "🦅 Águila de Roma (5×3 · 20 Líneas)", en: "🦅 Eagle of Rome (5×3 · 20 Lines)" },
    { id: "holdwin", to: "/slot?machine=holdwin", es: "🏆 Oro del Imperio (Hold & Win 500×)", en: "🏆 Empire Gold (Hold & Win 500×)" },
    { id: "classic", to: "/slot?machine=classic", es: "🎰 Fortuna del Coliseo (3×3 Clásico)", en: "🎰 Colosseum Fortune (3×3 Classic)" },
];

const badgeStyles: Record<Badge, string> = {
    hot: "bg-gradient-to-r from-orange-500 to-red-600 text-white",
    live: "bg-green-500 text-black",
    new: "bg-gradient-to-r from-[#b8901f] to-[#ffd966] text-black",
};

const GameListing: React.FC<GameListingProps> = ({ name, description }) => {
    const { t, i18n } = useTranslation();
    const es = (i18n.language || "es").startsWith("es");

    return (
        <section className="w-full flex flex-col gap-2 py-6 sm:py-8 items-center" key={name}>
            <div className="flex flex-col items-center justify-center w-full max-w-[1440px] px-4">
                <Title
                    title={name}
                    subtitle={
                        description ||
                        (es
                            ? "Elegí tu desafío en la arena · Provably Fair y optimizado para celular"
                            : "Choose your arena challenge · Provably Fair and mobile optimized")
                    }
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 w-full">
                    {games.map((item, i) => (
                        <Link
                            to={item.link}
                            key={item.id}
                            className="group game-card card-rise relative flex flex-col rounded-2xl p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                            style={{ animationDelay: `${i * 70}ms` }}
                        >
                            <div className="relative overflow-hidden rounded-xl border-2 border-[#d4af37]/45 group-hover:border-[#ffd966] bg-[#0b0908] shadow-[inset_0_0_30px_rgba(0,0,0,0.8)] transition-colors duration-300">
                                <img
                                    src={item.image}
                                    alt={t(item.tkey)}
                                    loading="lazy"
                                    decoding="async"
                                    width={512}
                                    height={696}
                                    className="w-full aspect-[256/348] object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                                />
                                {/* shine sweep */}
                                <span className="game-card-shine" aria-hidden="true" />
                                {/* play overlay */}
                                <div className="absolute inset-0 flex items-end justify-center pb-6 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                    <span className="px-5 py-2 rounded-full bg-gradient-to-r from-[#b8901f] to-[#ffd966] text-black font-extrabold text-sm tracking-wide shadow-[0_0_20px_rgba(212,175,55,0.6)] translate-y-3 group-hover:translate-y-0 transition-transform duration-300">
                                        ▶ {t("home.play")}
                                    </span>
                                </div>
                                {item.badge && (
                                    <span className={`absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-black tracking-widest uppercase shadow-lg ${badgeStyles[item.badge]}`}>
                                        {item.badge === "live" && <span className="inline-block w-1.5 h-1.5 mr-1 mb-[1px] rounded-full bg-black animate-pulse" />}
                                        {t(`ux.badge_${item.badge}`)}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-col items-center pt-2">
                                <span className="text-white font-bold text-base md:text-lg">{t(item.tkey)}</span>
                                <span className="text-[11px] md:text-xs text-[#b9a77a] text-center">{t(item.taglineKey)}</span>
                            </div>
                        </Link>
                    ))}
                </div>

                {/* Direct Slot Salon Machine Shortcuts */}
                <div className="w-full mt-6 rounded-2xl border border-[#d4af37]/30 bg-[#120e0a]/90 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-[11px] font-black uppercase tracking-[0.18em] text-[#ffd966] shrink-0">
                        {es ? "Salón de Tragamonedas:" : "Slot Machines Salon:"}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        {slotShortcuts.map((s) => (
                            <Link
                                key={s.id}
                                to={s.to}
                                className="px-3 py-1.5 rounded-xl bg-[#1a140d] hover:bg-[#2a1f10] border border-[#d4af37]/35 hover:border-[#ffd966] text-[11px] sm:text-xs font-bold text-[#ffe9a8] transition-colors"
                            >
                                {es ? s.es : s.en}
                            </Link>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default GameListing;
