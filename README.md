# Helios

**Hold the line together. Break ranks and pay for it.**

Helios turns holding a tokenized stock into a team sport. People lock the same stock into a shared **wall** for a fixed term. If you leave before the term ends, you pay a **break fee** and forfeit the **spoils** you had accrued. Those go to everyone who stays, pro rata. Hold to the end and you leave with your stake plus your share of the spoils of everyone who flinched.

Built on [Base](https://base.org) for the **Stocks Maxxing** hackathon, in the *Meme and Community Economies* track. It works with Base's native **B20** tokens, the standard that tokenized stocks use.

> **Status:** hackathon build. The contracts are unaudited. See [docs/SECURITY.md](docs/SECURITY.md) before putting real money in.

---

## Why this exists

Tokenized stocks put equities on a chain, but nothing makes holding them social. Everyone is a lone trader staring at a chart. Meanwhile, the strongest communities in crypto form around a shared commitment: *we are not selling*.

Helios makes that commitment real instead of a tweet:

- **Conviction has a price.** Saying "diamond hands" costs nothing. Locking into a wall and paying a fee to leave costs something.
- **Weak hands fund strong hands.** The fee and forfeited spoils flow to the holders who stayed. Nobody needs a treasury or a token emission.
- **Communities get a rallying object.** A wall has a name, a captain, a roster, an emblem and a countdown. Every shield on the roster is visible, and every broken one is too.
- **Members can be known.** A wallet can sign an optional display name once and reuse it across walls; the wallet address remains visible beside it.

## How a wall works

```
 Recruiting ──────────► Sealed ──────────────► Matured
 (join freely)        (no joins; leaving      (everyone left
                       costs a fee)            withdraws free)
 raised ─────────── sealsAt ─────────────── endsAt
```

1. **Raise.** A captain picks a listed stock, a name, a recruiting window (5 minutes to 3 days), a hold term (10 minutes to 90 days), a break fee (1% to 50%), a minimum stake and an emblem. The captain locks the first stake.
2. **Recruit.** Until the wall seals, anyone can join with at least the minimum stake. Joining and raising can be done in one transaction with an ERC-2612 permit, so there is no separate approval step.
3. **Seal.** Once recruiting ends the roster is fixed. Nobody joins, and nobody gets in late.
4. **Hold.** Anyone may **break ranks** at any time before the term ends.
   - They pay the break fee, taken from their stake.
   - They forfeit all spoils accrued to them so far.
   - The fee and the forfeited spoils are shared among the holders who remain, in proportion to their stake.
   - They cannot rejoin.
5. **Mature.** When the term ends, every remaining holder withdraws their stake plus their share of the spoils, with no fee.

If everyone else has broken, the last holder walks out with the wall's entire balance and pays no fee.

### A worked example

Alice, Bob and Carol each lock 100 shares in a wall with a 10% fee.

- Bob breaks ranks early. He pays 10 shares and gets back 90 of his 100.
- The 10 shares go to Alice and Carol, 5 each.
- At maturity, Alice and Carol each withdraw 105.

Bob lost 10. Alice and Carol earned 5 each by doing nothing but holding.

## Why it works with real stocks

Helios holds **B20** tokens, Base's native token standard. Tokenized stocks on Base can carry a **multiplier** that scales a holder's balance when the company pays a dividend or splits its stock.

Helios never reads a price or an oracle. It accounts in **raw token units**, so the multiplier stays with whoever holds the token. The wall never needs to know what the stock is worth, which removes the main attack surface of most DeFi protocols. B20 features such as pause and blocklist are respected too: a paused or blocked token reverts a transfer, and the wall's accounting stays solvent.

Fee-on-transfer and other non-standard tokens are rejected on entry with a balance-delta check (`UnsupportedToken`).

## Architecture

```
helios/
├── contracts/                 Foundry project (Solidity 0.8.30)
│   ├── src/HeliosWalls.sol           the core: walls, positions, spoils accounting
│   ├── src/interfaces/IHeliosWalls.sol
│   ├── src/testnet/HeliosFaucet.sol  test-stock faucet (testnet only)
│   ├── script/DeployTestnet.s.sol    walls + faucet + 9 B20 test stocks
│   ├── script/DeployMainnet.s.sol    walls only, two-step ownership
│   ├── test/                         unit, fuzz, invariant and B20 integration tests
│   ├── local-chain.sh                anvil --base + deploy + web env
│   └── setup.sh                      fetches pinned dependencies
├── web/                       Next.js 16 app (wagmi 3, viem 2, Base Account)
├── scripts/                   ABI export and web env writer
└── docs/                      deploy guide, security notes, demo script, X posts
```

### The accounting, in brief

`HeliosWalls` uses the same accumulator pattern as staking pools:

- `accSpoilsPerShare` grows whenever a fee or forfeited spoils are distributed, scaled by `1e27`.
- Each position stores `spoilsDebt`, rounded **up**. Pending spoils are rounded **down**. The contract can therefore never owe more than it holds.
- The break fee is rounded **up**, so the protocol never undercharges.
- `breakRanks` takes a `minPayout` argument, a slippage guard so a stake can't be hit by a surprise fee change.
- All state-changing paths use `ReentrancyGuardTransient`. Permit calls are wrapped in `try/catch`, so a front-run permit cannot grief a join.
- The owner can only list stock tokens for **new** walls (`Ownable2Step`). The owner cannot touch funds in any existing wall, change fees, pause or upgrade anything. There is no proxy.

### Builder Codes

When `NEXT_PUBLIC_BUILDER_CODE` is set, the app appends an ERC-8021 attribution suffix to every transaction so Base can credit onchain usage to Helios.

## Quick start

You need Node 20+, Git and Foundry (Base's build, [`base/base-anvil`](https://github.com/base/base-anvil), is needed for the live B20 precompiles).

```bash
git clone <this repo> && cd helios

# 1. Contracts
cd contracts
./setup.sh                      # pinned forge-std, OpenZeppelin, base-std
forge build
forge test                      # 60 tests against mock B20s
FOUNDRY_PROFILE=live forge test # the same tests against the real precompiles

# 2. Local chain with the real B20 precompiles, deployed and ready
./local-chain.sh                # leaves anvil running and writes web/.env.local

# 3. App
cd ../web
npm install
npm run dev                     # http://localhost:3000
```

Import one of anvil's test accounts into a wallet pointed at `http://127.0.0.1:8545` (chain 31337), tap **Get free test stocks**, and raise a wall.

## Quality checks

```bash
# contracts/
forge test                       # unit, fuzz and invariant tests
forge coverage --report summary  # HeliosWalls.sol is fully covered
npx solhint 'src/**/*.sol'       # lint
slither .                        # static analysis

# web/
npm run typecheck && npm run lint && npm test && npm run build
npm run e2e                      # Playwright against a local Base chain
```

- **60 tests**, including fuzz tests and a handler-based invariant suite that checks solvency: the wall's balance always covers every holder's stake plus pending spoils.
- Tests run on both mock tokens and the **live B20 precompiles**, covering multipliers, pause, blocklist, permit and hostile tokens.
- The end-to-end test drives a real browser through raise, join, break and withdraw, checks that the permit signature path was used, and checks the builder-code suffix on every transaction.

## Deploying

The full guide is in [docs/DEPLOY.md](docs/DEPLOY.md). In short:

```bash
# Base Sepolia (export BASE_SEPOLIA_RPC_URL first): walls, faucet and nine test stocks (tNVDA, tTSLA, tAAPL, tGOOGL, tAMZN, tMETA, tMSFT, tNFLX, tANT)
cd contracts
FOUNDRY_PROFILE=live forge script script/DeployTestnet.s.sol --rpc-url base_sepolia \
  --account deployer --sender <deployer address> --broadcast --slow

# Point the app at it
cd .. && node scripts/write-web-env.mjs contracts/deployments/84532.json https://sepolia.base.org
```

## The app

The interface is built around the Greek phalanx. Each holder is a bronze shield in concentric rings around a sun. The term is shown as the sun's arc: dawn is the seal, dusk is maturity. When someone breaks ranks, their shield shatters. Every wall and every member has a shareable card (`next/og`) so a wall can rally its people on X.

- **/** shows live walls and the faucet.
- **/raise** is the form to raise a wall.
- **/wall/[id]** is the roster, a preview of what breaking costs you, and join, break and withdraw.
- **/wall/[id]/member/[address]** is a shareable card for one holder.

Display names are optional and signed by the wallet. In production they use the Upstash Redis REST variables described in [docs/DEPLOY.md](docs/DEPLOY.md); without a configured store the app continues to work with deterministic fallback names.

Smart accounts and key-signing wallets both work. Key-signing wallets authorize the token with a single permit signature; smart wallets fall back to approve.

## Limits and honesty

- **Unaudited.** Do not use with funds you cannot lose.
- **No price oracle, by design.** Helios cannot tell you a wall is "in profit". It tracks tokens, not dollars.
- **Break fees are social, not magical.** If nobody joins a wall, there is nothing to share. If everyone breaks, the last holder keeps everything.
- **Testnet stocks are fake.** The faucet's `tNVDA` and friends are B20 tokens made for the demo and have no connection to any real security.

## License

[MIT](LICENSE) © 2026 Dev Dee
