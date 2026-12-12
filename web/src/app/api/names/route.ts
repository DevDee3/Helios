import { type Address, getAddress, isAddress, verifyMessage } from "viem";
import { NextResponse } from "next/server";
import { chain, wallsAddress } from "@/lib/config";
import { nameMessage, normalizeName } from "@/lib/names";
import { getNames, namesEnabled, setName } from "@/lib/nameStore";
import { publicClient } from "@/lib/server";
import { wallsAbi } from "@/lib/abi";

export const dynamic = "force-dynamic";
const jsonHeaders = { "Cache-Control": "no-store" };
const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status, headers: jsonHeaders });

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("a")?.split(",").filter(Boolean) ?? [];
  if (raw.length > 100 || raw.some((value) => !isAddress(value))) return bad("Use up to 100 valid wallet addresses.");
  if (!namesEnabled) return NextResponse.json({ names: {}, enabled: false }, { headers: jsonHeaders });
  try {
    const addresses = raw.map((value) => value.toLowerCase());
    return NextResponse.json({ names: await getNames(addresses), enabled: true }, { headers: jsonHeaders });
  } catch {
    return bad("Names are temporarily unavailable.", 503);
  }
}

export async function POST(request: Request) {
  if (!namesEnabled) return bad("Display names are not configured yet.", 503);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 8_000) return bad("The name request is too large.");
  let body: unknown;
  try { body = await request.json(); } catch { return bad("Send a valid JSON request."); }
  if (!body || typeof body !== "object") return bad("Send a valid name request.");
  const input = body as Record<string, unknown>;
  if (typeof input.address !== "string" || !isAddress(input.address)) return bad("Use a valid wallet address.");
  const address = getAddress(input.address) as Address;
  const normalized = normalizeName(input.name);
  if (!normalized.ok) return bad(normalized.error);
  if (typeof input.wallId !== "string" || !/^\d+$/u.test(input.wallId) || BigInt(input.wallId) === 0n) return bad("Use a valid wall id.");
  if (typeof input.issuedAt !== "number" || !Number.isSafeInteger(input.issuedAt)) return bad("Use a valid issue time.");
  if (typeof input.signature !== "string" || !/^0x[0-9a-f]+$/iu.test(input.signature)) return bad("Sign the display-name message in your wallet.");
  const wallId = BigInt(input.wallId);
  const issuedAt = input.issuedAt;
  if (Math.abs(Math.floor(Date.now() / 1000) - issuedAt) > 600) return bad("That name request has expired.");
  const message = nameMessage(normalized.name, address, wallId, chain.id, issuedAt);
  try {
    const valid = await publicClient.verifyMessage({ address, message, signature: input.signature as `0x${string}` });
    if (!valid) return bad("The wallet signature is not valid.", 401);
    if (!wallsAddress) return bad("The walls contract is not configured.", 503);
    const position = await publicClient.readContract({ address: wallsAddress, abi: wallsAbi, functionName: "getPosition", args: [wallId, address] });
    if (position.standing === 0) return bad("Join this wall before setting a name.", 403);
    const result = await setName(address, normalized.name);
    if (result === "taken") return bad("That name is taken.", 409);
    return NextResponse.json({ ok: true, name: normalized.name }, { headers: jsonHeaders });
  } catch {
    return bad("Names are temporarily unavailable.", 503);
  }
}
