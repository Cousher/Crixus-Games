import { useTranslation } from "react-i18next";

interface IMonetaryProps {
  value: number;
  showFraction?: boolean;
}

const Monetary: React.FC<IMonetaryProps> = ({ value, showFraction = false }) => {
  const { i18n } = useTranslation();
  const locale = (i18n?.language || "es").startsWith("en") ? "en-US" : "es-AR";
  const safeVal = Number.isFinite(value) ? value : 0;
  const negative = safeVal < 0;
  const formattedNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: showFraction ? 2 : 0,
  }).format(Math.abs(safeVal));

  return <span>{negative ? `-$${formattedNumber}` : `$${formattedNumber}`}</span>;
};

export default Monetary;
