import { describe, it, expect } from "vitest";
import { translateApiMessage } from "./apiMessageI18n";

describe("translateApiMessage", () => {
  it("translates backend English error strings to Spanish", () => {
    expect(translateApiMessage("Bonus not yet available", undefined, "es")).toBe(
      "¡El bono todavía no está disponible!"
    );
    expect(translateApiMessage("Bonus not yet available!", undefined, "es")).toBe(
      "¡El bono todavía no está disponible!"
    );
    expect(
      translateApiMessage({ response: { data: { message: "Insufficient balance" } } }, undefined, "es")
    ).toBe("Saldo insuficiente");
  });

  it("preserves English messages when language is English", () => {
    expect(translateApiMessage("Bonus not yet available", undefined, "en")).toBe(
      "Bonus not yet available"
    );
  });

  it("uses fallback when message is empty", () => {
    expect(translateApiMessage({}, "Error de conexión", "es")).toBe("Error de conexión");
  });

  it("translates dynamic marketplace rarity price band and daily bonus limit errors", () => {
    expect(
      translateApiMessage("Daily bonus limit reached, come back tomorrow", undefined, "es")
    ).toBe("Alcanzaste el límite diario de bonos, volvé mañana");
    expect(
      translateApiMessage("Price must be between $50 and $1000 for this rarity", undefined, "es")
    ).toContain("$50");
    expect(
      translateApiMessage("Price must be between $50 and $1000 for this rarity", undefined, "es")
    ).toContain("rareza");
  });

  it("translates poker, roulette, rescue cap, and claimed bonus messages", () => {
    expect(translateApiMessage("Not your turn", undefined, "es")).toBe("Todavía no es tu turno");
    expect(translateApiMessage("Table is full", undefined, "es")).toBe("La mesa está llena");
    expect(
      translateApiMessage("Bonus is only available when your balance is under $1500", undefined, "es")
    ).toContain("1.500");
    expect(
      translateApiMessage("Maximum 30 numbers can be covered per spin", undefined, "es")
    ).toContain("30 números");
    expect(
      translateApiMessage(
        "You must be at least level 5 for high-stake or private PvP poker tables",
        undefined,
        "es"
      )
    ).toContain("nivel 5");
    expect(translateApiMessage("Claimed $500!", undefined, "es")).toBe("¡Reclamaste $500!");
  });
});
