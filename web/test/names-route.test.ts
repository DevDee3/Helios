import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verifyMessage: vi.fn(), readContract: vi.fn() }));
const store = vi.hoisted(() => ({ namesEnabled: true, setName: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server", () => ({ publicClient: mocks }));
vi.mock("@/lib/nameStore", () => store);
vi.mock("@/lib/config", () => ({ chain: { id: 84532 }, wallsAddress: "0x0000000000000000000000000000000000009999" }));

import { POST } from "@/app/api/names/route";

const address = "0x0000000000000000000000000000000000001234";
const other = "0x0000000000000000000000000000000000005678";

function request(overrides: Record<string, unknown> = {}) {
  const issuedAt = Math.floor(Date.now() / 1000);
  return new Request("http://localhost/api/names", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address, name: "Bronze Fox", wallId: "1", issuedAt, signature: "0x1234", ...overrides }),
  });
}

describe("display-name API", () => {
  beforeEach(() => {
    const names = new Map<string, string>();
    store.setName.mockImplementation(async (address: string, name: string) => {
      const owner = names.get(name.toLowerCase());
      if (owner && owner !== address.toLowerCase()) return "taken";
      names.set(name.toLowerCase(), address.toLowerCase());
      return "saved";
    });
    mocks.verifyMessage.mockReset().mockResolvedValue(true);
    mocks.readContract.mockReset().mockResolvedValue({ standing: 1 });
  });

  it("sets, renames, and rejects a taken name", async () => {
    expect((await POST(request())).status).toBe(200);
    expect((await POST(request({ address: other }))).status).toBe(409);
    expect((await POST(request({ name: "Copper Heron" }))).status).toBe(200);
  });
  it("rejects bad signatures, strangers, and stale messages", async () => {
    mocks.verifyMessage.mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(401);
    mocks.verifyMessage.mockResolvedValue(true);
    mocks.readContract.mockResolvedValueOnce({ standing: 0 });
    expect((await POST(request({ name: "River Oak" }))).status).toBe(403);
    expect((await POST(request({ issuedAt: 1 }))).status).toBe(400);
  });
});
