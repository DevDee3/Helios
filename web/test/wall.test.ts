import { describe, expect, it } from "vitest";
import { formation, phaseOf, phaseProgress, stockWar, sunProgress, tally, Standing, type Member } from "@/lib/wall";
import { formatAmount, parseAmount, toShares, formatDuration, percent, shortAddress } from "@/lib/format";
import { parseMember, parseWallId } from "@/lib/params";

const addr = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as const;
const member = (n: number, standing: number): Member => ({ member: addr(n), standing, stake: 1n, spoils: 0n, payout: 0n });

describe("phases", () => {
  const t = { sealsAt: 100, endsAt: 200 };
  it("moves recruiting -> sealed -> matured at exact boundaries", () => {
    expect(phaseOf(t, 99)).toBe("recruiting");
    expect(phaseOf(t, 100)).toBe("sealed");
    expect(phaseOf(t, 199)).toBe("sealed");
    expect(phaseOf(t, 200)).toBe("matured");
  });
  it("sun travels dawn to dusk and clamps", () => {
    expect(sunProgress(t, 50)).toBe(0);
    expect(sunProgress(t, 150)).toBe(0.5);
    expect(sunProgress(t, 500)).toBe(1);
    expect(sunProgress({ sealsAt: 5, endsAt: 5 }, 5)).toBe(1);
  });
  it("follows recruiting and then resets for the hold term", () => {
    const terms = { sealsAt: 200, endsAt: 400 };
    expect(phaseProgress(terms, 100, 100)).toBe(0);
    expect(phaseProgress(terms, 100, 150)).toBe(0.5);
    expect(phaseProgress(terms, 100, 200)).toBe(0);
    expect(phaseProgress(terms, 100, 300)).toBe(0.5);
    expect(phaseProgress(terms, 100, 400)).toBe(1);
    expect(phaseProgress(terms, undefined, 150)).toBe(0);
    expect(phaseProgress({ sealsAt: 100, endsAt: 100 }, 50, 100)).toBe(1);
    expect(phaseProgress(terms, 100, 0)).toBe(0);
    expect(phaseProgress(terms, 100, 999)).toBe(1);
  });
});

describe("roster maths", () => {
  const roster = [member(1, Standing.Holding), member(2, Standing.Broke), member(3, Standing.Survived), member(4, Standing.Holding)];
  it("tallies standings", () => expect(tally(roster)).toEqual({ holding: 2, broke: 1, survived: 1 }));
  it("ranks stocks by shields still standing", () => {
    const a = addr(0xa), b = addr(0xb), c = addr(0xc);
    const war = stockWar(
      [
        { token: a, totalStaked: 10n, roster: [member(1, Standing.Holding)] },
        { token: b, totalStaked: 5n, roster: [member(2, Standing.Holding), member(3, Standing.Survived), member(4, Standing.Broke)] },
      ],
      [c],
    );
    expect(war.map((r) => r.token)).toEqual([b, a, c]);
    expect(war[0]).toMatchObject({ standing: 2, fallen: 1, walls: 1 });
    expect(war[2]).toMatchObject({ standing: 0, walls: 0 });
  });
});

describe("formation", () => {
  it.each([0, 1, 2, 7, 25, 60])("seats %i shields inside the box without overlap", (n) => {
    const seats = formation(n);
    expect(seats).toHaveLength(n);
    for (const s of seats) {
      expect(s.x - s.r).toBeGreaterThanOrEqual(-0.01);
      expect(s.x + s.r).toBeLessThanOrEqual(100.01);
      expect(s.y - s.r).toBeGreaterThanOrEqual(-0.01);
      expect(s.y + s.r).toBeLessThanOrEqual(100.01);
    }
    for (let i = 0; i < seats.length; i++)
      for (let j = i + 1; j < seats.length; j++)
        expect(Math.hypot(seats[i]!.x - seats[j]!.x, seats[i]!.y - seats[j]!.y)).toBeGreaterThan((seats[i]!.r + seats[j]!.r) * 0.95);
  });
});

describe("amounts", () => {
  it("formats and parses round-trip", () => {
    expect(parseAmount("1.5", 8)).toBe(150000000n);
    expect(formatAmount(150000000n, 8)).toBe("1.5");
    expect(parseAmount("", 8)).toBeUndefined();
    expect(parseAmount("abc", 8)).toBeUndefined();
    expect(parseAmount("1.123456789", 8)).toBeUndefined();
  });
  it("scales by multiplier", () => expect(toShares(100n, 15n * 10n ** 17n)).toBe(150n));
  it("helpers", () => {
    expect(percent(1000)).toBe("10%");
    expect(shortAddress(addr(0xabcdef))).toMatch(/^0x0000…cdef$/);
    expect(formatDuration(90)).toBeTruthy();
  });
});

describe("route params", () => {
  it("accepts only sane wall ids", () => {
    expect(parseWallId("12")).toBe(12n);
    for (const bad of ["0", "-1", "01", "1.5", "x", "1".repeat(19)]) expect(parseWallId(bad)).toBeUndefined();
  });
  it("normalises member addresses", () => {
    expect(parseMember(addr(0xabc))).toMatch(/^0x/);
    expect(parseMember("nope")).toBeUndefined();
  });
});
