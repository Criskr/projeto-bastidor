/**
 * `posicoesVizinhas` é a lista de posições já ocupadas na coluna de destino,
 * SEM o card que está sendo movido, em qualquer ordem. `indice` é onde o
 * card entra (0 = antes de tudo, length = depois de tudo).
 */
export function calcularPosicao(posicoesVizinhas: number[], indice: number): number {
  const ordenadas = [...posicoesVizinhas].sort((a, b) => a - b);

  if (ordenadas.length === 0) return 0;
  if (indice === 0) return ordenadas[0] - 1;
  if (indice >= ordenadas.length) return ordenadas[ordenadas.length - 1] + 1;
  return (ordenadas[indice - 1] + ordenadas[indice]) / 2;
}
