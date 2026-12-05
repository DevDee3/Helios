import Link from "next/link";
import { useEffect, useState } from "react";
import { shortAddress } from "@/lib/format";
import { type Member, Standing, formation } from "@/lib/wall";
import { emblemAt, emblems } from "./Emblem";

interface Props {
  roster: readonly Member[];
  emblem: number;
  label: string;
  you?: string;
  /** Text shown inside the sun. */
  centre?: { value: string; caption: string };
  /** When set, each shield links to that member's card. */
  wallId?: bigint;
}

const TAU = Math.PI * 2;
/** Five jagged fragments of a shield, each with the direction it flies. */
const shards = Array.from({ length: 5 }, (_, i) => {
  const a0 = (i / 5) * TAU - Math.PI / 2 + (i % 2 ? 0.1 : -0.06);
  const a1 = ((i + 1) / 5) * TAU - Math.PI / 2 + ((i + 1) % 2 ? 0.1 : -0.06);
  const mid = (a0 + a1) / 2;
  const pt = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  const d = `M${pt(mid, 1.6)}L${pt(a0, 10.2)}L${pt(a0 + (a1 - a0) * 0.45, 8.1)}L${pt(a0 + (a1 - a0) * 0.7, 10.4)}L${pt(a1, 10.2)}Z`;
  return { d, dx: Math.cos(mid) * 2.6, dy: Math.sin(mid) * 2.6, turn: (i % 2 ? 1 : -1) * (10 + i * 4) };
});

const rays = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * TAU;
  const long = i % 2 === 0;
  const r0 = 16.5;
  const r1 = long ? 25 : 21;
  const w = 0.075;
  const p = (r: number, da: number) => `${(50 + Math.cos(a + da) * r).toFixed(2)} ${(50 + Math.sin(a + da) * r).toFixed(2)}`;
  return `M${p(r0, -w)}L${p(r1, 0)}L${p(r0, w)}Z`;
}).join("");

function Shield({ standing, emblem, index }: { standing: number; emblem: number; index: number }) {
  if (standing === Standing.Broke) {
    return (
      <g className="shield-broken">
        {shards.map((sh, i) => (
          <path
            key={i}
            d={sh.d}
            className="shard"
            style={{ "--dx": `${sh.dx}px`, "--dy": `${sh.dy}px`, "--turn": `${sh.turn}deg` } as React.CSSProperties}
          />
        ))}
      </g>
    );
  }
  const won = standing === Standing.Survived;
  const k = won ? "hel-pat-" : "hel-";
  return (
    <g className={won ? "shield shield-survived" : "shield shield-holding"} style={{ animationDelay: `${120 + index * 70}ms` }}>
      <circle r="10.400" fill={`url(#${k}rim)`} />
      <circle r="9.100" fill={`url(#${k}${won ? "face" : "face"})`} />
      <circle r="7.400" className="shield-groove" />
      <circle r="5.700" fill={`url(#${k}boss)`} />
      <circle r="5.700" className="shield-groove" />
      <path d={emblemAt(emblem).path} transform="scale(0.5)" className="shield-device" fillRule="evenodd" />
      <path d="M-7.600-3.200A8.200 8.200 0 01-2.400-7.800" className="shield-shine" />
    </g>
  );
}

const RAYS = rays;

const standingWord = ["", "holding", "broke ranks", "held to the end"];

export function Phalanx({ roster, emblem, label, you, centre, wallId }: Props) {
  const [hydrated, setHydrated] = useState(false);
  const [displayEmblem, setDisplayEmblem] = useState(emblem);
  useEffect(() => setHydrated(true), []);
  useEffect(() => {
    if (wallId === undefined) {
      setDisplayEmblem(emblem);
      return;
    }
    const key = `helios:wall-emblem:${wallId?.toString() ?? "formation"}`;
    const previous = Number(sessionStorage.getItem(key));
    const choices = emblems.map((_, index) => index).filter((index) => index !== previous);
    const next = choices[Math.floor(Math.random() * choices.length)] ?? emblem;
    sessionStorage.setItem(key, String(next));
    setDisplayEmblem(next);
  }, [emblem, wallId]);

  // Live query data and a reconnecting wallet can differ between SSR and the
  // browser's first render. Keep that first SVG deterministic, then reveal the
  // roster once hydration has completed.
  const liveRoster = hydrated ? roster : [];
  const liveWallId = hydrated ? wallId : undefined;
  const liveCentre = hydrated ? centre : undefined;
  const seats = formation(liveRoster.length);
  return (
    <svg className="phalanx" viewBox="0 0 100 100" role={liveWallId ? "group" : "img"} aria-label={hydrated ? label : "Formation"}>
      <circle cx="50" cy="50" r="30" fill="url(#hel-halo)" />
      <path d={RAYS} className="sun-rays" />
      <circle cx="50" cy="50" r="16.500" className="sun-ring" />
      <circle cx="50" cy="50" r="15.500" fill="url(#hel-sun)" />
      {liveCentre && (
        <g className="sun-text" textAnchor="middle">
          <text x="50" y="51" className="sun-value" textLength={liveCentre.value.length > 8 ? 25 : undefined} lengthAdjust="spacingAndGlyphs">
            {liveCentre.value}
          </text>
          <text x="50" y="56.500" className="sun-caption">
            {liveCentre.caption}
          </text>
        </g>
      )}
      {liveRoster.map((m, i) => {
        const seat = seats[i]!;
        const mine = hydrated && you?.toLowerCase() === m.member.toLowerCase();
        const description = `${mine ? "You" : shortAddress(m.member)}, ${standingWord[m.standing]}`;
        const body = (
          <g transform={`translate(${seat.x} ${seat.y}) scale(${seat.r / 10.6})`}>
            <title>{description}</title>
            {mine && <circle r="12.200" className="shield-you" />}
            <Shield standing={m.standing} emblem={wallId === undefined ? emblem : displayEmblem} index={i} />
          </g>
        );
        return liveWallId ? (
          <Link key={m.member} href={`/wall/${liveWallId}/member/${m.member}`} aria-label={description}>
            {body}
          </Link>
        ) : (
          <g key={m.member}>{body}</g>
        );
      })}
    </svg>
  );
}
