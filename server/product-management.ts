export const PRODUCT_DELETE_CONFLICT_MESSAGE = "Este produto já possui histórico de vendas, pedidos ou estoque. Desative-o em vez de excluir para preservar a auditoria.";

export function hasProductDependencies(dependencyCounts: number[]) {
  return dependencyCounts.some(count => count > 0);
}
