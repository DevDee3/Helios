"use client";

import Link from "next/link";
import { useState } from "react";
import { useConfig, useConnection } from "wagmi";
import { readContract, simulateContract, writeContract } from "wagmi/actions";
import { wallsAbi } from "@/lib/abi";
import { dataSuffix, wallsAddress } from "@/lib/config";
import { formatAmount, parseAmount, percent } from "@/lib/format";
import { useBalance, useChainActions, useTx } from "@/lib/hooks";
import type { TokenMeta, WallData } from "@/lib/reads";
import { Standing, phaseOf, tally } from "@/lib/wall";
import { ConnectButton } from "./ConnectButton";
import { FaucetButton } from "./FaucetButton";
import { ShareButton } from "./ShareButton";
import { TxNote } from "./TxNote";

interface Quote {
  payout: bigint;
  fee: bigint;
  spoilsLost: bigint;
}

export function ActionPanel({ wall, token, now }: { wall: WallData; token: TokenMeta; now: number }) {
  const config = useConfig();
  const { address, isConnected } = useConnection();
  const { data: balance } = useBalance(wall.token, address);
  const { state, run, busy } = useTx();
  const { confirm, authorize } = useChainActions();
  const [input, setInput] = useState("");
  const [quote, setQuote] = useState<Quote>();

  const phase = phaseOf(wall, now);
  const me = wall.roster.find((m) => m.member.toLowerCase() === address?.toLowerCase());
  const standing = me?.standing ?? Standing.None;
  const amount = parseAmount(input, token.decimals);
  const show = (v: bigint) => `${formatAmount(v, token.decimals)} ${token.symbol}`;
  const contract = { address: wallsAddress!, abi: wallsAbi } as const;
  const path = `/wall/${wall.id}`;
  const mine = `${path}/member/${address}`;

  const join = () =>
    run(async (step) => {
      const permit = await authorize(wall.token, address!, amount!, step);
      step("Confirm joining the wall");
      const { request } = permit
        ? await simulateContract(config, { ...contract, functionName: "joinWallWithPermit", args: [wall.id, amount!, permit], account: address })
        : await simulateContract(config, { ...contract, functionName: "joinWall", args: [wall.id, amount!], account: address });
      const hash = await writeContract(config, { ...(request as Parameters<typeof writeContract>[1]), dataSuffix });
      step("Raising your shield");
      await confirm(hash);
      setInput("");
      return "You are in the wall.";
    });

  const review = () =>
    run(async () => {
      const [payout, fee, spoilsLost] = await readContract(config, { ...contract, functionName: "previewBreak", args: [wall.id, address!] });
      setQuote({ payout, fee, spoilsLost });
      return "";
    });

  const breakRanks = (q: Quote) =>
    run(async (step) => {
      const { request } = await simulateContract(config, { ...contract, functionName: "breakRanks", args: [wall.id, q.payout], account: address });
      const hash = await writeContract(config, { ...request, dataSuffix });
      step("Breaking ranks");
      await confirm(hash);
      setQuote(undefined);
      return "You broke ranks.";
    });

  const withdraw = () =>
    run(async (step) => {
      const { request } = await simulateContract(config, { ...contract, functionName: "withdraw", args: [wall.id], account: address });
      const hash = await writeContract(config, { ...request, dataSuffix });
      step("Withdrawing");
      await confirm(hash);
      return "Withdrawn. You held the line.";
    });

  let body: React.ReactNode;

  if (!isConnected) {
    body = (
      <>
        <h2>{phase === "recruiting" ? "Take your place" : "Are you in this wall?"}</h2>
        <p>Connect a wallet to {phase === "recruiting" ? "join" : "see your position"}.</p>
        <ConnectButton />
      </>
    );
  } else if (standing === Standing.Holding && phase === "matured") {
    const total = tally(wall.roster).holding === 1 ? wall.balance : me!.stake + me!.spoils;
    body = (
      <>
        <h2>You held the line</h2>
        <p>Your stake and your share of the spoils are ready.</p>
        <p className="figure">{show(total)}</p>
        <button type="button" className="button" onClick={withdraw} disabled={busy}>
          Withdraw
        </button>
      </>
    );
  } else if (standing === Standing.Holding) {
    const alone = tally(wall.roster).holding === 1;
    body = (
      <>
        <h2>Your shield is up</h2>
        <dl className="facts">
          <div><dt>Your stake</dt><dd>{show(me!.stake)}</dd></div>
          <div><dt>Spoils so far</dt><dd className="gain">{show(me!.spoils)}</dd></div>
        </dl>
        {quote ? (
          <div className="confirm">
            <h3>Break ranks?</h3>
            <dl className="facts">
              <div><dt>You get back</dt><dd>{show(quote.payout)}</dd></div>
              <div><dt>Break fee you pay</dt><dd className="loss">{show(quote.fee)}</dd></div>
              <div><dt>Spoils you give up</dt><dd className="loss">{show(quote.spoilsLost)}</dd></div>
            </dl>
            <p>This is final. You cannot rejoin this wall.</p>
            <div className="row">
              <button type="button" className="button button-danger" onClick={() => breakRanks(quote)} disabled={busy}>
                Break ranks
              </button>
              <button type="button" className="button button-quiet" onClick={() => setQuote(undefined)} disabled={busy}>
                Keep holding
              </button>
            </div>
          </div>
        ) : (
          <>
            <p>
              {alone
                ? "You are the only one holding. Leaving now returns everything in the wall with no fee."
                : `Leaving early costs ${percent(wall.breakFeeBps)} of your stake and all your spoils.`}
            </p>
            <button type="button" className="button button-quiet" onClick={review} disabled={busy}>
              Review breaking ranks
            </button>
          </>
        )}
        <ShareButton path={mine} label="Post my shield" text={`I'm holding the line in "${wall.name}" on Helios. Break early and you pay the rest of us. @buildonbase`} />
      </>
    );
  } else if (standing === Standing.Broke) {
    body = (
      <>
        <h2>You broke ranks</h2>
        <p>You left with {show(me!.payout)}.</p>
        <ShareButton path={mine} label="Own up on X" text={`I broke ranks in "${wall.name}" on Helios and paid the ones who stayed. @buildonbase`} />
      </>
    );
  } else if (standing === Standing.Survived) {
    body = (
      <>
        <h2>You held to the end</h2>
        <p>You withdrew {show(me!.payout)}.</p>
        <ShareButton path={mine} label="Post the win" text={`I held the line in "${wall.name}" on Helios to the very end. @buildonbase`} />
      </>
    );
  } else if (phase === "recruiting") {
    const tooSmall = amount !== undefined && amount < wall.minStake;
    const tooBig = amount !== undefined && balance !== undefined && amount > balance;
    body = (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          join();
        }}
      >
        <h2>Take your place</h2>
        <label htmlFor="stake">Amount to lock</label>
        <div className="amount">
          <input id="stake" inputMode="decimal" autoComplete="off" placeholder="0.0" value={input} onChange={(e) => setInput(e.target.value)} />
          <span>{token.symbol}</span>
        </div>
        <p className="hint">
          Minimum {show(wall.minStake)}. You have{" "}
          {balance === undefined ? "…" : (
            <button type="button" className="linklike" onClick={() => setInput(formatExact(balance, token.decimals))}>
              {show(balance)}
            </button>
          )}
        </p>
        {tooSmall && <p className="loss">That is below the minimum.</p>}
        {tooBig && <p className="loss">That is more than you hold.</p>}
        <p>
          Once you join, leaving before the term ends costs {percent(wall.breakFeeBps)} of your stake, paid to those who
          stay.
        </p>
        <button type="submit" className="button" disabled={busy || !amount || tooSmall || tooBig}>
          Join wall
        </button>
        {balance === 0n && <FaucetButton />}
      </form>
    );
  } else {
    body = (
      <>
        <h2>{phase === "sealed" ? "This wall is sealed" : "This wall has finished"}</h2>
        <p>Nobody new can join. Start one with your own terms.</p>
        <Link href="/raise" className="button">Raise a wall</Link>
      </>
    );
  }

  return (
    <section className="panel" aria-label="Your position">
      {body}
      <TxNote state={state.status === "done" && !state.message ? { status: "idle" } : state} />
    </section>
  );
}

function formatExact(value: bigint, decimals: number) {
  const text = value.toString().padStart(decimals + 1, "0");
  const whole = text.slice(0, text.length - decimals);
  const fraction = text.slice(text.length - decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}
