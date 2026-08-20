export type Anexo = {
  id: string;
  contentId: string;
  tipo: "imagem" | "link";
  url: string;
  nome: string | null;
  criadoPor: string;
};
