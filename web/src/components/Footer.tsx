import { chain, isMainnet, wallsAddress } from "@/lib/config";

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
      <p>
        MIT licensed.{" "}
        {explorer && wallsAddress && (
          <a href={`${explorer}/address/${wallsAddress}`} target="_blank" rel="noreferrer">
            View the walls contract
          </a>
        )}
      </p>
    </footer>
  );
}
