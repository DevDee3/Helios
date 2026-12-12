"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";
import { wallsAddress } from "@/lib/config";
import { explain } from "@/lib/errors";
import { formatAmount, formatDuration, percent } from "@/lib/format";
import { useChainNow, useNames, useSnapshot } from "@/lib/hooks";
import { type Member, Standing, phaseLabel, phaseOf, stockWar, tally } from "@/lib/wall";
import { FaucetButton } from "./FaucetButton";
import { NotConfigured } from "./NotConfigured";
import { Phalanx } from "./Phalanx";

const example: Member[] = Array.from({ length: 22 }, (_, i) => ({
  member: `0x${(i + 1).toString(16).padStart(40, "0")}`,
  standing: i === 4 || i === 17 ? Standing.Broke : Standing.Holding,
  stake: 0n,
  spoils: 0n,
  payout: 0n,
}));

const filters = ["recruiting", "sealed", "matured"] as const;

export function HomeView() {
  const { data, error } = useSnapshot();
  const now = useChainNow();
  const [filter, setFilter] = useState<(typeof filters)[number] | "all">("all");
  const [stock, setStock] = useState<Address>();

  const walls = data?.walls ?? [];
  const namesQuery = useNames(walls.flatMap((wall) => wall.roster.map((member) => member.member)));
  const featured = [...walls]
    .filter((w) => now !== undefined && phaseOf(w, now) !== "matured")
    .sort((a, b) => b.roster.length - a.roster.length)[0];
  const war = data ? stockWar(walls, data.listed) : [];
  const most = Math.max(1, ...war.map((r) => r.standing + r.fallen));
  const totals = walls.reduce(
    (acc, w) => {
      const t = tally(w.roster);
      return { standing: acc.standing + t.holding + t.survived, fallen: acc.fallen + t.broke };
    },
    { standing: 0, fallen: 0 },
  );
  const visible = walls.filter(
    (w) => (!stock || w.token === stock) && (filter === "all" || (now !== undefined && phaseOf(w, now) === filter)),
  );

  return (
    <>
      <section className="hero">
        <div>
          <h1>Hold the line.</h1>
          <p>
            Lock a tokenized stock alongside other holders. Anyone who leaves early pays a fee, and it goes to everyone
            still standing.
          </p>
          <div className="row">
            <Link href="/raise" className="button">Raise a wall</Link>
            <a href="#walls" className="button button-quiet">Join one</a>
          </div>
          <FaucetButton />
          {data && walls.length > 0 && (
            <dl className="hero-stats">
              <div><dd>{walls.length}</dd><dt>{walls.length === 1 ? "wall raised" : "walls raised"}</dt></div>
              <div><dd>{totals.standing}</dd><dt>shields standing</dt></div>
              <div><dd className="loss">{totals.fallen}</dd><dt>shattered</dt></div>
            </dl>
          )}
        </div>
        <figure className="hero-figure">
          {featured ? (
            <Link href={`/wall/${featured.id}`} aria-label={`Open ${featured.name}`}>
              <Phalanx roster={featured.roster} emblem={featured.emblem} names={namesQuery.data?.names} label={`Formation of ${featured.name}`} />
            </Link>
          ) : (
            <Phalanx roster={example} emblem={0} label="Example formation with two broken shields" />
          )}
          <figcaption>
            {featured
              ? `${featured.name}: ${tally(featured.roster).holding} holding, ${tally(featured.roster).broke} broken`
              : "An example formation. Each shield is a member; shattered ones left early."}
          </figcaption>
        </figure>
      </section>

      {!wallsAddress && <NotConfigured />}
      {error && !data && <p role="alert" className="loss">Could not read the chain. {explain(error)}</p>}

      {war.length > 0 && data && (
        <section aria-labelledby="war">
          <h2 id="war">The ticker war</h2>
          <p>Shields still standing for each stock, across every wall. Choose one to see its walls.</p>
          <ol className="war">
            {war.map((r) => {
              const token = data.tokens[r.token]!;
              return (
                <li key={r.token}>
                  <button type="button" aria-pressed={stock === r.token} onClick={() => setStock(stock === r.token ? undefined : r.token)}>
                    <strong>{token.symbol}</strong>
                    <span className="war-bar" aria-hidden="true">
                      <span className="war-up" style={{ width: `${(r.standing / most) * 100}%` }} />
                      <span className="war-down" style={{ width: `${(r.fallen / most) * 100}%` }} />
                    </span>
                    <span>{r.standing} standing, {r.fallen} fallen</span>
                    <span>{formatAmount(r.locked, token.decimals, 2)} locked</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section id="walls" aria-labelledby="walls-title">
        <div className="section-head">
          <h2 id="walls-title">Walls</h2>
          <div className="filters" role="group" aria-label="Filter walls">
            {(["all", ...filters] as const).map((f) => (
              <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : phaseLabel[f]}
              </button>
            ))}
          </div>
        </div>
        {!data && !error && wallsAddress && (
          <ul className="walls" aria-busy="true" aria-label="Reading walls from chain">
            {[0, 1, 2].map((i) => <li key={i}><div className="skeleton skeleton-card" /></li>)}
          </ul>
        )}
        {data && visible.length === 0 && (
          <div className="empty">
            <p>{walls.length ? "No wall matches that filter." : "No walls yet. The first captain sets the tone."}</p>
            <Link href="/raise" className="button">Raise a wall</Link>
          </div>
        )}
        {data && now !== undefined && (
          <ul className="walls">
            {visible.map((w) => {
              const token = data.tokens[w.token]!;
              const phase = phaseOf(w, now);
              const t = tally(w.roster);
              return (
                <li key={w.id.toString()}>
                  <Link href={`/wall/${w.id}`} className="wall-card">
                    <span className={`phase phase-${phase}`}>
                      {phase === "recruiting"
                        ? `Open for ${formatDuration(w.sealsAt - now)}`
                        : phase === "sealed"
                          ? `${formatDuration(w.endsAt - now)} left`
                          : "Term complete"}
                    </span>
                    <Phalanx roster={w.roster} emblem={w.emblem} names={namesQuery.data?.names} label="" />
                    <span className="walls-name">
                      <strong>{w.name}</strong>
                      <span>{t.holding} holding, {t.broke} broken</span>
                    </span>
                    <span className="wall-meta">
                      <span>{formatAmount(w.totalStaked, token.decimals, 2)} {token.symbol}</span>
                      <span>{percent(w.breakFeeBps)} to break</span>
                    </span>
                    <span className="wall-cta">{phase === "recruiting" ? "View & join" : "View wall"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="how">
        <h2 id="how">How a wall works</h2>
        <ol className="steps">
          <li><h3>Recruit</h3><p>A captain picks a stock, a term and a break fee. Others join from a shared link while the wall is open.</p></li>
          <li><h3>Seal and hold</h3><p>The wall closes to newcomers. Anyone may still leave, paying the fee and giving up their spoils to those who remain.</p></li>
          <li><h3>Collect</h3><p>When the term ends, everyone still standing takes back their stock plus their share. The last holder standing may leave at any time with everything.</p></li>
        </ol>
      </section>
    </>
  );
}
