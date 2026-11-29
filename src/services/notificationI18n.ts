import type { TFunction } from "i18next";

// Notifications are stored in the DB as plain English text by the backend
// (leagues, duel, referrals, friendsRoutes, marketplaceRoutes). Matching the
// known templates here translates both new and already-stored notifications
// cleanly into the active UI language without a DB migration.

const MONEY = String.raw`(?:\$|K₽|KP)?\s*(\d+(?:[.,]\d+)*)\s*(?:K₽|KP)?`;

const LEAGUE_LABELS: Record<string, { es: string; en: string }> = {
  bronze: { es: "Arena de Bronce", en: "Bronze Arena" },
  silver: { es: "Guardia de Plata", en: "Silver Guard" },
  gold: { es: "Legión de Oro", en: "Golden Legion" },
  legion: { es: "Pretorianos", en: "Praetorians" },
  emperor: { es: "Emperadores del Coliseo", en: "Colosseum Emperors" },
};

type Rule = {
  re: RegExp;
  render: (t: TFunction, m: RegExpMatchArray) => string;
};

const titleRules: Rule[] = [
  { re: /^Award - (\d+) place$/i, render: (t, m) => t("notif.awardTitle", { place: m[1] }) },
  { re: /^Friend request accepted$/i, render: (t) => t("notif.friendAcceptedTitle") },
  { re: /^Friend request$/i, render: (t) => t("notif.friendRequestTitle") },
  { re: /^Item Sold$/i, render: (t) => t("notif.itemSoldTitle") },
  { re: /^1v1 Arena Duel$/i, render: (t) => t("notif.duelTitle") },
  { re: /^New Legion Recruit$/i, render: (t) => t("notif.refJoinedTitle") },
  { re: /^Legion Welcome Bonus$/i, render: (t) => t("notif.refWelcomeTitle") },
  { re: /^Legion Recruit Activated$/i, render: (t) => t("notif.refActivatedTitle") },
];

const contentRules: Rule[] = [
  {
    re: new RegExp(`^League ([A-Z]+) [—-] #(\\d+) place! You won ${MONEY}\\.?$`, "i"),
    render: (t, m) => {
      const tier = m[1].toLowerCase();
      const isEn = t("nav.rewards") === "Rewards";
      const league = LEAGUE_LABELS[tier] ? (isEn ? LEAGUE_LABELS[tier].en : LEAGUE_LABELS[tier].es) : m[1];
      return t("notif.leagueAwardContent", { league, place: m[2], amount: m[3] });
    },
  },
  {
    re: new RegExp(`^You have been awarded ${MONEY} for being in the top 3 on the leaderboard!?$`, "i"),
    render: (t, m) => t("notif.awardContent", { amount: m[1] }),
  },
  {
    re: /^(.+) sent you a friend request$/i,
    render: (t, m) => t("notif.friendRequestContent", { user: m[1] }),
  },
  {
    re: /^(.+) accepted your friend request$/i,
    render: (t, m) => t("notif.friendAcceptedContent", { user: m[1] }),
  },
  {
    re: new RegExp(
      `^Your (.+?) has been sold for ${MONEY}(?: \\(you received ${MONEY} after the ([\\d.]+)% market fee\\))?\\.?$`,
      "i"
    ),
    render: (t, m) =>
      t("notif.itemSoldContent", { item: m[1], price: m[2] }) +
      (m[3] ? t("notif.itemSoldFee", { payout: m[3], fee: m[4] }) : ""),
  },
  {
    re: new RegExp(`^You won your 1v1 duel against (.+?) for ${MONEY}!$`, "i"),
    render: (t, m) => t("notif.duelWon", { opponent: m[1], amount: m[2] }),
  },
  {
    re: new RegExp(`^(.+?) won your 1v1 duel \\(${MONEY}\\)\\.?$`, "i"),
    render: (t, m) => t("notif.duelLost", { opponent: m[1], amount: m[2] }),
  },
  {
    re: new RegExp(
      `^(.+?) joined your Legion! You'll earn ${MONEY} when they reach Level (\\d+)(?: \\(after 48h\\))?\\.?$`,
      "i"
    ),
    render: (t, m) => t("notif.refJoinedContent", { user: m[1], amount: m[2], level: m[3] }),
  },
  {
    re: new RegExp(
      `^Legion welcome bonus unlocked! You received ${MONEY} for reaching Level (\\d+)\\.?$`,
      "i"
    ),
    render: (t, m) => t("notif.refWelcomeContent", { amount: m[1], level: m[2] }),
  },
  {
    re: new RegExp(
      `^Your recruit (.+?) reached Level (\\d+)! You earned ${MONEY}\\.?$`,
      "i"
    ),
    render: (t, m) => t("notif.refActivatedContent", { user: m[1], level: m[2], amount: m[3] }),
  },
];

const apply = (rules: Rule[], text: string, t: TFunction): string => {
  const clean = (text || "").trim();
  for (const rule of rules) {
    const m = clean.match(rule.re);
    if (m) return rule.render(t, m);
  }
  return clean.replace(/K₽|KP/g, "$");
};

export const translateNotificationTitle = (text: string, t: TFunction) => apply(titleRules, text, t);
export const translateNotificationContent = (text: string, t: TFunction) => apply(contentRules, text, t);
