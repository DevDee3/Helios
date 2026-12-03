// End-to-end check on a local Base chain with the real B20 precompiles.
// Needs base-anvil/base-forge/base-cast on PATH as anvil/forge/cast (or ANVIL_BIN, FORGE_BIN, CAST_BIN).
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const web = join(root, "web");
const RPC = "http://127.0.0.1:8545";
const SITE = "http://127.0.0.1:3100";
const CODE = "helios-e2e";
const bin = (name, env) => process.env[env] || name;
const procs = [];
const log = (m) => console.log(`\n▶ ${m}`);
const fail = (m) => { throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpc(method, params = []) {
  const res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await res.json();
  if (j.error) fail(`${method}: ${j.error.message}`);
  return j.result;
}
const cast = (...args) => execFileSync(bin("cast", "CAST_BIN"), [...args, "--rpc-url", RPC], { encoding: "utf8" }).trim();

function start(cmd, args, opts, ready) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"], detached: true });
    procs.push(p);
    let out = "";
    const onData = (d) => { out += d; if (ready.test(out)) resolve(p); };
    p.stdout.on("data", onData);
    p.stderr.on("data", onData);
    p.on("exit", (c) => reject(new Error(`${cmd} exited ${c}\n${out.slice(-2000)}`)));
    setTimeout(() => reject(new Error(`${cmd} not ready:\n${out.slice(-2000)}`)), 240_000);
  });
}
const stopAll = () => procs.forEach((p) => { try { process.kill(-p.pid); } catch {} });
process.on("exit", stopAll);

const shim = (index) => `
(() => {
  const RPC = ${JSON.stringify(RPC)};
  let account;
  const call = async (method, params = []) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; e.data = j.error.data; throw e; }
    return j.result;
  };
  const listeners = {};
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (!account) account = (await call("eth_accounts"))[${index}];
      switch (method) {
        case "eth_requestAccounts":
        case "eth_accounts": return [account];
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain": return null;
        case "wallet_requestPermissions": return [{ parentCapability: "eth_accounts" }];
        case "wallet_getPermissions": return [{ parentCapability: "eth_accounts" }];
        case "eth_signTypedData_v4": window.__signed = (window.__signed || 0) + 1; return call(method, [account, params[1]]);
        case "eth_sendTransaction": { (window.__sent = window.__sent || []).push(params[0].data); return call(method, params); }
        default: return call(method, params);
      }
    },
    on: (e, f) => { (listeners[e] ||= []).push(f); },
    removeListener: (e, f) => { listeners[e] = (listeners[e] || []).filter((x) => x !== f); },
  };
})();`;

async function actor(browser, index) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(shim(index));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("  pageerror:", e.message));
  page.setDefaultTimeout(30_000);
  return page;
}
async function connect(page) {
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  await page.getByRole("button", { name: /browser wallet|metamask|injected/i }).first().click();
  await page.getByRole("button", { name: /^0x[0-9a-f]{4}…/i }).first().waitFor();
}
async function faucet(page) {
  const button = page.getByRole("button", { name: "Get free test stocks" });
  await button.first().click();
  // The faucet hides itself once the wallet holds test stocks.
  await button.first().waitFor({ state: "detached" });
}
async function warp(seconds) {
  await rpc("evm_increaseTime", [seconds]);
  await rpc("evm_mine");
}

try {
  log("Starting local Base chain and deploying");
  const env = { ...process.env, ANVIL_BIN: bin("anvil", "ANVIL_BIN"), FORGE_BIN: bin("forge", "FORGE_BIN"), CAST_BIN: bin("cast", "CAST_BIN") };
  await start("bash", [join(root, "contracts", "local-chain.sh")], { env }, /Local chain running/);

  log("Building and serving the app");
  const webEnv = { ...process.env, NEXT_PUBLIC_BUILDER_CODE: CODE, NEXT_PUBLIC_SITE_URL: SITE };
  execFileSync("npx", ["next", "build"], { cwd: web, env: webEnv, stdio: "inherit" });
  await start("npx", ["next", "start", "-p", "3100", "-H", "127.0.0.1"], { cwd: web, env: webEnv }, /Ready|started server/i);

  const deployment = JSON.parse(readFileSync(join(root, "contracts", "deployments", "31337.json"), "utf8"));
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- captain
  log("Captain raises a wall");
  const alice = await actor(browser, 1);
  await alice.goto(`${SITE}/raise`);
  await connect(alice);
  await faucet(alice);
  await alice.getByLabel("Wall name").fill("E2E Wall");
  await alice.locator("label", { hasText: /^10m$/ }).click();
  await alice.locator("label", { hasText: /^15m$/ }).click();
  await alice.getByRole("radio", { name: /^15m$/ }).waitFor({ state: "attached" });
  await alice.locator("#min").fill("1");
  await alice.locator("#own").fill("10");
  await alice.getByRole("button", { name: "Raise wall" }).click();
  await alice.waitForURL(/\/wall\/1$/);
  await alice.getByRole("heading", { name: "Your shield is up" }).waitFor();
  if ((await alice.evaluate(() => window.__signed || 0)) < 1) fail("captain did not use a permit signature");
  console.log("  captain raised wall #1 with a permit signature");

  // ---------------------------------------------------------------- members
  const joinWall = async (index, amount) => {
    const p = await actor(browser, index);
    await p.goto(`${SITE}/wall/1`);
    await connect(p);
    await faucet(p);
    await p.getByLabel("Amount to lock").fill(amount);
    await p.getByRole("button", { name: "Join wall" }).click();
    await p.getByRole("heading", { name: "Your shield is up" }).waitFor();
    return p;
  };
  log("Two members join");
  const bob = await joinWall(2, "5");
  const carol = await joinWall(3, "5");

  log("Recruiting closes; Bob breaks ranks");
  await warp(11 * 60);
  await bob.reload();
  await bob.getByRole("button", { name: /review|break ranks/i }).first().click();
  await bob.getByRole("heading", { name: "Break ranks?" }).waitFor();
  await bob.getByRole("button", { name: "Break ranks", exact: true }).click();
  await bob.getByRole("heading", { name: "You broke ranks" }).waitFor();
  console.log("  bob broke ranks");

  log("Term ends; survivors withdraw");
  await warp(16 * 60);
  for (const p of [alice, carol]) {
    await p.reload();
    await p.getByRole("button", { name: "Withdraw" }).click();
    await p.getByRole("heading", { name: "You held to the end" }).waitFor();
  }

  log("Verifying balances and builder-code attribution on chain");
  const stock = cast("call", deployment.walls, "listedTokens()(address[])").replace(/[\[\]\s]/g, "").split(",")[0];
  const bal = (a) => BigInt(cast("call", stock, "balanceOf(address)(uint256)", a).split(" ")[0]);
  const accounts = await rpc("eth_accounts");
  const [a, b, c] = [bal(accounts[1]), bal(accounts[2]), bal(accounts[3])];
  console.log(`  balances after: alice=${a} bob=${b} carol=${c}`);
  if (!(a > b) && !(c > b)) fail("survivors did not out-earn the one who broke ranks");
  if (b >= 100n * 10n ** 8n) fail("bob should have lost value by breaking");
  if (a <= 100n * 10n ** 8n) fail("alice should have profited");

  const suffix = (await import("ox/erc8021")).Attribution.toDataSuffix({ codes: [CODE] }).slice(2);
  const txs = await alice.evaluate(() => window.__sent || []);
  if (!txs.length || !txs.every((d) => d.endsWith(suffix))) fail("transactions are missing the ERC-8021 builder-code suffix");
  console.log(`  all ${txs.length} of the captain's transactions carry the builder-code suffix`);

  log("Share cards render");
  const og = await fetch(`${SITE}/wall/1/opengraph-image`);
  if (!og.ok || !(og.headers.get("content-type") || "").includes("image/png")) fail("wall share card failed");
  await alice.screenshot({ path: join(web, "e2e", "wall-final.png"), fullPage: true });

  await browser.close();
  console.log("\n✔ end-to-end passed");
} catch (e) {
  console.error("\n✘ end-to-end failed:", e.message);
  process.exitCode = 1;
} finally {
  stopAll();
  await sleep(300);
}
