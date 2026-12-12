import { formatDuration } from "@/lib/format";
import { type Terms, phaseOf, phaseProgress } from "@/lib/wall";

/** The wall's term drawn as a day: the sun rises when the wall seals and sets when the term completes. */
export function SunArc({ terms, now, raisedAt }: { terms: Terms; now: number; raisedAt?: number }) {
  const phase = phaseOf(terms, now);
  const t = phaseProgress(terms, raisedAt, now);
  const angle = Math.PI * (1 - t);
  const x = 150 + 130 * Math.cos(angle);
  const y = 150 - 130 * Math.sin(angle);
  const headline =
    phase === "recruiting"
      ? `Seals in ${formatDuration(terms.sealsAt - now)}`
      : phase === "sealed"
        ? `${formatDuration(terms.endsAt - now)} of the term left`
        : "The term is complete";
  const detail =
    phase === "recruiting"
      ? `Then holds for ${formatDuration(terms.endsAt - terms.sealsAt)}.`
      : phase === "sealed"
        ? "Nobody new can join."
        : "Everyone still standing can withdraw.";

  return (
    <figure className="sunarc">
      <svg viewBox="0 0 300 164" aria-hidden="true">
        <path d="M20 150A130 130 0 01280 150" className="arc-track" />
        <path d={`M20 150A130 130 0 01${x} ${y}`} className={`arc-done arc-${phase}`} />
        <line x1="0" y1="150" x2="300" y2="150" className="arc-horizon" />
        <circle cx={x} cy={y} r="22" fill="url(#hel-halo)" className="arc-halo" />
        <circle cx={x} cy={y} r="9" className={`arc-sun arc-${phase}`} />
      </svg>
      <figcaption>
        <strong>{headline}</strong>
        <span>{detail}</span>
        <small className="arc-labels"><span>{phase === "recruiting" ? "Raised" : "Sealed"}</span><span>{phase === "recruiting" ? "Seals" : "Ends"}</span></small>
      </figcaption>
    </figure>
  );
}
