import { getAddress, isAddress } from "viem";

/** Wall ids are positive integers; anything else is not a page. */
export const parseWallId = (value: string) => (/^[1-9]\d{0,17}$/.test(value) ? BigInt(value) : undefined);

export const parseMember = (value: string) => (isAddress(value, { strict: false }) ? getAddress(value.toLowerCase()) : undefined);
