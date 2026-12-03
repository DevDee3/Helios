import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WallView } from "@/components/WallView";
import { parseWallId } from "@/lib/params";
import { loadWall } from "@/lib/server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseWallId((await params).id);
  const data = id && (await loadWall(id));
  if (!data) return { title: "Wall" };
  const description = `A ${data.token.symbol} wall on Helios. Break early and you pay those who stay.`;
  return { title: data.wall.name, description, openGraph: { title: data.wall.name, description } };
}

export default async function WallPage({ params }: Props) {
  const { id } = await params;
  if (!parseWallId(id)) notFound();
  return <WallView id={id} />;
}
