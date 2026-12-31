export function skuPrefix(name: string) {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return (normalized.slice(0, 3) || "PRO").padEnd(3, "X");
}

export function nextSku(name: string, existingSkus: string[]) {
  const prefix = skuPrefix(name);
  const used = existingSkus
    .map(value => value.match(new RegExp(`^${prefix}-(\\d+)$`, "i"))?.[1])
    .filter(Boolean)
    .map(value => Number(value))
    .filter(Number.isFinite);
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return `${prefix}-${String(next).padStart(3, "0")}`;
}

export function isGeneratedSku(value: string) {
  return /^[A-Z0-9]{3}-\d{3}$/.test(value);
}
