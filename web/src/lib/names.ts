import type { Address } from "viem";

const reserved = /(?:^|[^\p{L}\p{N}])(captain|admin|helios|official|mod|support|team)(?:$|[^\p{L}\p{N}])/iu;
const allowed = /^[\p{L}\p{N} ._'’-]+$/u;
const adjectives = ["Bronze", "Bright", "Cinder", "Copper", "Dawn", "Ember", "Golden", "Iron", "Kind", "Lunar", "Quiet", "River", "Solar", "Steady", "Violet", "Wild"];
const nouns = ["Falcon", "Fox", "Grove", "Harbor", "Heron", "Lantern", "Lion", "Marten", "Oak", "Orbit", "Raven", "Shield", "Sparrow", "Summit", "Tiger", "Vale"];

export type NameResult = { ok: true; name: string } | { ok: false; error: string };

export function normalizeName(value: unknown): NameResult {
  if (typeof value !== "string") return { ok: false, error: "Enter a display name." };
  const name = value.trim().replace(/\s+/gu, " ");
  const length = [...name].length;
  if (length < 2 || length > 24) return { ok: false, error: "Use 2 to 24 characters." };
  if (name.toLowerCase().startsWith("0x")) return { ok: false, error: "A display name cannot start with 0x." };
  if (!allowed.test(name)) return { ok: false, error: "Use letters, numbers, spaces, ., _, ', or -." };
  if (reserved.test(name)) return { ok: false, error: "That display name is reserved." };
  return { ok: true, name };
}

export function nameMessage(name: string, address: Address, wallId: bigint, chainId: number, issuedAt: number) {
  return `Helios display name\nName: ${name}\nWallet: ${address.toLowerCase()}\nWall: ${wallId.toString()}\nChain: ${chainId}\nIssued: ${issuedAt}`;
}

export function generatedName(address: string): string {
  const hex = address.toLowerCase().replace(/^0x/, "");
  const seed = [...hex].reduce((sum, char) => (sum * 33 + Number.parseInt(char, 16)) >>> 0, 5381);
  return `${adjectives[seed % adjectives.length]} ${nouns[(seed >>> 4) % nouns.length]} ${hex.slice(-4)}`;
}

export function displayName(names: Record<string, string> | undefined, address: string) {
  return names?.[address.toLowerCase()] ?? generatedName(address);
}
