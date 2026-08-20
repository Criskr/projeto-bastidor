import type { Status } from "@/lib/loja";

export type Conteudo = {
  id: string;
  canalId: string;
  tipoId: string | null;
  titulo: string;
  notas: string;
  roteiro: string;
  status: Status;
  publicarEm: string | null;
  posicao: number;
  criadoPor: string;
  totalAnexos: number;
};
