import { useTranslation } from "react-i18next";

const Row = ({ title, content }: { title: string; content: string }) => (
  <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-3.5">
    <span className="font-black text-[#ffe9a8]">{title}: </span>
    <span className="text-[#d8ccb2] leading-relaxed">{content}</span>
  </div>
);

const HowToPlay = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const heading = es ? "Cómo jugar en Crixus Games" : "How to Play on Crixus Games";
  const rows = es
    ? [
        {
          title: "1. Creá tu cuenta",
          content:
            "Iniciá sesión con tu correo o con Google para empezar a jugar con fichas virtuales (sin dinero real).",
        },
        {
          title: "2. Saldo de bienvenida ($700)",
          content:
            "Al registrarte arrancás con $200 en tu billetera más un primer bono inmediato de $500 para reclamar en la barra superior ($700 totales).",
        },
        {
          title: "3. Bono de rescate cada 15 minutos",
          content:
            "Si tu saldo baja de $1.500, podés reclamar un bono de rescate cada 15 minutos (hasta 8 veces por día). El monto arranca en $150 y sube +5% por nivel hasta un tope de $400.",
        },
        {
          title: "4. Racha diaria, misiones y ligas",
          content:
            "Entrá a Recompensas para cobrar tu racha diaria (ciclo semanal de 7 días que vuelve a empezar manteniendo tu historial), completar misiones diarias y competir en las Ligas Semanales.",
        },
        {
          title: "5. Jugá y sumá XP",
          content:
            "Elegí entre 11 juegos Provably Fair: Poker Hold'em, Ruleta, 4 Tragamonedas, Minas, Crash, Caza Imperial, Globo, Camino del Gladiador, Cara o Cruz, Duelos 1v1 y Mejorar. Cada apuesta suma XP según el juego (de 1 a 10 XP por $1 apostado, y 100 XP por $1 de rake en Poker).",
        },
        {
          title: "6. Abrí cofres y usá el Mercado",
          content:
            "Abrí cajas imperiales para coleccionar reliquias, mejoralas en la forja o comercialas con otros jugadores en el Mercado (Nivel 5 para vender, Nivel 10 para comprar).",
        },
      ]
    : [
        {
          title: "1. Create your account",
          content:
            "Sign in with email or Google to play with virtual chips (no real money involved).",
        },
        {
          title: "2. Welcome balance ($700)",
          content:
            "New accounts start with $200 in their wallet plus an immediate $500 welcome bonus ready to claim in the top bar ($700 total).",
        },
        {
          title: "3. Rescue bonus every 15 minutes",
          content:
            "Whenever your balance drops below $1,500, you can claim a rescue bonus every 15 minutes (up to 8 times per day). It starts at $150 and scales +5% per level up to $400.",
        },
        {
          title: "4. Daily streak, missions & leagues",
          content:
            "Visit Rewards to claim your 7-day cyclical daily streak, complete daily missions, collect level-up payouts, and climb the Weekly Leagues.",
        },
        {
          title: "5. Play & earn XP",
          content:
            "Choose from 11 Provably Fair games: Texas Hold'em, European Roulette, 4 Slot Machines, Mines, Crash, Imperial Hunt, Balloon, Gladiator Road, Coin Flip, 1v1 Duels, and Upgrade. XP scales with game edge (1 to 10 XP per $1 wagered, and 100 XP per $1 rake in Poker).",
        },
        {
          title: "6. Open cases & trade on the Market",
          content:
            "Open imperial cases to collect relics, forge higher rarities in Upgrade, or trade with other players in the Marketplace (Level 5 to sell, Level 10 to buy).",
        },
      ];

  return (
    <div className="flex flex-col gap-3 text-sm text-white">
      <h2 className="font-display font-black text-xl uppercase tracking-wider gold-text mb-1">
        {heading}
      </h2>
      {rows.map((s, i) => (
        <Row key={i} title={s.title} content={s.content} />
      ))}
    </div>
  );
};

export default HowToPlay;
