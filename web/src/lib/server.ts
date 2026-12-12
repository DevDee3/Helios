import "server-only";
import { type PublicClient, createPublicClient, http } from "viem";
import { chain, rpcUrl, wallsAddress } from "./config";
import { readToken, readWall } from "./reads";

export const publicClient = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 5_000 }) }) as unknown as PublicClient;

/** A wall for metadata and share cards. Returns undefined rather than failing the page. */
export async function loadWall(id: bigint) {
  if (!wallsAddress) return undefined;
  try {
    const wall = await readWall(publicClient, wallsAddress, id);
    return { wall, token: await readToken(publicClient, wall.token) };
  } catch {
    return undefined;
  }
}
