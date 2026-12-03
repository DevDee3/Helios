import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>Nothing stands here</h1>
      <p>That page does not exist.</p>
      <Link href="/" className="button">See all walls</Link>
    </div>
  );
}
