const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;

export function validarImagem(arquivo: { type: string; size: number }): { ok: true } | { ok: false; erro: string } {
  if (!arquivo.type.startsWith("image/")) {
    return { ok: false, erro: "Apenas arquivos de imagem são aceitos." };
  }
  if (arquivo.size > TAMANHO_MAXIMO_BYTES) {
    return { ok: false, erro: "A imagem precisa ter no máximo 5MB." };
  }
  return { ok: true };
}
