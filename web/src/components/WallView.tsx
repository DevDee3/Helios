"use client";

import Link from "next/link";
import { useConnection } from "wagmi";
import { wallsAddress } from "@/lib/config";
import { explain } from "@/lib/errors";
import { formatAmount, percent, shortAddress, toShares } from "@/lib/format";
import { useChainNow, useNames, useRaisedAt, useWall } from "@/lib/hooks";
import { displayName } from "@/lib/names";
import { Standing, phaseLabel, phaseOf, tally } from "@/lib/wall";
import { ActionPanel } from "./ActionPanel";
import { EmblemIcon } from "./Emblem";
import { NotConfigured } from "./NotConfigured";
import { Phalanx } from "./Phalanx";
import { ShareButton } from "./ShareButton";
import { SunArc } from "./SunArc";
import { SetName } from "./SetName";

const word = ["", "Holding", "Broke ranks", "Held to the end"];
const tone = ["", "", "loss", "gain"];

export function WallView({ id }: { id: string }) {
  const { data, error, isPending } = useWall(BigInt(id));
  const now = useChainNow();
  const { address } = useConnection();
  const raisedAtQuery = useRaisedAt(BigInt(id));
  const namesQuery = useNames(data?.wall.roster.map((member) => member.member) ?? []);

  if (!wallsAddress) return <NotConfigured />;
  if (error && !data) {
    return (
      <div className="empty">
        <h1>Could not load wall {id}</h1>
        <p>{explain(error)}</p>
        <Link href="/" className="button">See all walls</Link>
      </div>
    );
  }
  if (isPending || !data || now === undefined) return (
      <div aria-busy="true" aria-label="Reading the wall from chain">
        <div className="skeleton skeleton-title" />
        <div className="wall-grid">
          <div className="skeleton skeleton-stage" />
          <div className="wall-side"><div className="skeleton skeleton-card" /><div className="skeleton skeleton-card" /></div>
        </div>
      </div>
    );

  const { wall, token } = data;
  const counts = tally(wall.roster);
  const spoils = wall.balance - wall.totalStaked;
  const show = (v: bigint) => formatAmount(v, token.decimals);
  const phase = phaseOf(wall, now);

  return (
    <article className="wall">
      <header className="wall-head">
        <span className="wall-emblem"><EmblemIcon index={wall.emblem} size={38} /></span>
        <div>
          <h1>{wall.name}</h1>
          <p>
            <span className={`phase phase-${phase}`}>{phaseLabel[phase]}</span>
            A {token.symbol} wall raised by {displayName(namesQuery.data?.names, wall.captain)} ({shortAddress(wall.captain)}).
          </p>
        </div>
      </header>

      <div className="wall-grid">
        <div className="wall-field">
          <Phalanx
            roster={wall.roster}
            emblem={wall.emblem}
            wallId={wall.id}
            you={address}
            label={`${counts.holding} holding, ${counts.broke} broken`}
            centre={{ value: show(spoils), caption: "spoils" }}
            names={namesQuery.data?.names}
          />
          <p className="tally">
            <span>{counts.holding} holding</span>
            <span className="loss">{counts.broke} broke ranks</span>
            {counts.survived > 0 && <span className="gain">{counts.survived} withdrawn</span>}
          </p>
        </div>

        <div className="wall-side">
          <SunArc terms={wall} now={now} raisedAt={raisedAtQuery.data} />
          <ActionPanel key={address} wall={wall} token={token} now={now} />
          {address && wall.roster.some((member) => member.member.toLowerCase() === address.toLowerCase()) && <SetName address={address} wallId={wall.id} currentName={namesQuery.data?.names[address.toLowerCase()]} enabled={namesQuery.data?.enabled === true} prompt={!namesQuery.data?.names[address.toLowerCase()]} />}
          <dl className="facts">
            <div><dt>Locked</dt><dd>{show(wall.totalStaked)} {token.symbol}</dd></div>
            {token.multiplier !== 10n ** 18n && (
              <div><dt>Underlying shares</dt><dd>{show(toShares(wall.totalStaked, token.multiplier))}</dd></div>
            )}
            <div><dt>Break fee</dt><dd>{percent(wall.breakFeeBps)}</dd></div>
            <div><dt>Minimum stake</dt><dd>{show(wall.minStake)} {token.symbol}</dd></div>
          </dl>
          <ShareButton
            path={`/wall/${wall.id}`}
            label="Recruit on X"
            text={`Hold the line with me: "${wall.name}", a ${token.symbol} wall on Helios. Break early and you pay those who stay. @buildonbase`}
          />
        </div>
      </div>

      <section>
        <h2>Everyone who joined</h2>
        <div className="table-scroll panel-flat">
          <table>
            <thead>
              <tr><th scope="col">Member</th><th scope="col">Address</th><th scope="col">Role</th><th scope="col">Standing</th><th scope="col">Staked</th><th scope="col">Spoils or payout</th></tr>
            </thead>
            <tbody>
              {wall.roster.map((m) => (
                <tr key={m.member}>
                  <td>
                    <Link href={`/wall/${wall.id}/member/${m.member}`}>{displayName(namesQuery.data?.names, m.member)} {m.member.toLowerCase() === address?.toLowerCase() && <span className="you-tag">You</span>}</Link>
                  </td>
                  <td className="address-cell" title={m.member}>{shortAddress(m.member)}</td>
                  <td><span className="role-badge">{m.member.toLowerCase() === wall.captain.toLowerCase() ? "Captain" : "Member"}</span></td>
                  <td className={tone[m.standing]}>{word[m.standing]}</td>
                  <td>{show(m.stake)}</td>
                  <td>{m.standing === Standing.Holding ? `+${show(m.spoils)}` : `${show(m.payout)} paid out`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
