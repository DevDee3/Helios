import { Standing } from "./wall";

export function describeMember(standing: number) {
  if (standing === Standing.Broke) return { headline: "Broke ranks", verb: "broke ranks", tone: "loss", paid: true };
  if (standing === Standing.Survived) return { headline: "Held the line", verb: "held to the end", tone: "gain", paid: true };
  return { headline: "Holding the line", verb: "is holding", tone: "", paid: false };
}
