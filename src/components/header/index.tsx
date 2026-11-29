import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { BiArrowBack } from "react-icons/bi";
import { toast } from "react-toastify";
import UserFlow from "./userFlow";
import Navbar from "./Navbar/Navbar";
import UserContext from "../../UserContext";
import CaseOpenedNotification from "./CaseOpenedNotification";
import Notifications from "./Navbar/Notifications";
import Sidebar from "./Sidebar";
import { BasicItem } from "../Types";
import sound from "../../services/sound";
import { translateNotificationContent } from "../../services/notificationI18n";

export interface CaseOpeningItem {
  caseImage: string;
  timestamp: number;
  user: {
    id: string;
    name: string;
    profilePicture: string;
  };
  winningItems: BasicItem[];
}

export interface LiveNotificationPayload {
  message?: string;
}

interface HeaderProps {
  onlineUsers: number;
  recentCaseOpenings: CaseOpeningItem[];
  notification: LiveNotificationPayload | null;
  setNotification: React.Dispatch<React.SetStateAction<LiveNotificationPayload | null>>;
}

interface ItemsQueue {
  items: BasicItem[];
  caseImages: string[];
  user: {
    id: string;
    name: string;
    profilePicture: string;
  };
}

const Header: React.FC<HeaderProps> = ({
  onlineUsers,
  recentCaseOpenings,
  notification,
  setNotification,
}) => {
  const { t } = useTranslation();
  const [openNotifications, setOpenNotifications] = useState<boolean>(false);
  const [openSidebar, setOpenSidebar] = useState<boolean>(false);
  const [ItemsQueue, setItemsQueue] = useState<ItemsQueue[]>([]);

  const { isLogged, openUserFlow } = useContext(UserContext);
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === "/";

  useEffect(() => {
    if (openNotifications === true) {
      setNotification(null);
    }
  }, [openNotifications, setNotification]);

  useEffect(() => {
    if (notification?.message) {
      sound.play("notify");
      toast.info(translateNotificationContent(notification.message, t));
    }
  }, [notification, t]);

  useEffect(() => {
    if (recentCaseOpenings.length > 0) {
      const newItems = recentCaseOpenings.map((opening) => ({
        items: opening.winningItems,
        caseImages: [opening.caseImage],
        user: opening.user,
      }));
      setItemsQueue(newItems);
    }
  }, [recentCaseOpenings]);

  return (
    <header className="flex flex-col px-2 sm:px-4 pt-2.5 sm:pt-3 pb-1 w-full items-center relative z-40">
      <Navbar
        onlineUsers={onlineUsers}
        openNotifications={openNotifications}
        setOpenNotifications={setOpenNotifications}
        openSidebar={openSidebar}
        setOpenSidebar={setOpenSidebar}
      />

      {/* Modals / Popovers anchored cleanly */}
      <div className="flex items-center justify-center w-full">
        <div className="flex items-center justify-center relative w-full max-w-[1440px]">
          {openUserFlow && <UserFlow />}
          {isLogged && openNotifications && (
            <Notifications
              openNotifications={openNotifications}
              setOpenNotifications={setOpenNotifications}
            />
          )}
        </div>
      </div>

      {/* Live Case Drops Ticker */}
      {recentCaseOpenings.length > 0 && (
        <div className="flex flex-col gap-1 pt-2 items-center justify-center w-full">
          <div className="flex flex-col max-w-[1440px] w-full">
            <span className="text-[#9c8f73] text-[10px] font-bold uppercase tracking-[0.2em] mb-1">
              {t("nav.liveDrop")}
            </span>
            <div className="flex h-28 bg-[#0e0c0a] rounded-xl border border-[#d4af37]/20 overflow-hidden">
              <div className="flex overflow-hidden justify-start">
                {ItemsQueue.map((opening, index) => (
                  <CaseOpenedNotification
                    key={index}
                    item={opening.items[0]}
                    caseImage={opening.caseImages[0]}
                    user={opening.user}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Back Button on inner pages */}
      {!isHome && (
        <div className="w-full max-w-[1440px] pt-2.5 pb-1 px-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full bg-[#17120c]/85 hover:bg-[#241c12] border border-[#d4af37]/25 hover:border-[#d4af37]/60 text-xs font-bold uppercase tracking-wider text-[#b9a77a] hover:text-[#ffe9a8] transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966]"
          >
            <BiArrowBack className="text-sm text-[#d4af37]" />
            <span>{t("nav.back")}</span>
          </button>
        </div>
      )}

      {openSidebar && <Sidebar closeSidebar={() => setOpenSidebar(false)} />}
    </header>
  );
};

export default Header;
