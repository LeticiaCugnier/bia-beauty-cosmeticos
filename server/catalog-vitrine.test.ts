import express from "express";
import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { filterCatalogProducts, getCatalogStatus, hasCatalogDiscount } from "../shared/catalog";

vi.mock("./db", () => ({
  listCatalog: vi.fn(async () => [
    { id: 1, sku: "HID-001", name: "HIDRATANTE CORPORAL", brand: null, salePrice: 5990, discountPrice: 4990, stockQuantity: 4, minStock: 2, active: true, categoryName: "Corpo" },
  ]),
}));

import { registerCatalogPdfRoute } from "./catalog-pdf";
import { validateImageUpload } from "./routers/catalog";

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

describe("catalog vitrine", () => {
  it("calculates available, low stock and unavailable statuses", () => {
    expect(getCatalogStatus(5, 2)).toBe("Disponível");
    expect(getCatalogStatus(2, 2)).toBe("Pouco estoque");
    expect(getCatalogStatus(0, 2)).toBe("Indisponível");
  });

  it("filters products by name, brand, SKU and category", () => {
    const items = [
      { name: "Hidratante Floral", brand: "Bia", sku: "HID-001", categoryName: "Skincare" },
      { name: "Batom Rosa", brand: "Belle", sku: "BAT-001", categoryName: "Maquiagem" },
    ];
    expect(filterCatalogProducts(items, "floral", "all")).toHaveLength(1);
    expect(filterCatalogProducts(items, "belle", "all")[0]?.sku).toBe("BAT-001");
    expect(filterCatalogProducts(items, "HID-001", "all")[0]?.name).toBe("Hidratante Floral");
    expect(filterCatalogProducts(items, "", "Maquiagem")[0]?.name).toBe("Batom Rosa");
  });

  it("rejects unsupported image formats and oversized uploads", () => {
    expect(() => validateImageUpload("image/png", 1024)).not.toThrow();
    expect(() => validateImageUpload("image/gif", 1024)).toThrow("Use uma imagem JPG, PNG ou WEBP.");
    expect(() => validateImageUpload("image/jpeg", 5 * 1024 * 1024 + 1)).toThrow("A imagem deve ter no máximo 5 MB.");
  });

  it("only treats a lower positive price as a discount", () => {
    expect(hasCatalogDiscount(5990, 4990)).toBe(true);
    expect(hasCatalogDiscount(5990, 5990)).toBe(false);
    expect(hasCatalogDiscount(0, 4990)).toBe(false);
  });

  it("serves a downloadable PDF catalog", async () => {
    const app = express();
    registerCatalogPdfRoute(app);
    const server = await new Promise<Server>(resolve => {
      const current = app.listen(0, () => resolve(current));
      servers.push(current);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not expose a port");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/catalog.pdf`);
    const body = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("catalogo-bia-beauty.pdf");
    expect(body.subarray(0, 4).toString()).toBe("%PDF");
  });
});
