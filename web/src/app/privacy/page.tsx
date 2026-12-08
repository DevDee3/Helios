export const metadata = {
  title: "Privacy Policy",
  description: "Helios privacy policy.",
};

export default function PrivacyPage() {
  return (
    <article className="content-page legal-page">
      <p className="eyebrow">Helios</p>
      <h1>Privacy Policy</h1>
      <p className="lead">Effective date: December 8, 2026</p>

      <p>
        This Privacy Policy explains what information is handled when you use Helios, the Helios website and its smart
        contracts. Helios is an open-source hackathon project operated through its published code and deployment
        configuration.
      </p>

      <section>
        <h2>Information we handle</h2>
        <p>
          When you connect a wallet or use a wall, your public wallet address, transaction hashes and other blockchain
          data may be visible through the Base network and public block explorers. This information is public by design
          and is not treated as confidential account information.
        </p>
        <p>
          The site may also receive technical information needed to deliver pages and wallet connections, such as your
          IP address, browser type, device information and request timestamps, through hosting, RPC and wallet-connection
          providers.
        </p>
      </section>

      <section>
        <h2>How information is used</h2>
        <ul>
          <li>To display walls, rosters, balances and transaction status.</li>
          <li>To connect the site to a wallet when you request a connection.</li>
          <li>To operate, secure and troubleshoot the site.</li>
          <li>To comply with applicable law and respond to legitimate requests.</li>
        </ul>
      </section>

      <section>
        <h2>Wallets and service providers</h2>
        <p>
          Helios does not receive or store private keys, seed phrases or wallet passwords. Wallet approvals and
          transactions are handled by your wallet. WalletConnect/Reown, Base RPC infrastructure, hosting providers and
          block explorers may process information according to their own policies when you use their services.
        </p>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <p>
          The site may use browser storage required for wallet connection state, preferences or basic application
          operation. You can clear this storage through your browser settings. Helios does not use it to store private
          wallet credentials.
        </p>
      </section>

      <section>
        <h2>Sharing and retention</h2>
        <p>
          Helios does not sell personal information. Public blockchain records remain on the network and cannot be
          deleted by Helios. Technical data may be retained by hosting, RPC and wallet-connection providers according to
          their policies and operational requirements.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <p>
          You can stop using the site, disconnect your wallet and clear local browser storage. You may also use a
          different wallet or RPC provider where the application supports it. Because blockchain records are public and
          immutable, disconnecting does not erase past transactions.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          This policy may be updated as Helios changes. The effective date above will be updated when a new version is
          published.
        </p>
      </section>

      <p className="legal-note">
        This is a project privacy notice, not legal advice. Review it with qualified counsel before using Helios as a
        production service.
      </p>
    </article>
  );
}
