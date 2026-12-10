"use client";

import { useConfig, useConnection } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";
import { faucetAbi } from "@/lib/abi";
import { faucetAddress, isLocal } from "@/lib/config";
import { useChainActions, useTx } from "@/lib/hooks";
import { TxNote } from "./TxNote";

export function FaucetButton() {
  const config = useConfig();
  const { address, isConnected } = useConnection();
  const { state, run, busy } = useTx();
  const { confirm } = useChainActions();
  if (!faucetAddress) return null;

  const claim = () =>
    run(async (step) => {
      const { request } = await simulateContract(config, {
        address: faucetAddress!,
        abi: faucetAbi,
        functionName: "claim",
        account: address,
      });
      // Keep the faucet claim as a plain wallet transaction. The optional
      // ERC-8021 builder suffix can cause relay-wallet simulations to reject
      // this simple testnet claim even though the contract call succeeds.
      const hash = await writeContract(config, request);
      step("Minting your test stocks");
      await confirm(hash);
      return "Test stocks are in your wallet.";
    });

  return (
    <div className="faucet">
      {isConnected ? (
        <button type="button" className="button button-quiet" onClick={claim} disabled={busy}>
          Get free test stocks
        </button>
      ) : (
        <p className="hint">Connect your wallet from the top right to claim test stocks.</p>
      )}
      {!isLocal && (
        <p className="hint">
          Gas is paid in Base Sepolia ETH.{" "}
          <a href="https://docs.base.org/base-chain/tools/network-faucets" target="_blank" rel="noreferrer">
            Where to get some
          </a>
        </p>
      )}
      <TxNote state={state} />
    </div>
  );
}
