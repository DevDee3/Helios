import Link from "next/link";

export const metadata = {
  title: "Brand",
  description: "What Helios stands for and how the Helios wall works.",
};

export default function BrandPage() {
  return (
    <article className="content-page">
      <p className="eyebrow">The Helios idea</p>
      <h1>Hold the line together.</h1>
      <p className="lead">
        Helios turns holding a tokenized stock into a team commitment. A wall gives a group a shared name, a shared
        countdown and a visible roster of people choosing to stay.
      </p>

      <section>
        <h2>What Helios means</h2>
        <p>
          Helios is named for the sun: a steady point everyone can see, rising at the start of a wall and setting when
          its term is complete. The phalanx around it represents the people holding together. Each shield is a member;
          a broken shield shows that someone left early.
        </p>
      </section>

      <section>
        <h2>How a wall works</h2>
        <ol>
          <li>A captain raises a wall around a listed token, chooses its name, emblem and terms, and locks the first stake.</li>
          <li>Other holders join during the recruiting window.</li>
          <li>Anyone may leave early, paying the agreed break fee and giving up accrued spoils to those still holding.</li>
          <li>At maturity, holders withdraw their stake and their share of the spoils.</li>
        </ol>
      </section>

      <section>
        <h2>Our principles</h2>
        <ul>
          <li><strong>Visible commitment.</strong> Every wall has a public roster and a clear term.</li>
          <li><strong>Simple incentives.</strong> Early exits pay the people who continue holding.</li>
          <li><strong>Transparent mechanics.</strong> The wall rules and balances are enforced by on-chain contracts.</li>
          <li><strong>Honest limits.</strong> Helios is an unaudited project, not investment advice and not a promise of returns.</li>
        </ul>
      </section>

      <p className="content-actions">
        <Link href="/">See the walls</Link>
        <a href="https://github.com/devdee3/Helios" target="_blank" rel="noreferrer">View the source on GitHub</a>
      </p>
    </article>
  );
}
