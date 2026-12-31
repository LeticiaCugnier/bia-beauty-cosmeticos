import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";

vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  return { ...actual, getUserByLoginId: vi.fn(), revokeLocalSessions: vi.fn() };
});

const mockedDb = vi.mocked(db);

function context(user: any = null) {
  const cookies: Array<{ name: string; value: string }> = [];
  return {
    ctx: {
      user,
      req: { protocol: "https", headers: {} } as any,
      res: {
        cookie: (name: string, value: string) => cookies.push({ name, value }),
        clearCookie: vi.fn(),
      } as any,
    },
    cookies,
  };
}

afterEach(() => vi.clearAllMocks());

describe("auth local integration", () => {
  it("logs in a vendor with the provisional password and flags first access", async () => {
    mockedDb.getUserByLoginId.mockResolvedValue({
      id: 900002,
      openId: "local:leticia.cugnier",
      loginId: "leticia.cugnier",
      passwordHash: "scrypt$7e7c5f4f$1a5a8e3e0bd9e605b6c1c8077a5d1a09e9f6f9c5b5a4c3d2e1f0aabbccddeeff",
      mustChangePassword: true,
      sessionVersion: 0,
      name: "Letícia Cúgnier",
      email: null,
      loginMethod: "local",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any);
    const passwordHash = await import("./local-auth").then(({ hashPassword }) => hashPassword("senha123@"));
    mockedDb.getUserByLoginId.mockResolvedValueOnce({
      id: 900002,
      openId: "local:leticia.cugnier",
      loginId: "leticia.cugnier",
      passwordHash,
      mustChangePassword: true,
      sessionVersion: 0,
      name: "Letícia Cúgnier",
      email: null,
      loginMethod: "local",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any);
    const { ctx, cookies } = context();

    const result = await appRouter.createCaller(ctx).auth.login({ loginId: "leticia.cugnier", password: "senha123@" });

    expect(result.mustChangePassword).toBe(true);
    expect(result.user.loginId).toBe("leticia.cugnier");
    expect(cookies[0]?.name).toBe("app_session_id");
  });

  it("blocks the dashboard procedure without a local session", async () => {
    const { ctx } = context();
    await expect(appRouter.createCaller(ctx).dashboard.overview()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
