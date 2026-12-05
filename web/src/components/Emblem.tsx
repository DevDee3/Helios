// Eight original shield devices, drawn inside a box from -10 to 10.
export const emblems = [
  { name: "Sun", path: "M0-4a4 4 0 110 8 4 4 0 110-8M-1-10h2v4h-2zM-1 6h2v4h-2zM-10-1h4v2h-4zM6-1h4v2H6z" },
  { name: "Crescent", path: "M3-8a9 9 0 100 16A10 10 0 013-8z" },
  { name: "Star", path: "M0-9L2.4-2.4 9 0 2.4 2.4 0 9-2.4 2.4-9 0-2.4-2.4z" },
  { name: "Flame", path: "M1-9C2-4 7-3 6 3 5 7 2 9 0 9-4 9-7 6-6 2-5-1-3-1-3-4-1-3 0-2 0 0 2-3 0-6 1-9z" },
  { name: "Wave", path: "M-9-3Q-4.500-8 0-3T9-3V0Q4.500-5 0 0T-9 0zM-9 4Q-4.500-1 0 4T9 4V7Q4.500 2 0 7T-9 7z" },
  { name: "Peak", path: "M-9 7L-2-7 2 1 4-2 9 7z" },
  { name: "Bolt", path: "M2-10L-6 2h5l-3 8L6-2H1z" },
  { name: "Eye", path: "M-9 0Q0-9 9 0 0 9-9 0zM0-3a3 3 0 100 6 3 3 0 100-6z" },
] as const;

/** Resolve an on-chain emblem index to a stable, valid local device. */
export const emblemAt = (index: number) => {
  const normalized = ((Math.trunc(index) % emblems.length) + emblems.length) % emblems.length;
  return emblems[normalized]!;
};

export function EmblemIcon({ index, size = 20 }: { index: number; size?: number }) {
  return (
    <svg viewBox="-11 -11 22 22" width={size} height={size} aria-hidden="true" fill="currentColor">
      <path d={emblemAt(index).path} fillRule="evenodd" />
    </svg>
  );
}
