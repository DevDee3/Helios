import Link from "next/link";
import { chain, isMainnet } from "@/lib/config";
import { ConnectButton } from "./ConnectButton";

export function Header() {
  return (
    <div className="site-header">
      <header className="header">
        <Link href="/" className="brand">
          <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
            <circle cx="16" cy="16" r="14.500" fill="url(#hel-rim)" />
            <circle cx="16" cy="16" r="11.500" fill="url(#hel-face)" />
            <circle cx="16" cy="16" r="6" fill="url(#hel-sun)" />
            <path d="M16 3.500v3M16 25.500v3M3.500 16h3M25.500 16h3" stroke="#7d4c1c" strokeWidth="1.600" strokeLinecap="round" />
          </svg>
          Helios
        </Link>
        <nav aria-label="Main">
          <Link href="/#walls">Walls</Link>
          <Link href="/raise">Raise a wall</Link>
        </nav>
        <span className={isMainnet ? "network network-live" : "network"}>{isMainnet ? "Real tokens" : chain.name}</span>
        <ConnectButton />
      </header>
    </div>
  );
}
