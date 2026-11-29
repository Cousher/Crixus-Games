import { describe, it, expect, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import i18n from "../i18n";
import Monetary from "./Monetary";

describe("Monetary", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("es");
  });

  it("formats whole amounts in es-AR when Spanish is active", () => {
    const { container } = render(<Monetary value={1234} />);
    const text = container.textContent || "";
    expect(text).toBe("$1.234");
  });

  it("shows fractions in es-AR when asked", () => {
    const { container } = render(<Monetary value={1234.5} showFraction />);
    expect(container.textContent || "").toBe("$1.234,5");
  });

  it("adapts formatting to en-US when English is active", async () => {
    await i18n.changeLanguage("en");
    const { container } = render(<Monetary value={1234.5} showFraction />);
    expect(container.textContent || "").toBe("$1,234.5");
  });
});
