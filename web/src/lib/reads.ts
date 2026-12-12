import { parseAbiItem, type Address, type PublicClient } from "viem";
import { wallsAbi } from "./abi";
import { tokenAbi } from "./tokenAbi";
import type { Member } from "./wall";

export interface TokenMeta {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  /** Shares per raw token unit, 18 decimals. */
  multiplier: bigint;
}

export interface WallData {
  id: bigint;
  token: Address;
  sealsAt: number;
  endsAt: number;
  breakFeeBps: number;
  captain: Address;
  emblem: number;
  minStake: bigint;
  totalStaked: bigint;
  balance: bigint;
  name: string;
  roster: Member[];
}

export async function readRaisedAt(client: PublicClient, walls: Address, wallId: bigint, deployBlock: bigint): Promise<number | undefined> {
  const head = await client.getBlockNumber();
  const event = parseAbiItem("event WallRaised(uint256 indexed wallId,address indexed captain,address indexed token,uint40 sealsAt,uint40 endsAt,uint16 breakFeeBps,uint128 minStake,uint8 emblem,string name)");
  let logs: Awaited<ReturnType<PublicClient["getLogs"]>> | undefined;
  try {
    logs = await client.getLogs({ address: walls, event, args: { wallId }, fromBlock: deployBlock, toBlock: head });
  } catch {
    logs = undefined;
  }
  if (logs?.length === 0) logs = undefined;
  if (logs === undefined) {
    for (let i = 0; i < 40 && logs === undefined; i++) {
      const toBlock = head - BigInt(i * 9_000);
      const fromBlock = toBlock > deployBlock && toBlock >= 9_000n ? toBlock - 9_000n + 1n : deployBlock;
      if (toBlock < deployBlock) break;
      try {
        const chunk = await client.getLogs({ address: walls, event, args: { wallId }, fromBlock, toBlock });
        if (chunk.length > 0) logs = chunk;
      } catch { /* keep scanning smaller windows */ }
    }
  }
  const log = logs?.[0];
  if (!log?.blockNumber) return undefined;
  const block = await client.getBlock({ blockNumber: log.blockNumber });
  return Number(block.timestamp);
}

const PAGE = 200n;

export async function readToken(client: PublicClient, address: Address): Promise<TokenMeta> {
  const base = { address, abi: tokenAbi } as const;
  const [name, symbol, decimals, multiplier] = await Promise.all([
    client.readContract({ ...base, functionName: "name" }),
    client.readContract({ ...base, functionName: "symbol" }),
    client.readContract({ ...base, functionName: "decimals" }),
    // Plain ERC-20s have no multiplier.
    client.readContract({ ...base, functionName: "multiplier" }).catch(() => 10n ** 18n),
  ]);
  return { address, name, symbol, decimals, multiplier };
}

export async function readWall(client: PublicClient, walls: Address, id: bigint): Promise<WallData> {
  const base = { address: walls, abi: wallsAbi } as const;
  const wall = await client.readContract({ ...base, functionName: "getWall", args: [id] });
  const roster: Member[] = [];
  for (let offset = 0n; offset < BigInt(wall.memberCount); offset += PAGE) {
    const page = await client.readContract({ ...base, functionName: "getRoster", args: [id, offset, PAGE] });
    roster.push(...page);
  }
  return {
    id,
    token: wall.token,
    sealsAt: wall.sealsAt,
    endsAt: wall.endsAt,
    breakFeeBps: wall.breakFeeBps,
    captain: wall.captain,
    emblem: wall.emblem,
    minStake: wall.minStake,
    totalStaked: wall.totalStaked,
    balance: wall.balance,
    name: wall.name,
    roster,
  };
}

export interface Snapshot {
  walls: WallData[];
  listed: Address[];
  tokens: Record<Address, TokenMeta>;
}

/** Everything the home and raise pages need. Newest walls first. */
export async function readSnapshot(client: PublicClient, walls: Address): Promise<Snapshot> {
  const base = { address: walls, abi: wallsAbi } as const;
  const [count, listed] = await Promise.all([
    client.readContract({ ...base, functionName: "wallCount" }),
    client.readContract({ ...base, functionName: "listedTokens" }),
  ]);
  const ids = Array.from({ length: Number(count) }, (_, i) => count - BigInt(i));
  const data = await Promise.all(ids.map((id) => readWall(client, walls, id)));
  const addresses = [...new Set([...listed, ...data.map((w) => w.token)])];
  const metas = await Promise.all(addresses.map((a) => readToken(client, a)));
  return {
    walls: data,
    listed: [...listed],
    tokens: Object.fromEntries(metas.map((m) => [m.address, m])),
  };
}
