import { beforeEach, describe, expect, it, vi } from "vitest";
import { BRAND_LOGO_KEY, BRAND_LOGO_ROUTE, registerBrandAssetRoutes } from "./brand-assets";
import { storageGetSignedUrl } from "./storage";

vi.mock("./storage", () => ({
  storageGetSignedUrl: vi.fn(),
}));

describe("brand asset route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("entrega os bytes da logo diretamente ao navegador", async () => {
    const get = vi.fn();
    registerBrandAssetRoutes({ get } as never);
    expect(get).toHaveBeenCalledWith(BRAND_LOGO_ROUTE, expect.any(Function));

    vi.mocked(storageGetSignedUrl).mockResolvedValue("https://storage.test/logo.png");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "image/png" }),
        arrayBuffer: async () => Uint8Array.from([137, 80, 78, 71]).buffer,
      }),
    );

    const response = {
      set: vi.fn(),
      send: vi.fn(),
      status: vi.fn(),
    };
    const handler = get.mock.calls[0][1] as (request: unknown, response: typeof response) => Promise<void>;

    await handler({}, response);

    expect(storageGetSignedUrl).toHaveBeenCalledWith(BRAND_LOGO_KEY);
    expect(response.set).toHaveBeenCalledWith({
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
    });
    expect(response.send).toHaveBeenCalledWith(Buffer.from([137, 80, 78, 71]));
    expect(response.status).not.toHaveBeenCalled();
  });
});
