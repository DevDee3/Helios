import { describe, expect, it } from "vitest";
import { generatedName, nameMessage, normalizeName } from "@/lib/names";

describe("display names", () => {
  it("normalizes whitespace and accepts unicode letters", () => {
    expect(normalizeName("  Élan   Fox  ")).toEqual({ ok: true, name: "Élan Fox" });
    expect(normalizeName("A")).toMatchObject({ ok: false });
    expect(normalizeName("a".repeat(25))).toMatchObject({ ok: false });
  });
  it.each(["bad/name", "0xCaptain", "Helios Guard", "official", "support-team"])('rejects "%s"', (value) => {
    expect(normalizeName(value)).toMatchObject({ ok: false });
  });
  it("is deterministic and formatted", () => {
    const address = "0x0000000000000000000000000000000000001234";
    expect(generatedName(address)).toMatch(/^[A-Za-z]+ [A-Za-z]+ 1234$/);
    expect(generatedName(address)).toBe(generatedName(address));
  });
  it("builds the exact signed message", () => {
    expect(nameMessage("Bronze Fox", "0x0000000000000000000000000000000000001234", 7n, 84532, 123)).toBe(
      "Helios display name\nName: Bronze Fox\nWallet: 0x0000000000000000000000000000000000001234\nWall: 7\nChain: 84532\nIssued: 123",
    );
  });
});
