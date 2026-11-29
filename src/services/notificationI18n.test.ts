import { describe, it, expect, beforeEach } from "vitest";
import i18n from "../i18n";
import { translateNotificationContent, translateNotificationTitle } from "./notificationI18n";

describe("notificationI18n", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("es");
  });

  it("translates weekly league, duel, and legion notifications to Spanish", () => {
    const t = i18n.t.bind(i18n);
    expect(translateNotificationTitle("1v1 Arena Duel", t)).toBe("Duelo 1v1 en la Arena");
    expect(translateNotificationTitle("New Legion Recruit", t)).toBe("Nuevo recluta en tu Legión");
    expect(translateNotificationContent("League EMPEROR — #1 place! You won $10000.", t)).toBe(
      "¡Liga Emperadores del Coliseo — #1 puesto! Ganaste $10000."
    );
    expect(
      translateNotificationContent("You won your 1v1 duel against Maximus for $1950!", t)
    ).toBe("¡Ganaste tu duelo 1v1 contra Maximus y cobraste $1950!");
    expect(
      translateNotificationContent(
        "Brutus joined your Legion! You'll earn $1500 when they reach Level 8 (after 48h).",
        t
      )
    ).toContain("48h");
    expect(
      translateNotificationContent(
        "Legion welcome bonus unlocked! You received $500 for reaching Level 3.",
        t
      )
    ).toContain("Nivel 3");
    expect(
      translateNotificationContent("Your recruit Brutus reached Level 8! You earned $1500.", t)
    ).toContain("Ganaste $1500");
  });
});
