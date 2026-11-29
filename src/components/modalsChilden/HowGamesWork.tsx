import { useTranslation } from "react-i18next";

const GameRow = ({ title, description }: { title: string; description: string }) => (
  <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-3.5">
    <h3 className="text-sm sm:text-base font-black text-[#ffe9a8] mb-1">{title}</h3>
    <p className="text-xs sm:text-sm text-[#d8ccb2] leading-relaxed">{description}</p>
  </div>
);

const HowGamesWork = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const heading = es ? "Cómo funcionan los juegos" : "How Games Work";
  const intro = es
    ? "Todos los juegos de Crixus Games usan fichas virtuales y resultados verificables (Provably Fair SHA-256):"
    : "Every game on Crixus Games uses virtual chips and cryptographically verifiable results (Provably Fair SHA-256):";
  const outro = es ? "¡Jugá con responsabilidad y buena suerte en la arena!" : "Play responsibly and good luck in the arena!";

  const games = es
    ? [
        {
          title: "Poker Texas Hold'em (6-Max)",
          description:
            "Mesas en vivo Sin Límite con jugadores reales y Bots Gladiadores en 3 niveles de ciegas (Bronce, Imperial y Emperador). Mesas altas y salas PvP sin bots requieren Nivel 5+.",
        },
        {
          title: "Ruleta Europea",
          description:
            "Ruleta clásica de un solo cero (0) con 97,3% RTP, apuestas internas, externas y sectores franceses (Voisins, Tiers, Orphelins). Podés cubrir hasta 30 números por giro (apuesta máx. $25.000).",
        },
        {
          title: "Salón de Tragamonedas (4 máquinas · ~96% RTP)",
          description:
            "Elegí entre Trueno de Júpiter (6×5 Cascada con orbes multiplicadores), Águila de Roma (5×3 con 20 líneas y Wilds expansivos), Oro del Imperio (Hold & Win con Grand 500×) y Fortuna del Coliseo (clásico 3×3 de 5 líneas).",
        },
        {
          title: "Minas (99% RTP)",
          description:
            "Elegí cuántas minas esconder en el tablero de 25 losas y destapá gemas para subir el multiplicador. Podés retirar en cualquier momento o usar el modo Auto Patrón.",
        },
        {
          title: "Crash y Caza Imperial",
          description:
            "En Crash el carruaje imperial acelera multiplicando tu apuesta en vivo; retirá antes de que explote. En Caza Imperial además podés asegurar el 50% de tu apuesta a mitad de carrera antes de que se rompa la cadena.",
        },
        {
          title: "Camino del Gladiador",
          description:
            "Arena multiplayer en vivo donde avanzás paso a paso sobre las rejas de fuego del Coliseo hasta x54,4. Retirá tus fichas antes de pisar una trampa.",
        },
        {
          title: "Globo Imperial (98% RTP)",
          description:
            "Elegí nivel de riesgo e inflá el globo paso a paso para multiplicar tu apuesta. Retirá cuando quieras antes de que reviente.",
        },
        {
          title: "Cara o Cruz y Duelos 1v1",
          description:
            "En Cara o Cruz apostás contra la sala en rondas en vivo (paga 1,95×). En Duelos 1v1 creás un desafío privado por link de WhatsApp contra un amigo y el ganador se lleva el pozo (1,95×).",
        },
        {
          title: "Cofres y Mejorar Ítems",
          description:
            "Abrí cofres imperiales para obtener reliquias de distintas rarezas y sacrificalas en la forja de Mejorar para intentar conseguir un ítem superior (probabilidad máxima 80%).",
        },
      ]
    : [
        {
          title: "Texas Hold'em Poker (6-Max)",
          description:
            "Live No-Limit tables with real players and Gladiator Bots across 3 stake tiers (Bronze, Imperial, and Emperor). High-stake tables and 0-bot PvP tables require Level 5+.",
        },
        {
          title: "European Roulette",
          description:
            "Single-zero (0) European wheel with 97.3% RTP, inside/outside bets, and French call sectors (Voisins, Tiers, Orphelins). Up to 30 numbers covered per spin ($25,000 max total bet).",
        },
        {
          title: "Slot Machines Salon (4 machines · ~96% RTP)",
          description:
            "Play Jupiter's Thunder (6×5 Cascade with multiplier orbs), Eagle of Rome (5×3 · 20 lines with expanding Wilds), Empire Gold (Hold & Win with 500× Grand), and Colosseum Fortune (classic 3×3 · 5 lines).",
        },
        {
          title: "Mines (99% RTP)",
          description:
            "Choose how many mines to hide on the 25-tile grid and uncover gems to climb the multiplier ladder. Cash out anytime or run Auto Pattern mode.",
        },
        {
          title: "Crash & Imperial Hunt",
          description:
            "In Crash, ride the imperial chariot as the live multiplier climbs and cash out before it explodes. In Imperial Hunt, you can also lock in a 50% cashout mid-run before the golden chain snaps.",
        },
        {
          title: "Gladiator Road",
          description:
            "Live multiplayer arena where you advance step by step across fiery Colosseum grates up to 54.4×. Cash out before stepping on a fire trap.",
        },
        {
          title: "Imperial Balloon (98% RTP)",
          description:
            "Pick your risk tier and inflate the balloon step by step to raise your multiplier. Cash out anytime before it pops.",
        },
        {
          title: "Coin Flip & 1v1 Duels",
          description:
            "In Coin Flip, bet Heads or Tails in live rounds (1.95× payout). In 1v1 Duels, create a private WhatsApp challenge link against a friend — winner takes the pot (1.95×).",
        },
        {
          title: "Cases & Item Upgrade",
          description:
            "Open imperial cases for collectible relics and offer them in the Upgrade forge for a chance at higher-rarity items (up to 80% max chance).",
        },
      ];

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-wider gold-text">
        {heading}
      </h2>
      <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">{intro}</p>
      <div className="flex flex-col gap-2.5">
        {games.map((g, i) => (
          <GameRow key={i} title={g.title} description={g.description} />
        ))}
      </div>
      <p className="text-xs sm:text-sm font-bold text-[#ffe9a8] pt-1">{outro}</p>
    </div>
  );
};

export default HowGamesWork;
