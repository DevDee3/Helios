import { card, cardSize } from "@/lib/card";
import { shortAddress } from "@/lib/format";
import { parseMember, parseWallId } from "@/lib/params";
import { loadWall } from "@/lib/server";
import { describeMember } from "@/lib/story";

export const size = cardSize;
export const contentType = "image/png";
export const alt = "A Helios shield";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string; address: string }> }) {
  const raw = await params;
  const id = parseWallId(raw.id);
  const address = parseMember(raw.address);
  const data = id && (await loadWall(id));
  const member = data ? data.wall.roster.find((m) => m.member === address) : undefined;
  if (!data || !member) return card({ headline: "Hold the line.", line: "Tokenized stock walls on Base", footer: "", roster: [] });
  return card({
    headline: describeMember(member.standing).headline,
    line: `${shortAddress(member.member)} in "${data.wall.name}"`,
    footer: `A ${data.token.symbol} wall on Base`,
    roster: [member],
  });
}
