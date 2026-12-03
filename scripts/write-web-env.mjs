// Turn a deployment file into web/.env.local.
// Usage: node scripts/write-web-env.mjs <deployment.json> [rpcUrl]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [file, rpcUrl] = process.argv.slice(2);
if (!file) {
  console.error("usage: node scripts/write-web-env.mjs <deployment.json> [rpcUrl]");
  process.exit(1);
}

const d = JSON.parse(readFileSync(resolve(file), "utf8"));
const target = join(dirname(fileURLToPath(import.meta.url)), "..", "web", ".env.local");
const lines = [
  `NEXT_PUBLIC_CHAIN_ID=${d.chainId}`,
  `NEXT_PUBLIC_RPC_URL=${rpcUrl ?? "https://sepolia.base.org"}`,
  `NEXT_PUBLIC_WALLS_ADDRESS=${d.walls}`,
  `NEXT_PUBLIC_FAUCET_ADDRESS=${d.faucet ?? ""}`,
  `NEXT_PUBLIC_DEPLOY_BLOCK=${d.deployBlock}`,
  "NEXT_PUBLIC_BUILDER_CODE=",
];
writeFileSync(target, lines.join("\n") + "\n");
console.log(`wrote ${target}`);
