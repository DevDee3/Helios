"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type Address, parseEventLogs, stringToBytes } from "viem";
import { useConfig, useConnection } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";
import { wallsAbi } from "@/lib/abi";
import { wallsAddress } from "@/lib/config";
import { formatAmount, formatDuration, parseAmount, percent } from "@/lib/format";
import { useBalance, useChainActions, useSnapshot, useTx } from "@/lib/hooks";
import { EmblemIcon, emblems } from "./Emblem";
import { FaucetButton } from "./FaucetButton";
import { Phalanx } from "./Phalanx";
import { NotConfigured } from "./NotConfigured";
import { TxNote } from "./TxNote";

const MIN = 60;
const HOUR = 3600;
const DAY = 86400;
const recruitOptions = [10 * MIN, HOUR, DAY, 2 * DAY];
const holdOptions = [15 * MIN, DAY, 3 * DAY, 7 * DAY, 30 * DAY];
const feeOptions = [500, 1000, 2000, 3000];

const preview = Array.from({ length: 7 }, (_, i) => ({
  member: `0x${(i + 1).toString(16).padStart(40, "0")}` as `0x${string}`,
  standing: 1,
  stake: 0n,
  spoils: 0n,
  payout: 0n,
}));

const label = (s: number) => formatDuration(s).replace(/ 0[hms]$/, "");

function Choice<T extends number>({ legend, name, options, value, onChange, format }: {
  legend: string; name: string; options: readonly T[]; value: T; onChange: (v: T) => void; format: (v: T) => string;
}) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="choices">
        {options.map((option) => (
          <label key={option}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            <span>{format(option)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RaiseForm() {
  const config = useConfig();
  const router = useRouter();
  const { address, isConnected } = useConnection();
  const { data } = useSnapshot();
  const { state, run, busy } = useTx();
  const { confirm, authorize } = useChainActions();

  const [picked, setPicked] = useState<Address>();
  const [name, setName] = useState("");
  const [emblem, setEmblem] = useState(0);
  const [stakeInput, setStakeInput] = useState("");
  const [minInput, setMinInput] = useState("1");
  const [fee, setFee] = useState(1000);
  const [recruit, setRecruit] = useState(DAY);
  const [hold, setHold] = useState(7 * DAY);

  const stock = picked ?? data?.listed[0];
  const token = stock ? data?.tokens[stock] : undefined;
  const { data: balance } = useBalance(stock, address);

  if (!wallsAddress) return <NotConfigured />;

  const stake = token && parseAmount(stakeInput, token.decimals);
  const minStake = token && parseAmount(minInput, token.decimals);
  const nameBytes = stringToBytes(name.trim()).length;
  const problem = !token
    ? "Loading stocks."
    : nameBytes === 0
      ? "Name your wall."
      : nameBytes > 32
        ? "That name is too long."
        : !minStake
          ? "Enter a minimum stake."
          : !stake
            ? "Enter your own stake."
            : stake < minStake
              ? "Your stake is below the minimum you set."
              : balance !== undefined && stake > balance
                ? "Your stake is more than you hold."
                : undefined;

  const raise = () =>
    run(async (step) => {
      const params = {
        token: stock!,
        name: name.trim(),
        emblem,
        recruitDuration: recruit,
        holdDuration: hold,
        breakFeeBps: fee,
        minStake: minStake!,
        stake: stake!,
      };
      const permit = await authorize(stock!, address!, stake!, step);
      step("Confirm raising the wall");
      const contract = { address: wallsAddress!, abi: wallsAbi, account: address } as const;
      const { request } = permit
        ? await simulateContract(config, { ...contract, functionName: "raiseWallWithPermit", args: [params, permit] })
        : await simulateContract(config, { ...contract, functionName: "raiseWall", args: [params] });
      // Keep wall creation as a plain wallet transaction so relay wallets can
      // simulate and submit it without the optional ERC-8021 suffix.
      const hash = await writeContract(config, request as Parameters<typeof writeContract>[1]);
      step("Raising your wall");
      const receipt = await confirm(hash);
      const [event] = parseEventLogs({ abi: wallsAbi, eventName: "WallRaised", logs: receipt.logs });
      if (event) router.push(`/wall/${event.args.wallId}`);
      return "Wall raised.";
    });

  return (
    <div className="raise-layout">
    <form
      className="raise"
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem) raise();
      }}
    >
      <fieldset>
        <legend>Stock</legend>
        <div className="choices">
          {data?.listed.map((a) => (
            <label key={a}>
              <input type="radio" name="stock" checked={stock === a} onChange={() => setPicked(a)} />
              <span>{data.tokens[a]!.symbol}</span>
            </label>
          ))}
          {data && data.listed.length === 0 && <p>No stocks are listed yet.</p>}
        </div>
      </fieldset>

      <label htmlFor="name">Wall name</label>
      <input id="name" maxLength={32} autoComplete="off" placeholder="Dawn Guard" value={name} onChange={(e) => setName(e.target.value)} />

      <fieldset>
        <legend>Shield emblem</legend>
        <div className="choices emblem-choices">
          {emblems.map((e, i) => (
            <label key={e.name}>
              <input type="radio" name="emblem" aria-label={e.name} checked={emblem === i} onChange={() => setEmblem(i)} />
              <span><EmblemIcon index={i} size={26} /></span>
            </label>
          ))}
        </div>
      </fieldset>

      <Choice legend="Fee for breaking ranks" name="fee" options={feeOptions} value={fee} onChange={setFee} format={percent} />
      <Choice legend="Open to new members for" name="recruit" options={recruitOptions} value={recruit} onChange={setRecruit} format={label} />
      <Choice legend="Then held for" name="hold" options={holdOptions} value={hold} onChange={setHold} format={label} />

      <div className="pair">
        <div>
          <label htmlFor="min">Smallest stake allowed</label>
          <div className="amount">
            <input id="min" inputMode="decimal" value={minInput} onChange={(e) => setMinInput(e.target.value)} />
            <span>{token?.symbol}</span>
          </div>
        </div>
        <div>
          <label htmlFor="own">Your stake</label>
          <div className="amount">
            <input id="own" inputMode="decimal" placeholder="0.0" value={stakeInput} onChange={(e) => setStakeInput(e.target.value)} />
            <span>{token?.symbol}</span>
          </div>
          {token && balance !== undefined && <p className="hint">You have {formatAmount(balance, token.decimals)} {token.symbol}</p>}
        </div>
      </div>

      <p className="summary">
        Open for {label(recruit)}, then held for {label(hold)}. Anyone who leaves early, you included, pays {percent(fee)} of
        their stake to those still holding.
      </p>

      {isConnected ? (
        <>
          <button type="submit" className="button" disabled={busy || !!problem}>Raise wall</button>
          {problem && <p className="hint">{problem}</p>}
          {balance === 0n && <FaucetButton />}
        </>
      ) : (
        <p className="hint">Connect your wallet from the top right to raise a wall.</p>
      )}
      <TxNote state={state} />
    </form>
    <aside className="raise-preview" aria-label="Preview of your wall">
      <Phalanx roster={preview} emblem={emblem} label="Preview of your wall" centre={{ value: token?.symbol ?? "Stock", caption: "wall" }} />
      <p className="preview-name">{name.trim() || "Dawn Guard"}</p>
      <p className="hint">
        Open {label(recruit)}, held {label(hold)}, {percent(fee)} to break.
      </p>
    </aside>
    </div>
  );
}
