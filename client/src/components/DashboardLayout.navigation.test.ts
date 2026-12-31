import { describe, expect, it } from "vitest";
import { menuItems } from "./dashboardMenu";

describe("Dashboard navigation", () => {
  it("keeps every operational tab available to the responsive menu", () => {
    expect(menuItems.map(item => item.path)).toEqual([
      "/",
      "/vendas",
      "/a-receber",
      "/pedidos",
      "/produtos",
      "/estoque",
      "/compras",
      "/usuarios",
      "/permissoes",
      "/auditoria",
      "/vitrine",
    ]);
  });
});
