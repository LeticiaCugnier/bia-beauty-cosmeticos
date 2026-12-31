import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";
import { hashPassword } from "./local-auth";

vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  return { ...actual, getDb: vi.fn(), getUserByLoginId: vi.fn(), listUsers: vi.fn() };
});

const mockedDb = vi.mocked(db);

function containsSqlFragment(value: unknown, fragment: string, seen = new Set<object>()): boolean {
  if (typeof value === "string") return value.includes(fragment);
  if (!value || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) return value.some(item => containsSqlFragment(item, fragment, seen));
  return Object.values(value).some(item => containsSqlFragment(item, fragment, seen));
}

function context(user: any = null) {
  return {
    user,
    req: { protocol: "https", headers: {} } as any,
    res: {} as any,
  };
}

function selectQuery(rows: unknown[]) {
  const whereResult: any = {
    limit: vi.fn().mockResolvedValue(rows),
    then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
  };
  return { from: vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue(whereResult) }) };
}

const admin = { id: 1, role: "admin", openId: "local:adm.master" };

afterEach(() => vi.clearAllMocks());

describe("team management", () => {
  it("blocks the user list for non-administrators", async () => {
    await expect(appRouter.createCaller(context({ ...admin, role: "user" })).team.users()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("creates an administrator with a provisional password and mandatory first access change", async () => {
    const insertedValues: Record<string, unknown>[] = [];
    const values = vi.fn().mockImplementation(async (payload: Record<string, unknown>) => {
      insertedValues.push(payload);
      return { insertId: 22 };
    });
    const fakeDb = {
      select: vi.fn().mockReturnValue(selectQuery([])),
      insert: vi.fn().mockReturnValue({ values }),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context(admin)).team.createAdmin({
      loginId: "  ana.souza ",
      name: "Ana Souza",
      email: "ana@example.com",
    });

    expect(result).toEqual({ success: true, temporaryPassword: "senha123@" });
    expect(insertedValues[0]).toMatchObject({
      openId: "local:ana.souza",
      loginId: "ana.souza",
      name: "Ana Souza",
      role: "admin",
      active: true,
      mustChangePassword: true,
      loginMethod: "local",
    });
    expect(typeof insertedValues[0]?.passwordHash).toBe("string");
  });

  it("does not allow removing the last administrator", async () => {
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 1, role: "admin", active: true, name: "Administrador" }]))
        .mockReturnValueOnce(selectQuery([{ count: 1 }])),
      update: vi.fn(),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context(admin)).team.updateRole({ id: 1, role: "user" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "A Bia Beauty precisa manter pelo menos um administrador ativo.",
    });
    expect(fakeDb.update).not.toHaveBeenCalled();
  });

  it("blocks a deactivated user from starting a new session", async () => {
    mockedDb.getUserByLoginId.mockResolvedValue({
      id: 4,
      openId: "local:inactive",
      loginId: "inactive",
      passwordHash: hashPassword("senha123@"),
      active: false,
      mustChangePassword: false,
      sessionVersion: 0,
      name: "Usuário Inativo",
      role: "user",
    } as any);

    await expect(appRouter.createCaller(context()).auth.login({ loginId: "inactive", password: "senha123@" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Este acesso está desativado. Procure um administrador.",
    });
  });

  it("resets another user's password to the provisional password", async () => {
    const where = vi.fn().mockResolvedValue({ affectedRows: 1 });
    const set = vi.fn().mockReturnValue({ where });
    const fakeDb = {
      select: vi.fn().mockReturnValue(selectQuery([{ id: 3 }])),
      update: vi.fn().mockReturnValue({ set }),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context(admin)).team.resetPassword({ id: 3 });

    expect(result).toEqual({ success: true, temporaryPassword: "senha123@" });
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ mustChangePassword: true }));
    const passwordUpdate = set.mock.calls[0]?.[0] as any;
    expect(typeof passwordUpdate.passwordHash).toBe("string");
    expect(passwordUpdate.sessionVersion).toBeDefined();
    expect(containsSqlFragment(passwordUpdate.sessionVersion, "+ 1")).toBe(true);
    expect(where).toHaveBeenCalled();
  });

  it("does not allow deactivating the last active administrator", async () => {
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 1, role: "admin", active: true }]))
        .mockReturnValueOnce(selectQuery([{ count: 1 }])),
      update: vi.fn(),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context(admin)).team.updateActive({ id: 1, active: false })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "A Bia Beauty precisa manter pelo menos um administrador ativo.",
    });
    expect(fakeDb.update).not.toHaveBeenCalled();
  });

  it("changes another user's profile and revokes their current sessions", async () => {
    const where = vi.fn().mockResolvedValue({ affectedRows: 1 });
    const set = vi.fn().mockReturnValue({ where });
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 2, role: "admin", active: true, name: "Ana Souza" }]))
        .mockReturnValueOnce(selectQuery([{ count: 2 }])),
      update: vi.fn().mockReturnValue({ set }),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context(admin)).team.updateRole({ id: 2, role: "user" });

    expect(result).toEqual({ success: true });
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ role: "user" }));
    expect(where).toHaveBeenCalled();
  });

  it("does not allow administrators to reset their own password here", async () => {
    mockedDb.getDb.mockResolvedValue({} as any);

    await expect(appRouter.createCaller(context(admin)).team.resetPassword({ id: admin.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Para redefinir sua própria senha, use o menu de primeiro acesso ou a troca de senha.",
    });
  });

  it("reactivates a user and revokes the previous session version", async () => {
    const where = vi.fn().mockResolvedValue({ affectedRows: 1 });
    const set = vi.fn().mockReturnValue({ where });
    const fakeDb = {
      select: vi.fn().mockReturnValueOnce(selectQuery([{ id: 3, role: "user", active: false }])),
      update: vi.fn().mockReturnValue({ set }),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context(admin)).team.updateActive({ id: 3, active: true });

    expect(result).toEqual({ success: true });
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ active: true }));
  });

  it("does not allow an administrator to delete their own account", async () => {
    const fakeDb = { delete: vi.fn() };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context(admin)).team.deleteUser({ id: admin.id })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Você não pode excluir o próprio usuário.",
    });
    expect(fakeDb.delete).not.toHaveBeenCalled();
  });

  it("blocks deleting a user with commercial or inventory history", async () => {
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 3, role: "user", active: false, name: "Vendedora", loginId: "vendedora" }]))
        .mockReturnValueOnce(selectQuery([{ count: 1 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }])),
      delete: vi.fn(),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context(admin)).team.deleteUser({ id: 3 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Este usuário possui histórico de vendas, pedidos ou estoque. Desative o acesso em vez de excluir a conta.",
    });
    expect(fakeDb.delete).not.toHaveBeenCalled();
  });

  it("deletes an inactive user without history", async () => {
    const where = vi.fn().mockResolvedValue([{ affectedRows: 1 }]);
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 3, role: "user", active: false, name: "Vendedora", loginId: "vendedora" }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }]))
        .mockReturnValueOnce(selectQuery([{ count: 0 }])),
      delete: vi.fn().mockReturnValue({ where }),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context(admin)).team.deleteUser({ id: 3 });

    expect(result).toEqual({ success: true, deletedUser: "Vendedora" });
    expect(fakeDb.delete).toHaveBeenCalled();
    expect(where).toHaveBeenCalled();
  });

  it("does not delete the last active administrator", async () => {
    const fakeDb = {
      select: vi.fn()
        .mockReturnValueOnce(selectQuery([{ id: 2, role: "admin", active: true, name: "Única Admin", loginId: "unica.admin" }]))
        .mockReturnValueOnce(selectQuery([{ count: 1 }])),
      delete: vi.fn(),
    };
    mockedDb.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context(admin)).team.deleteUser({ id: 2 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "A Bia Beauty precisa manter pelo menos um administrador ativo.",
    });
    expect(fakeDb.delete).not.toHaveBeenCalled();
  });
});
