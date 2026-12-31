import { describe, expect, it } from "vitest";
import { getPasswordResetToastContent, PASSWORD_RESET_TOAST_DURATION } from "./password-reset-feedback";

describe("password reset feedback", () => {
  it("builds a clear success notification with the temporary password", () => {
    expect(getPasswordResetToastContent("senha123@")).toEqual({
      title: "Senha redefinida com sucesso",
      description: "As sessões anteriores foram encerradas e a troca será exigida no próximo acesso.",
      temporaryPasswordLabel: "Senha provisória:",
      temporaryPassword: "senha123@",
      duration: PASSWORD_RESET_TOAST_DURATION,
    });
  });
});
