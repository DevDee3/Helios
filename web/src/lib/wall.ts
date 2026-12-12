export const Standing = { None: 0, Holding: 1, Broke: 2, Survived: 3 } as const;

export type Phase = "recruiting" | "sealed" | "matured";

export interface Terms {
  sealsAt: number;
  endsAt: number;
}

export function phaseOf({ sealsAt, endsAt }: Terms, now: number): Phase {
  if (now < sealsAt) return "recruiting";
  return now < endsAt ? "sealed" : "matured";
}

export const phaseLabel: Record<Phase, string> = {
  recruiting: "Recruiting",
  sealed: "Sealed",
  matured: "Term complete",
};

/** How far the sun has travelled from dawn (sealing) to dusk (maturity), from 0 to 1. */
export function sunProgress({ sealsAt, endsAt }: Terms, now: number): number {
  if (endsAt <= sealsAt) return 1;
  return Math.min(1, Math.max(0, (now - sealsAt) / (endsAt - sealsAt)));
}

export function phaseProgress({ sealsAt, endsAt }: Terms, raisedAt: number | undefined, now: number): number {
  if (now >= endsAt) return 1;
  if (now < sealsAt) {
    if (raisedAt === undefined || sealsAt <= raisedAt) return 0;
    return Math.min(1, Math.max(0, (now - raisedAt) / (sealsAt - raisedAt)));
  }
  if (endsAt <= sealsAt) return 1;
  return Math.min(1, Math.max(0, (now - sealsAt) / (endsAt - sealsAt)));
}

export interface Member {
  member: `0x${string}`;
  standing: number;
  stake: bigint;
  spoils: bigint;
  payout: bigint;
}

export function tally(roster: readonly Member[]) {
  let holding = 0;
  let broke = 0;
  let survived = 0;
  for (const m of roster) {
    if (m.standing === Standing.Holding) holding++;
    else if (m.standing === Standing.Broke) broke++;
    else if (m.standing === Standing.Survived) survived++;
  }
  return { holding, broke, survived };
}

export interface StockStanding {
  token: `0x${string}`;
  standing: number;
  fallen: number;
  locked: bigint;
  walls: number;
}

/** Ticker war: shields still up (holding or survived) per stock, most first. */
export function stockWar(
  walls: readonly { token: `0x${string}`; totalStaked: bigint; roster: readonly Member[] }[],
  listed: readonly `0x${string}`[] = [],
): StockStanding[] {
  const rows = new Map<`0x${string}`, StockStanding>();
  const row = (token: `0x${string}`) => {
    let r = rows.get(token);
    if (!r) rows.set(token, (r = { token, standing: 0, fallen: 0, locked: 0n, walls: 0 }));
    return r;
  };
  listed.forEach(row);
  for (const wall of walls) {
    const r = row(wall.token);
    const t = tally(wall.roster);
    r.standing += t.holding + t.survived;
    r.fallen += t.broke;
    r.locked += wall.totalStaked;
    r.walls += 1;
  }
  return [...rows.values()].sort(
    (a, b) => b.standing - a.standing || (b.locked > a.locked ? 1 : b.locked < a.locked ? -1 : 0),
  );
}

/** Seat positions on concentric rings around the sun, in join order, in a 100 x 100 box. */
export function formation(count: number): { x: number; y: number; r: number }[] {
  if (count <= 0) return [];
  // Find the largest shield radius at which everyone fits.
  for (let r = 7.5; ; r *= 0.93) {
    const seats: { x: number; y: number; r: number }[] = [];
    for (let ring = 0; seats.length < count; ring++) {
      const radius = 20 + r + ring * r * 2.25;
      if (radius + r > 50) break;
      const capacity = Math.floor((2 * Math.PI * radius) / (r * 2.2));
      const here = Math.min(capacity, count - seats.length);
      for (let i = 0; i < here; i++) {
        const angle = -Math.PI / 2 + (2 * Math.PI * i) / here + (ring % 2 ? Math.PI / here : 0);
        seats.push({ x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle), r });
      }
    }
    if (seats.length === count) return seats;
  }
}
