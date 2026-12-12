"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { type Address, type Hash, type PublicClient, parseSignature } from "viem";
import { useConfig, usePublicClient } from "wagmi";
import { getPublicClient, getWalletClient, signTypedData, switchChain, waitForTransactionReceipt, getConnection } from "wagmi/actions";
import { chain, deployBlock, wallsAddress } from "./config";
import { explain } from "./errors";
import { readRaisedAt, readSnapshot, readToken, readWall } from "./reads";
import { tokenAbi } from "./tokenAbi";

const POLL = 5_000;

export function useSnapshot() {
  const client = usePublicClient() as PublicClient;
  return useQuery({
    queryKey: ["helios", "snapshot", chain.id, wallsAddress],
    queryFn: () => readSnapshot(client, wallsAddress!),
    enabled: !!wallsAddress,
    refetchInterval: POLL,
  });
}

export function useWall(id: bigint) {
  const client = usePublicClient() as PublicClient;
  return useQuery({
    queryKey: ["helios", "wall", chain.id, wallsAddress, id.toString()],
    queryFn: async () => {
      const wall = await readWall(client, wallsAddress!, id);
      return { wall, token: await readToken(client, wall.token) };
    },
    enabled: !!wallsAddress,
    refetchInterval: POLL,
  });
}

export function useRaisedAt(wallId: bigint) {
  const client = usePublicClient() as PublicClient;
  return useQuery({
    queryKey: ["helios", "raisedAt", chain.id, wallsAddress, wallId.toString()],
    queryFn: () => readRaisedAt(client, wallsAddress!, wallId, deployBlock),
    enabled: !!wallsAddress,
    staleTime: Infinity,
  });
}

export function useNames(addresses: readonly string[]) {
  const sorted = [...new Set(addresses.map((address) => address.toLowerCase()))].sort();
  return useQuery({
    queryKey: ["helios", "names", sorted],
    queryFn: async () => {
      if (!sorted.length) return { names: {}, enabled: false };
      const response = await fetch(`/api/names?a=${sorted.join(",")}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Display names are temporarily unavailable.");
      return response.json() as Promise<{ names: Record<string, string>; enabled: boolean }>;
    },
    refetchInterval: 15_000,
  });
}


export function useBalance(token: Address | undefined, owner: Address | undefined) {
  const client = usePublicClient() as PublicClient;
  return useQuery({
    queryKey: ["helios", "balance", token, owner],
    queryFn: () => client.readContract({ address: token!, abi: tokenAbi, functionName: "balanceOf", args: [owner!] }),
    enabled: !!token && !!owner,
    refetchInterval: POLL,
  });
}

/** Seconds since the epoch according to the chain, ticking every second. */
export function useChainNow(): number | undefined {
  const client = usePublicClient() as PublicClient;
  const { data: offset } = useQuery({
    queryKey: ["helios", "clock"],
    queryFn: async () => {
      const block = await client.getBlock();
      return Number(block.timestamp) - Math.floor(Date.now() / 1000);
    },
    refetchInterval: POLL,
  });
  const [local, setLocal] = useState<number>();
  useEffect(() => {
    const tick = () => setLocal(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return offset === undefined || local === undefined ? undefined : local + offset;
}

export type TxState =
  | { status: "idle" }
  | { status: "busy"; step: string }
  | { status: "done"; message: string }
  | { status: "error"; message: string };

type Step = (label: string) => void;

/** Run a wallet flow with visible progress, then refresh everything read from chain. */
export function useTx() {
  const [state, setState] = useState<TxState>({ status: "idle" });
  const queryClient = useQueryClient();
  const config = useConfig();

  const run = useCallback(
    async (flow: (step: Step) => Promise<string>) => {
      const step: Step = (label) => setState({ status: "busy", step: label });
      try {
        step("Check your wallet");
        if (getConnection(config).chainId !== chain.id) await switchChain(config, { chainId: chain.id });
        const message = await flow(step);
        setState({ status: "done", message });
      } catch (error) {
        console.error(error);
        setState({ status: "error", message: explain(error) });
      } finally {
        await queryClient.invalidateQueries({ queryKey: ["helios"] });
      }
    },
    [config, queryClient],
  );

  return { state, run, busy: state.status === "busy" };
}

/** Shared wallet helpers used inside a `useTx` flow. */
export function useChainActions() {
  const config = useConfig();

  const confirm = useCallback(
    async (hash: Hash) => {
      const receipt = await waitForTransactionReceipt(config, { hash });
      if (receipt.status !== "success") throw new Error("The transaction failed onchain.");
      return receipt;
    },
    [config],
  );

  /**
   * Get the walls contract permission to pull `amount`. Plain wallets sign a permit (no extra
   * transaction); smart wallets cannot, so they send an approval first.
   * Returns the permit to pass along, or undefined if the allowance is already in place.
   */
  const authorize = useCallback(
    async (token: Address, owner: Address, amount: bigint, step: Step) => {
      const client = getPublicClient(config) as PublicClient;
      const base = { address: token, abi: tokenAbi } as const;
      const allowance = await client.readContract({ ...base, functionName: "allowance", args: [owner, wallsAddress!] });
      if (allowance >= amount) return undefined;

      const code = await client.getCode({ address: owner });
      // 0xef0100 marks an EIP-7702 delegated account, which still signs with its own key.
      const signsWithKey = !code || code === "0x" || code.startsWith("0xef0100");
      if (signsWithKey) {
        const [[, name, version, chainId, verifyingContract], nonce, block] = await Promise.all([
          client.readContract({ ...base, functionName: "eip712Domain" }),
          client.readContract({ ...base, functionName: "nonces", args: [owner] }),
          client.getBlock(),
        ]);
        const deadline = block.timestamp + 1200n;
        step("Sign the token permit in your wallet");
        const signature = await signTypedData(config, {
          domain: { name, version, chainId: Number(chainId), verifyingContract },
          types: {
            Permit: [
              { name: "owner", type: "address" },
              { name: "spender", type: "address" },
              { name: "value", type: "uint256" },
              { name: "nonce", type: "uint256" },
              { name: "deadline", type: "uint256" },
            ],
          },
          primaryType: "Permit",
          message: { owner, spender: wallsAddress!, value: amount, nonce, deadline },
        });
        const { r, s, v, yParity } = parseSignature(signature);
        return { deadline, v: Number(v ?? BigInt(yParity + 27)), r, s };
      }

      step("Approve the token in your wallet");
      const wallet = await getWalletClient(config);
      await confirm(await wallet.writeContract({ ...base, functionName: "approve", args: [wallsAddress!, amount], chain }));
      return undefined;
    },
    [config, confirm],
  );

  return { confirm, authorize };
}
