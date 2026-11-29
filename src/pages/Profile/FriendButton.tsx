import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import UserContext from "../../UserContext";
import { translateApiMessage } from "../../services/apiMessageI18n";
import {
  getFriendStatus,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
} from "../../services/users/UserServices";

interface Props {
  profileId: string;
  isSameUser: boolean;
}

const FriendButton: React.FC<Props> = ({ profileId, isSameUser }) => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const { isLogged } = useContext(UserContext);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStatus = async () => {
    try {
      const data = await getFriendStatus(profileId);
      setStatus(data.status);
    } catch {
      setStatus(null);
    }
  };

  useEffect(() => {
    if (isLogged && !isSameUser && profileId) {
      loadStatus();
    }
  }, [isLogged, isSameUser, profileId]);

  if (!isLogged || isSameUser || !status || status === "self") {
    return null;
  }

  const run = async (action: () => Promise<any>, successStatus: string, message: string) => {
    setLoading(true);
    try {
      await action();
      setStatus(successStatus);
      toast.success(translateApiMessage(message), { theme: "dark" });
    } catch (error: any) {
      toast.error(translateApiMessage(error), { theme: "dark" });
      loadStatus();
    }
    setLoading(false);
  };

  const baseClass = "px-4 py-2 rounded font-semibold transition-all disabled:opacity-50";

  if (status === "friends") {
    return (
      <button
        type="button"
        className={`${baseClass} bg-[#241c12] hover:bg-red-600`}
        disabled={loading}
        onClick={() => run(() => removeFriend(profileId), "none", "Friend removed")}
      >
        {es ? "Amigos ✓" : "Friends ✓"}
      </button>
    );
  }

  if (status === "requested") {
    return (
      <button type="button" className={`${baseClass} bg-[#241c12] cursor-default`} disabled>
        {es ? "Solicitud enviada" : "Request sent"}
      </button>
    );
  }

  if (status === "incoming") {
    return (
      <div className="flex gap-2">
        <button
          type="button"
          className={`${baseClass} bg-amber-600 hover:bg-amber-700`}
          disabled={loading}
          onClick={() => run(() => acceptFriendRequest(profileId), "friends", "Friend request accepted")}
        >
          {es ? "Aceptar solicitud" : "Accept request"}
        </button>
        <button
          type="button"
          className={`${baseClass} bg-[#241c12] hover:bg-red-600`}
          disabled={loading}
          onClick={() => run(() => declineFriendRequest(profileId), "none", "Request declined")}
        >
          {es ? "Rechazar" : "Decline"}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`${baseClass} bg-amber-600 hover:bg-amber-700`}
      disabled={loading}
      onClick={() => run(() => sendFriendRequest(profileId), "requested", "Friend request sent")}
    >
      {es ? "Agregar amigo" : "Add Friend"}
    </button>
  );
};

export default FriendButton;
