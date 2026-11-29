import { useTranslation } from "react-i18next";

const Artists = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  return (
    <div className="flex flex-col gap-4 text-sm text-[#e6dcc6]">
      <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-wider gold-text">
        {es ? "Arte y Créditos" : "Art & Credits"}
      </h2>

      <p className="leading-relaxed text-[#d8ccb2]">
        {es ? (
          <>
            Todo el arte visual de <strong className="text-[#ffe9a8]">Crixus Games</strong> —cofres,
            reliquias, escenarios del Coliseo, rodillos y cartas— fue diseñado específicamente para nuestra
            plataforma. Si considerás que algún recurso requiere atribución adicional o revisión, escribinos a{" "}
            <a
              href="mailto:soporte@crixus.com.ar"
              className="text-[#ffd966] underline underline-offset-4 hover:text-[#fff2c2]"
            >
              soporte@crixus.com.ar
            </a>
            .
          </>
        ) : (
          <>
            All visual artwork in <strong className="text-[#ffe9a8]">Crixus Games</strong> —chests, relics,
            Colosseum stages, reels, and cards— was created specifically for our platform. If you believe any
            asset requires attribution or review, please reach out at{" "}
            <a
              href="mailto:soporte@crixus.com.ar"
              className="text-[#ffd966] underline underline-offset-4 hover:text-[#fff2c2]"
            >
              soporte@crixus.com.ar
            </a>
            .
          </>
        )}
      </p>

      <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-4 flex flex-col gap-1.5">
        <span className="text-sm font-black uppercase tracking-wider text-[#ffe9a8]">
          {es ? "Cofres y Reliquias" : "Chests & Relics"}
        </span>
        <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">
          {es
            ? "Las cajas imperiales y todos los ítems de gladiadores son arte original producido para el universo de Crixus Games."
            : "Imperial cases and all gladiator collectibles are original artwork produced for the Crixus Games universe."}
        </p>
      </div>

      <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-4 flex flex-col gap-1.5">
        <span className="text-sm font-black uppercase tracking-wider text-[#ffe9a8]">
          {es ? "Juegos y Escenarios" : "Games & Arenas"}
        </span>
        <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">
          {es
            ? "Los escenarios, símbolos, fichas y efectos visuales de Poker Hold'em, Ruleta, Salón de Tragamonedas, Minas, Caza Imperial, Crash, Globo, Camino del Gladiador, Cara o Cruz y Duelos 1v1 pertenecen a la colección oficial de Crixus Games."
            : "Arenas, symbols, chips, and visual effects across Texas Hold'em, Roulette, the Slot Salon, Mines, Imperial Hunt, Crash, Balloon, Gladiator Road, Coin Flip, and 1v1 Duels belong to the official Crixus Games collection."}
        </p>
      </div>

      <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-4 flex flex-col gap-1.5">
        <span className="text-sm font-black uppercase tracking-wider text-[#ffe9a8]">
          {es ? "Audio e Iconografía" : "Audio & Iconography"}
        </span>
        <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">
          {es
            ? "Los efectos sonoros se sintetizan en tiempo real con Web Audio API. Los íconos de interfaz utilizan librerías abiertas (Font Awesome, Game Icons y Material Design)."
            : "Sound effects are synthesized in real time via Web Audio API. UI icons are powered by open-source icon sets (Font Awesome, Game Icons, and Material Design)."}
        </p>
      </div>
    </div>
  );
};

export default Artists;
