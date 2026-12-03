"use client";

import { useConfig, useConnection } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";
import { faucetAbi } from "@/lib/abi";
import { dataSuffix, faucetAddress, isLocal } from "@/lib/config";
import { useChainActions, useTx } from "@/lib/hooks";
import { ConnectButton } from "./ConnectButton";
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
      const hash = await writeContract(config, { ...request, dataSuffix });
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
        <ConnectButton className="button button-quiet" />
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
