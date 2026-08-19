const PALETA = [
  "#3b2fe0",
  "#0f9b8e",
  "#c2410c",
  "#b91c1c",
  "#7c3aed",
  "#0369a1",
  "#a16207",
  "#15803d",
];

export function corDoCanal(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PALETA[hash % PALETA.length];
}

export function inicialDoCanal(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return "??";
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[palavras.length - 1][0]).toUpperCase();
}
