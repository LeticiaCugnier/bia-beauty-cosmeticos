import PDFDocument from "pdfkit";
import type { Express } from "express";
import { listCatalog } from "./db";
import { getCatalogStatus, hasCatalogDiscount } from "../shared/catalog";

function formatMoney(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function registerCatalogPdfRoute(app: Express) {
  app.get("/api/catalog.pdf", async (_req, res) => {
    try {
      const products = (await listCatalog()).filter(product => product.active);
      const document = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="catalogo-bia-beauty.pdf"');
      document.pipe(res);

      document.fillColor("#633548").fontSize(30).font("Helvetica-Bold").text("Bia Beauty", { align: "center" });
      document.fillColor("#b65378").fontSize(11).font("Helvetica").text("COSMÉTICOS · CATÁLOGO DE PRODUTOS", { align: "center", characterSpacing: 1 });
      document.moveDown(0.5);
      document.fillColor("#8c6d78").fontSize(10).text(`Atualizado em ${new Date().toLocaleDateString("pt-BR")}`, { align: "center" });
      document.moveDown(1.8);

      products.forEach((product, index) => {
        if (document.y > 720) document.addPage();
        const status = getCatalogStatus(product.stockQuantity, product.minStock);
        const hasDiscount = hasCatalogDiscount(product.salePrice, product.discountPrice);
        document.roundedRect(42, document.y, 511, 72, 10).fillAndStroke("#fff4f6", "#efdce2");
        const top = document.y + 13;
        document.fillColor("#633548").font("Helvetica-Bold").fontSize(12).text(product.name, 58, top, { width: 330 });
        document.fillColor("#a17d89").font("Helvetica").fontSize(9).text(`${product.sku}${product.brand ? ` · ${product.brand}` : ""}`, 58, top + 19, { width: 330 });
        document.fillColor(status === "Disponível" ? "#397b5b" : status === "Pouco estoque" ? "#b45370" : "#8b6f78").font("Helvetica-Bold").fontSize(9).text(status.toUpperCase(), 58, top + 39);
        if (product.salePrice > 0) {
          if (hasDiscount) {
            document.fillColor("#a17d89").font("Helvetica").fontSize(9).text(formatMoney(product.salePrice), 415, top + 2, { width: 120, align: "right", strike: true });
            document.fillColor("#b65378").font("Helvetica-Bold").fontSize(14).text(formatMoney(product.discountPrice!), 415, top + 18, { width: 120, align: "right" });
            document.fillColor("#b65378").font("Helvetica-Bold").fontSize(8).text("OFERTA", 415, top + 42, { width: 120, align: "right" });
          } else {
            document.fillColor("#633548").font("Helvetica-Bold").fontSize(14).text(formatMoney(product.salePrice), 415, top + 14, { width: 120, align: "right" });
          }
        } else {
          document.fillColor("#b45370").font("Helvetica-Bold").fontSize(10).text("PREÇO A CONSULTAR", 390, top + 19, { width: 145, align: "right" });
        }
        document.y += 86;
        if (index < products.length - 1 && document.y > 730) document.addPage();
      });

      if (!products.length) {
        document.fillColor("#8c6d78").font("Helvetica").fontSize(12).text("Nenhum produto disponível no momento.", { align: "center" });
      }

      const pages = document.bufferedPageRange();
      for (let page = 0; page < pages.count; page += 1) {
        document.switchToPage(page);
        document.fillColor("#b65378").fontSize(8).text(`Bia Beauty Cosméticos · ${page + 1}/${pages.count}`, 42, 800, { align: "center", width: 511 });
      }
      document.end();
    } catch (error) {
      console.error("[Catalog PDF] Failed to generate catalog", error);
      if (!res.headersSent) res.status(500).json({ message: "Não foi possível gerar o catálogo agora." });
    }
  });
}
