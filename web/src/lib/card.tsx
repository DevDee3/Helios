import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { type Member, Standing } from "./wall";

export const cardSize = { width: 1200, height: 630 };

const colour: Record<number, string> = { [Standing.Holding]: "#d79a4a", [Standing.Survived]: "#58c2a8" };

/** The 1200 x 630 image that unfurls when a Helios link is posted. */
export async function card({ headline, line, footer, roster }: { headline: string; line: string; footer: string; roster: readonly Member[] }) {
  const font = await readFile(join(process.cwd(), "node_modules/@fontsource/big-shoulders-display/files/big-shoulders-display-latin-800-normal.woff"));
  const shown = roster.slice(0, 60);
  const size = shown.length > 35 ? 42 : shown.length > 15 ? 58 : 84;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#10305c", color: "#f1f4f8", padding: 64, fontFamily: "Shoulders" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 640 }}>
          <div style={{ display: "flex", fontSize: 44, color: "#ffc64a" }}>Helios</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: headline.length > 18 ? 76 : 108, lineHeight: 1 }}>{headline}</div>
            <div style={{ display: "flex", fontSize: 40, marginTop: 20, color: "#b9c9e3" }}>{line}</div>
          </div>
          <div style={{ display: "flex", fontSize: 32, color: "#b9c9e3" }}>{footer}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignContent: "center", justifyContent: "center", gap: 14, width: 432 }}>
          {shown.map((m) => (
            <div
              key={m.member}
              style={{
                display: "flex",
                width: size,
                height: size,
                borderRadius: size,
                background: colour[m.standing] ?? "transparent",
                border: m.standing === Standing.Broke ? "4px dashed #ff6b5c" : "6px solid #f3c27a",
              }}
            />
          ))}
        </div>
      </div>
    ),
    { ...cardSize, fonts: [{ name: "Shoulders", data: font, weight: 800 }] },
  );
}
