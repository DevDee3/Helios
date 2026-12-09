// Campaign metrics for Helios, read straight from chain events.
// Usage: node scripts/metrics.mjs <deployment.json> <rpcUrl> [startDate] [endDate]
//   startDate / endDate are ISO dates (UTC), default: first activity to now.
// Needs web/node_modules (run `npm install` in web/ first).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "..", "web", "package.json"));
const { createPublicClient, http, parseAbiItem, formatUnits, erc20Abi } = require("viem");

const [file, rpcUrl, startArg, endArg] = process.argv.slice(2);
if (!file || !rpcUrl) {
  console.error("usage: node scripts/metrics.mjs <deployment.json> <rpcUrl> [startDate] [endDate]");
  process.exit(1);
}
const d = JSON.parse(readFileSync(resolve(file), "utf8"));
const client = createPublicClient({ transport: http(rpcUrl) });

const events = {
  raised: parseAbiItem("event WallRaised(uint256 indexed wallId, address indexed captain, address indexed token, uint40 sealsAt, uint40 endsAt, uint16 breakFeeBps, uint128 minStake, uint8 emblem, string name)"),
  joined: parseAbiItem("event Joined(uint256 indexed wallId, address indexed member, uint256 stake)"),
  broken: parseAbiItem("event RanksBroken(uint256 indexed wallId, address indexed member, uint256 payout, uint256 fee, uint256 forfeited)"),
  survived: parseAbiItem("event Survived(uint256 indexed wallId, address indexed member, uint256 payout)"),
};

const head = await client.getBlockNumber();
const from = BigInt(d.deployBlock);
const STEP = 190n;

async function logs(event) {
  const out = [];
  for (let s = from; s <= head; s += STEP) {
    const e = s + STEP - 1n > head ? head : s + STEP - 1n;
    out.push(...(await client.getLogs({ address: d.walls, event, fromBlock: s, toBlock: e })));
  }
  return out;
}

const [raised, joined, broken, survived] = await Promise.all(Object.values(events).map(logs));
const all = [...raised, ...joined, ...broken, ...survived];

const stamps = new Map();
for (const b of new Set(all.map((l) => l.blockNumber))) {
  stamps.set(b, Number((await client.getBlock({ blockNumber: b })).timestamp));
}
const when = (l) => stamps.get(l.blockNumber);
const start = startArg ? Date.parse(startArg + "T00:00:00Z") / 1000 : Math.min(...all.map(when));
const end = endArg ? Date.parse(endArg + "T23:59:59Z") / 1000 : Math.floor(Date.now() / 1000);
const inWindow = (l) => when(l) >= start && when(l) <= end;

const wallToken = new Map(raised.map((l) => [l.args.wallId, l.args.token]));
const tokens = [...new Set(raised.map((l) => l.args.token))];
const meta = {};
for (const t of tokens) {
  const [symbol, decimals] = await Promise.all([
    client.readContract({ address: t, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address: t, abi: erc20Abi, functionName: "decimals" }),
  ]);
  meta[t] = { symbol, decimals };
}

const acts = [
  ...raised.map((l) => ({ l, who: l.args.captain, kind: "raise" })),
  ...joined.map((l) => ({ l, who: l.args.member, kind: "join" })),
  ...broken.map((l) => ({ l, who: l.args.member, kind: "break" })),
  ...survived.map((l) => ({ l, who: l.args.member, kind: "withdraw" })),
].filter((a) => inWindow(a.l));

const txs = new Set(acts.map((a) => a.l.transactionHash));
const users = new Set(acts.map((a) => a.who.toLowerCase()));
const holders = new Set(acts.filter((a) => a.kind === "join").map((a) => a.who.toLowerCase()));
const day = (a) => new Date(when(a.l) * 1000).toISOString().slice(0, 10);

const byDay = new Map();
for (const a of acts) (byDay.get(day(a)) ?? byDay.set(day(a), new Set()).get(day(a))).add(a.who.toLowerCase());
const weeks = new Map();
for (const a of acts) {
  const w = Math.floor((when(a.l) - start) / (7 * 86400));
  (weeks.get(w) ?? weeks.set(w, new Set()).get(w)).add(a.who.toLowerCase());
}
const avg = (sets) => (sets.length ? sets.reduce((n, s) => n + s.size, 0) / sets.length : 0);

const volume = {};
const fees = {};
for (const a of acts) {
  const token = wallToken.get(a.l.args.wallId);
  const m = token && meta[token];
  if (!m) continue;
  if (a.kind === "join") volume[m.symbol] = (volume[m.symbol] ?? 0n) + a.l.args.stake;
  if (a.kind === "break") fees[m.symbol] = (fees[m.symbol] ?? 0n) + a.l.args.fee;
}
const fmt = (obj) =>
  Object.entries(obj)
    .map(([s, v]) => `${formatUnits(v, Object.values(meta).find((m) => m.symbol === s).decimals)} ${s}`)
    .join(", ") || "0";

const n = (kind) => acts.filter((a) => a.kind === kind).length;
const fmtDate = (t) => new Date(t * 1000).toISOString().slice(0, 10);

console.log(`Helios metrics, ${fmtDate(start)} to ${fmtDate(end)} (UTC)`);
console.log(`Contract: ${d.walls} (chain ${d.chainId})`);
console.log("");
console.log(`Total volume locked:      ${fmt(volume)}  (per stock; stocks are not summed)`);
console.log(`Unique holders:           ${holders.size}  (wallets that locked stock)`);
console.log(`Unique active wallets:    ${users.size}`);
console.log(`Total transactions:       ${txs.size}`);
console.log(`Avg tx per user:          ${users.size ? (txs.size / users.size).toFixed(2) : 0}`);
console.log(`Avg DAU:                  ${avg([...byDay.values()]).toFixed(1)}  (peak ${Math.max(0, ...[...byDay.values()].map((s) => s.size))}, over ${byDay.size} active days)`);
console.log(`Avg WAU:                  ${avg([...weeks.values()]).toFixed(1)}  (over ${weeks.size} weeks)`);
console.log("");
console.log(`Walls raised:             ${n("raise")}`);
console.log(`Stakes locked (incl. captains): ${n("join")}`);
console.log(`Break-ranks events:       ${n("break")}`);
console.log(`Held to the end:          ${n("withdraw")}`);
console.log(`Break fees shared:        ${fmt(fees)}`);
console.log(`Stocks used:              ${tokens.map((t) => meta[t].symbol).join(", ") || "none"}`);
