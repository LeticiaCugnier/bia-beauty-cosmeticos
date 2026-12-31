export const PASSWORD_RESET_TOAST_DURATION = 7000;

export function getPasswordResetToastContent(temporaryPassword: string) {
  return {
    title: "Senha redefinida com sucesso",
    description: "As sessões anteriores foram encerradas e a troca será exigida no próximo acesso.",
    temporaryPasswordLabel: "Senha provisória:",
    temporaryPassword,
    duration: PASSWORD_RESET_TOAST_DURATION,
  };
}
