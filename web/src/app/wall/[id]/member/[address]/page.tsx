import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatAmount, shortAddress } from "@/lib/format";
import { parseMember, parseWallId } from "@/lib/params";
import { loadWall } from "@/lib/server";
import { getNames } from "@/lib/nameStore";
import { displayName } from "@/lib/names";
import { describeMember } from "@/lib/story";

type Props = { params: Promise<{ id: string; address: string }> };

export const dynamic = "force-dynamic";

async function load({ params }: Props) {
  const raw = await params;
  const id = parseWallId(raw.id);
  const address = parseMember(raw.address);
  if (!id || !address) notFound();
  const data = await loadWall(id);
  const member = data?.wall.roster.find((m) => m.member === address);
  const names = data ? await getNames(data.wall.roster.map((entry) => entry.member)) : {};
  return { id, address, data, member, names };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { data, member, address } = await load(props);
  if (!data || !member) return { title: "Shield" };
  const title = `${shortAddress(address)} ${describeMember(member.standing).verb}`;
  const description = `In "${data.wall.name}", a ${data.token.symbol} wall on Helios.`;
  return { title, description, openGraph: { title, description } };
}

export default async function MemberPage(props: Props) {
  const { id, address, data, member, names } = await load(props);
  if (!data || !member) {
    return (
      <div className="empty">
        <h1>No shield found</h1>
        <p>That address is not in wall {id.toString()}, or the chain could not be read.</p>
        <Link href={`/wall/${id}`} className="button">Open the wall</Link>
      </div>
    );
  }
  const story = describeMember(member.standing);
  const show = (v: bigint) => `${formatAmount(v, data.token.decimals)} ${data.token.symbol}`;
  return (
    <div className="narrow shield-page">
      <h1 className={story.tone}>{displayName(names, address)} <span className="member-address">({shortAddress(address)})</span></h1>
      <p>
        {shortAddress(address)} {story.verb} in <Link href={`/wall/${id}`}>{data.wall.name}</Link>.
      </p>
      <dl className="facts">
        <div><dt>Staked</dt><dd>{show(member.stake)}</dd></div>
        <div>
          <dt>{story.paid ? "Received" : "Spoils so far"}</dt>
          <dd>{show(story.paid ? member.payout : member.spoils)}</dd>
        </div>
      </dl>
      <Link href={`/wall/${id}`} className="button">Open the wall</Link>
    </div>
  );
}
