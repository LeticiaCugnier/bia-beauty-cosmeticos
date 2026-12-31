export type CatalogStatus = "Disponível" | "Pouco estoque" | "Indisponível";

export function getCatalogStatus(stockQuantity: number, minStock: number): CatalogStatus {
  if (stockQuantity <= 0) return "Indisponível";
  if (stockQuantity <= minStock) return "Pouco estoque";
  return "Disponível";
}

export function hasCatalogDiscount(salePrice: number, discountPrice?: number | null) {
  return Boolean(discountPrice && discountPrice > 0 && discountPrice < salePrice);
}

export type PublicCatalogItem = { name: string; brand: string | null; sku: string; categoryName: string | null };

export function filterCatalogProducts<T extends PublicCatalogItem>(items: T[], search: string, category: string) {
  const term = search.trim().toLocaleLowerCase("pt-BR");
  return items.filter(item => {
    const matchesSearch = !term || [item.name, item.brand, item.sku].filter(Boolean).some(value => value!.toLocaleLowerCase("pt-BR").includes(term));
    const matchesCategory = category === "all" || item.categoryName === category;
    return matchesSearch && matchesCategory;
  });
}
