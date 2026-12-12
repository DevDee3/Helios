import "server-only";

type Store = Map<string, string>;
const memory = ((globalThis as typeof globalThis & { __heliosNames?: Store }).__heliosNames ??= new Map());

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const namesEnabled = Boolean(url && token) || process.env.NODE_ENV !== "production";

function key(address: string) { return `helios:name:${address.toLowerCase()}`; }
function takenKey(name: string) { return `helios:taken:${name.toLocaleLowerCase()}`; }

async function redis(path: string, body: unknown): Promise<unknown> {
  if (!url || !token) throw new Error("name store is not configured");
  const response = await fetch(`${url.replace(/\/$/u, "")}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`name store returned ${response.status}`);
  return response.json();
}

export async function getNames(addresses: readonly string[]): Promise<Record<string, string>> {
  const normalized = addresses.map((address) => address.toLowerCase());
  if (!url || !token) return Object.fromEntries(normalized.flatMap((address) => memory.has(key(address)) ? [[address, memory.get(key(address))!]] : []));
  const result: unknown = await redis("", ["MGET", ...normalized.map(key)]);
  const values: unknown[] = Array.isArray(result)
    ? result
    : result && typeof result === "object" && "result" in result && Array.isArray(result.result)
      ? result.result
      : [];
  return Object.fromEntries(normalized.flatMap((address, index) => typeof values?.[index] === "string" ? [[address, values[index] as string]] : []));
}

export async function setName(address: string, name: string): Promise<"saved" | "taken"> {
  const owner = address.toLowerCase();
  const nameKey = key(owner);
  const reservation = takenKey(name);
  if (!url || !token) {
    const existingOwner = memory.get(reservation);
    if (existingOwner && existingOwner !== owner) return "taken";
    const oldName = memory.get(nameKey);
    if (oldName && oldName.toLocaleLowerCase() !== name.toLocaleLowerCase()) memory.delete(takenKey(oldName));
    memory.set(reservation, owner);
    memory.set(nameKey, name);
    return "saved";
  }
  const oldNameResponse = await redis("", ["GET", nameKey]) as { result?: unknown };
  const oldName = typeof oldNameResponse.result === "string" ? oldNameResponse.result : undefined;
  const claimed = await redis("", ["SET", reservation, owner, "NX"]) as { result?: unknown };
  if (claimed.result !== "OK") {
    const current = await redis("", ["GET", reservation]) as { result?: unknown };
    if (current.result !== owner) return "taken";
  }
  const commands: unknown[][] = [["SET", nameKey, name]];
  if (oldName && oldName.toLocaleLowerCase() !== name.toLocaleLowerCase()) commands.push(["DEL", takenKey(oldName)]);
  await redis("pipeline", commands);
  return "saved";
}

export function resetMemoryNames() {
  memory.clear();
}
