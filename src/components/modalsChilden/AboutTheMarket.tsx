import { useTranslation } from "react-i18next";

const Row = ({ title, content }: { title: string; content: string }) => (
  <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-3.5">
    <span className="font-black text-[#ffe9a8]">{title}: </span>
    <span className="text-[#d8ccb2] leading-relaxed">{content}</span>
  </div>
);

const AboutTheMarket = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const heading = es ? "Sobre el Mercado de Crixus Games" : "About the Crixus Games Marketplace";
  const intro = es
    ? "En el Mercado virtual podés comprar y vender reliquias obtenidas en cofres con otros gladiadores usando fichas virtuales."
    : "In the virtual Marketplace you can buy and sell relics opened from cases with other gladiators using virtual chips.";

  const rows = es
    ? [
        {
          title: "1. Requisitos de nivel",
          content:
            "Para proteger la economía del Mercado, necesitás ser al menos Nivel 5 para publicar ítems a la venta y Nivel 10 para comprar publicaciones de otros jugadores.",
        },
        {
          title: "2. Bandas de precio por rareza",
          content:
            "Cada rareza (Común, Raro, Épico, Ultra Raro y Único) tiene un rango de precios permitido para evitar manipulaciones y mantener un comercio justo.",
        },
        {
          title: "3. Comisión del 5%",
          content:
            "Al concretarse una venta, se aplica una comisión del 5% del Mercado y recibís el 95% restante en tu saldo de fichas virtuales automáticamente.",
        },
        {
          title: "4. Retiro de publicaciones",
          content:
            "Podés retirar cualquier ítem que hayas publicado en el momento que quieras y vuelve directo a tu inventario sin costo.",
        },
        {
          title: "5. Transparencia total",
          content:
            "Cada publicación muestra el vendedor, la rareza y el precio exacto en fichas virtuales antes de confirmar la compra.",
        },
      ]
    : [
        {
          title: "1. Level requirements",
          content:
            "To keep the Marketplace healthy, you must be at least Level 5 to list items for sale and Level 10 to buy listings from other players.",
        },
        {
          title: "2. Rarity price bands",
          content:
            "Each rarity tier (Common, Rare, Epic, Ultra Rare, and Unique) enforces a valid price range to prevent manipulation and keep trading fair.",
        },
        {
          title: "3. 5% marketplace fee",
          content:
            "When your item sells, a 5% marketplace fee is deducted and the remaining 95% is credited automatically to your virtual chip wallet.",
        },
        {
          title: "4. Cancel listings anytime",
          content:
            "You can remove your own active listing anytime and the item returns straight to your inventory at no cost.",
        },
        {
          title: "5. Full transparency",
          content:
            "Every listing clearly displays the seller, item rarity, and exact virtual chip price before you confirm your purchase.",
        },
      ];

  return (
    <div className="flex flex-col gap-3 text-sm text-white">
      <h2 className="font-display font-black text-xl uppercase tracking-wider gold-text">
        {heading}
      </h2>
      <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">{intro}</p>
      {rows.map((s, i) => (
        <Row key={i} title={s.title} content={s.content} />
      ))}
    </div>
  );
};

export default AboutTheMarket;
