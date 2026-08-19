export type TipoConteudo = {
  id: string;
  nome: string;
  ordem: number;
};

export type Canal = {
  id: string;
  nome: string;
  plataforma: string;
  iconeUrl: string | null;
  ownerId: string;
  cor: string;
  inicial: string;
  tipos: TipoConteudo[];
};
