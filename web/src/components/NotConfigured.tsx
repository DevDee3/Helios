export function NotConfigured() {
  return (
    <div className="empty">
      <h2>No contract configured</h2>
      <p>
        Set <code>NEXT_PUBLIC_WALLS_ADDRESS</code> in <code>web/.env.local</code>, then restart the app. The README
        explains how to deploy.
      </p>
    </div>
  );
}
