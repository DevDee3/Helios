import { card, cardSize } from "@/lib/card";
import { parseWallId } from "@/lib/params";
import { loadWall } from "@/lib/server";
import { tally } from "@/lib/wall";

export const size = cardSize;
export const contentType = "image/png";
export const alt = "A Helios wall";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = parseWallId((await params).id);
  const data = id && (await loadWall(id));
  if (!data) return card({ headline: "Hold the line.", line: "Tokenized stock walls on Base", footer: "", roster: [] });
  const t = tally(data.wall.roster);
  return card({
    headline: data.wall.name,
    line: `A ${data.token.symbol} wall. ${t.holding + t.survived} standing, ${t.broke} broken.`,
    footer: `Break early and pay ${data.wall.breakFeeBps / 100}% to those who stay.`,
    roster: data.wall.roster,
  });
}
