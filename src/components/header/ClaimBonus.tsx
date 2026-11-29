import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { FaGift } from "react-icons/fa";
import MainButton from "../MainButton";
import { claimBonus } from "../../services/users/UserServices";
import Countdown from "../Countdown";
import UserContext from "../../UserContext";
import { User } from "../../components/Types";
import sound from "../../services/sound";
import { coinRainEmitter } from "../CoinRain";
import { translateApiMessage } from "../../services/apiMessageI18n";

interface IBonus {
    bonusDate: string;
    userData: User;
    compact?: boolean;
}

const MAX_BONUS_WALLET_BALANCE = 1500;

const ClaimBonus: React.FC<IBonus> = ({ bonusDate, userData, compact = false }) => {
    const { t, i18n } = useTranslation();
    const es = (i18n.language || "es").startsWith("es");
    const [bonusAvailable, setBonusAvailable] = useState(false);
    const [loadingBonus, setLoadingBonus] = useState(false);
    const { toogleUserFlow, toogleUserData } = useContext(UserContext);

    const balanceTooHigh = (userData?.walletBalance || 0) >= MAX_BONUS_WALLET_BALANCE;
    const canClaim = bonusAvailable && !balanceTooHigh && !loadingBonus;

    useEffect(() => {
        if (!bonusDate) {
            setBonusAvailable(true);
            return;
        }
        const check = () => {
            const distance = new Date(bonusDate).getTime() - Date.now();
            setBonusAvailable(distance <= 0);
            return distance <= 0;
        };
        if (check()) return;
        const interval = setInterval(() => {
            if (check()) clearInterval(interval);
        }, 1000);
        return () => clearInterval(interval);
    }, [bonusDate]);

    const claimUserBonus = async () => {
        if (balanceTooHigh) {
            toast.info(
                es
                    ? `El bono de rescate está disponible cuando tu saldo baja de $${MAX_BONUS_WALLET_BALANCE.toLocaleString("es-AR")}`
                    : `Rescue bonus is available when your balance is under $${MAX_BONUS_WALLET_BALANCE.toLocaleString()}`,
                { theme: "dark" }
            );
            return;
        }
        setLoadingBonus(true);
        try {
            const res = await claimBonus();
            sound.play("bonus");
            coinRainEmitter.trigger(40);
            toogleUserFlow(false);
            setBonusAvailable(false);
            toast.success(`+$${res.value.toLocaleString(es ? "es-AR" : "en-US")}`, { theme: "dark" });
            toogleUserData({
                ...userData,
                nextBonus: res.nextBonus,
                walletBalance:
                    typeof res.walletBalance === "number"
                        ? res.walletBalance
                        : userData.walletBalance + res.value,
            });
        } catch (error: any) {
            toast.error(translateApiMessage(error, t("toast.connError")), { theme: "dark" });
        } finally {
            setLoadingBonus(false);
        }
    };

    const balanceCapLabel = es ? "Saldo < $1.5k" : "Bal < $1.5k";
    const balanceCapTooltip = es
        ? "Bono de rescate: disponible cuando tu saldo es menor a $1.500"
        : "Rescue bonus: available when your balance is under $1,500";

    if (compact) {
        return (
            <button
                type="button"
                onClick={claimUserBonus}
                disabled={!bonusAvailable || loadingBonus}
                title={
                    balanceTooHigh
                        ? balanceCapTooltip
                        : bonusAvailable
                        ? t("nav.claimBonus")
                        : es
                        ? "Próximo bono de rescate"
                        : "Next rescue bonus"
                }
                className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
                    canClaim
                        ? "bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] text-[#1a1204] border-[#fff2c2]/80 shadow-[0_0_18px_rgba(212,175,55,0.5)] hover:brightness-110 cta-pulse cursor-pointer"
                        : "bg-[#17120c] text-[#9b8d6f] border-[#3a2f1d] opacity-85"
                }`}
            >
                <FaGift className={canClaim ? "text-[#1a1204] text-xs" : "text-[#d4af37]/70 text-xs"} />
                {!bonusAvailable ? (
                    <Countdown nextBonus={bonusDate} compact />
                ) : balanceTooHigh ? (
                    <span className="text-[11px] font-bold">{balanceCapLabel}</span>
                ) : (
                    <span>{t("nav.claimBonus")}</span>
                )}
            </button>
        );
    }

    return (
        <MainButton
            text={
                !bonusAvailable ? (
                    <Countdown nextBonus={bonusDate} color="#fff" bold={false} />
                ) : balanceTooHigh ? (
                    es ? "Bono disponible con saldo < $1.500" : "Bonus available under $1,500"
                ) : (
                    t("nav.claimBonus")
                )
            }
            onClick={claimUserBonus}
            pulse={canClaim}
            disabled={!canClaim}
        />
    );
};

export default ClaimBonus;
