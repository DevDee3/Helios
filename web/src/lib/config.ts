import { type Address, type Chain, type Hex, defineChain, getAddress, isAddress } from "viem";
import { base, baseSepolia, foundry } from "viem/chains";
import { Attribution } from "ox/erc8021";

const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 84532);
const known = [base, baseSepolia, foundry].find((c) => c.id === chainId);
if (!known) throw new Error(`Unsupported NEXT_PUBLIC_CHAIN_ID: ${chainId}`);

export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || known.rpcUrls.default.http[0]!;

export const chain: Chain =
  known.id === foundry.id
    ? defineChain({ ...foundry, name: "Local Base", rpcUrls: { default: { http: [rpcUrl] } } })
    : known;

export const isLocal = chain.id === foundry.id;
export const isMainnet = chain.id === base.id;

function address(value: string | undefined): Address | undefined {
  return value && isAddress(value) ? getAddress(value) : undefined;
}

export const wallsAddress = address(process.env.NEXT_PUBLIC_WALLS_ADDRESS);
export const faucetAddress = isMainnet ? undefined : address(process.env.NEXT_PUBLIC_FAUCET_ADDRESS);

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const deployBlock = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK || 0);

const builderCode = process.env.NEXT_PUBLIC_BUILDER_CODE?.trim();
/** ERC-8021 attribution appended to calldata so Base can credit usage to this app. */
export const dataSuffix: Hex | undefined = builderCode
  ? Attribution.toDataSuffix({ codes: [builderCode] })
  : undefined;
