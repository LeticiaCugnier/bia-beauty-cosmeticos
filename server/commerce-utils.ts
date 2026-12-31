export type OrderLine = { quantity: number; unitPrice: number };

export function calculateTotal(items: OrderLine[], discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  if (discount < 0 || discount > subtotal) throw new Error("Desconto inválido");
  return { subtotal, total: subtotal - discount };
}

export function assertAvailableStock(stockQuantity: number, requestedQuantity: number, productName: string) {
  if (requestedQuantity <= 0) throw new Error("A quantidade deve ser maior que zero");
  if (stockQuantity < requestedQuantity) {
    throw new Error(`Estoque insuficiente para ${productName}`);
  }
}

export function getInventoryDelta(type: "entrada" | "saida" | "ajuste", quantity: number) {
  if (!Number.isInteger(quantity) || quantity === 0) {
    throw new Error("A quantidade da movimentação deve ser um número inteiro diferente de zero");
  }
  if (type === "entrada" && quantity < 0) throw new Error("A entrada deve ser positiva");
  if (type === "saida" && quantity < 0) throw new Error("A saída deve ser positiva");
  return type === "saida" ? -quantity : quantity;
}

export function makeDocumentNumber(prefix: string) {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const sequence = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${date}-${sequence}`;
}
