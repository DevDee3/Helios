import { formatUnits, parseUnits } from "viem";

const WAD = 10n ** 18n;

/** Token amount with up to `places` decimals, truncated (never rounded up). */
export function formatAmount(value: bigint, decimals: number, places = 4): string {
  const [whole = "0", fraction = ""] = formatUnits(value, decimals).split(".");
  const kept = fraction.slice(0, places).replace(/0+$/, "");
  const grouped = BigInt(whole).toLocaleString("en-US");
  if (kept) return `${grouped}.${kept}`;
  if (value > 0n && whole === "0") return `<${(10 ** -places).toFixed(places)}`;
  return grouped;
}

/** Underlying shares represented by a raw balance, given the token's corporate-action multiplier. */
export function toShares(raw: bigint, multiplier: bigint): bigint {
  return (raw * multiplier) / WAD;
}

/** Parse user input into base units. Returns undefined for anything that is not a plain positive amount. */
export function parseAmount(input: string, decimals: number): bigint | undefined {
  const text = input.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return undefined;
  if ((text.split(".")[1]?.length ?? 0) > decimals) return undefined;
  const value = parseUnits(text, decimals);
  return value > 0n && value < 1n << 128n ? value : undefined;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export const percent = (bps: number) => `${bps / 100}%`;
