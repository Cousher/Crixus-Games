import { createHash } from "crypto";
import { describe, it, expect } from "vitest";
import { computeSha256Hex } from "./ProvablyFairBar";

describe("ProvablyFairBar computeSha256Hex", () => {
  it("computes standard SHA-256 hex digest matching backend Node crypto", async () => {
    const seed = "crixus-server-seed-test";
    const expected = createHash("sha256").update(seed).digest("hex");
    const digest = await computeSha256Hex(seed);
    expect(digest).toBe(expected);
  });

  it("matches well-known NIST SHA-256 vectors", async () => {
    expect(await computeSha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    expect(await computeSha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});
