import { describe, expect, it, vi } from "vitest";

const toastMock = vi.hoisted(() => ({
  custom: vi.fn(),
  dismiss: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: toastMock }));

import { showPasswordResetSuccessToast } from "./password-reset-toast";
import { PASSWORD_RESET_TOAST_DURATION } from "./password-reset-feedback";

function collectText(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node && typeof node === "object" && "props" in node) {
    return collectText((node as { props?: { children?: unknown } }).props?.children);
  }
  return "";
}

describe("password reset toast", () => {
  it("fires once with the success card and temporary password", () => {
    showPasswordResetSuccessToast("senha123@");

    expect(toastMock.custom).toHaveBeenCalledTimes(1);
    expect(toastMock.custom).toHaveBeenCalledWith(expect.any(Function), { duration: PASSWORD_RESET_TOAST_DURATION });

    const renderToast = toastMock.custom.mock.calls[0]?.[0] as (id: string) => { props: { className: string; role: string; children?: unknown } };
    const rendered = renderToast("toast-1");
    const renderedText = collectText(rendered);
    expect(rendered.props.role).toBe("status");
    expect(rendered.props.className).toContain("success-reset-toast");
    expect(renderedText).toContain("Senha redefinida com sucesso");
    expect(renderedText).toContain("senha123@");
  });
});
