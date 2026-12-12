# Deploying Helios

## 0. Prerequisites

- Base's Foundry build (`base-anvil`, `base-forge`, `base-cast`) for live B20 precompiles
- Node 20+
- A funded deployer on Base Sepolia (use a Base Sepolia faucet)
- Optional: a Builder Code from [base.dev](https://base.dev)

```bash
cd contracts && ./setup.sh && forge build
```

## 1. Local rehearsal

```bash
./local-chain.sh      # anvil --base, deploy, writes web/.env.local
cd ../web && npm install && npm run dev
```

## 2. Base Sepolia

Create a keystore once: `cast wallet import deployer --interactive`.

```bash
export BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
cd contracts
FOUNDRY_PROFILE=live forge script script/DeployTestnet.s.sol --rpc-url base_sepolia \
  --account deployer --sender <deployer address> --broadcast --slow
```

This deploys `HeliosWalls`, `HeliosFaucet` and nine B20 test stocks (tNVDA, tTSLA, tAAPL, tGOOGL, tAMZN, tMETA, tMSFT, tNFLX, tANT), lists them, and writes `contracts/deployments/84532.json`.

## 3. Point the app at it

```bash
cd ..
node scripts/write-web-env.mjs contracts/deployments/84532.json https://sepolia.base.org
```

Then edit `web/.env.local`: set `NEXT_PUBLIC_BUILDER_CODE` and `NEXT_PUBLIC_SITE_URL`.

## 4a. Optional display-name storage

In the Vercel project, open **Storage → Marketplace**, add **Upstash Redis**, and connect it to the project. Vercel may expose the REST credentials as `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`; older KV integrations use `KV_REST_API_URL` and `KV_REST_API_TOKEN`. The app accepts either pair. Confirm the variables are available to the deployment before redeploying.

Names are optional. In development, or in production without the store, the UI uses deterministic fallback names; production hides the name editor until the store is configured. The rest of Helios continues to work without names.

## 4b. Host the app (Next.js)

Deploy `web/` to any Next.js host (for example Vercel). Set the `NEXT_PUBLIC_*` variables from `web/.env.example` in the host's settings. Run `npm run build` locally first.

## 5. Seed real usage

Judging weights real onchain usage most. After deploying:

1. Claim test stocks from the faucet and raise two or three walls with different terms.
2. Share the wall links and ask people to join with the faucet's free stocks.
3. Keep at least one wall short (10 to 30 minutes) so people see a full break and withdraw cycle.

## Mainnet (optional, later)

Read [SECURITY.md](SECURITY.md) first.

```bash
OWNER=0x<multisig> STOCKS=0x<b20>,0x<b20> FOUNDRY_PROFILE=live forge script \
  script/DeployMainnet.s.sol --rpc-url base --account deployer --sender <deployer> --broadcast
```
