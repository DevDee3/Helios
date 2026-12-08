import { chain, isMainnet, wallsAddress } from "@/lib/config";
import Link from "next/link";

export function Footer() {
  const explorer = chain.blockExplorers?.default.url;
  return (
    <footer className="footer">
      <p>
        {isMainnet
          ? "These contracts are unaudited. Only lock what you can afford to lose."
          : "Testnet only. Helios test stocks have no value and are not shares in any company."}
      </p>
      <p>
        Not investment advice. Not affiliated with Base, Coinbase or any company whose ticker appears here. Tokenized
        stocks are not available to everyone; check the rules where you live.
      </p>
      <p className="footer-links">
        <Link href="/brand">Brand</Link>
        <Link href="/privacy">Privacy</Link>
        <a href="https://github.com/devdee3/Helios" target="_blank" rel="noreferrer">GitHub</a>
        <span>MIT licensed.</span>
        {explorer && wallsAddress && (
          <a href={`${explorer}/address/${wallsAddress}`} target="_blank" rel="noreferrer">
            View the walls contract
          </a>
        )}
      </p>
    </footer>
  );
}
