import { criarClienteServidor } from "@/lib/supabase/server";
import { listarConteudos } from "@/lib/conteudos/consultas";
import { QuadroCanal } from "@/lib/quadro";
import QuadroKanban from "@/components/QuadroKanban";
import { listarCanais } from "@/lib/canais/consultas";

export default async function PaginaCanal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await criarClienteServidor();

  const canais = await listarCanais(supabase);
  const canal = canais.find((c) => c.id === id);

  if (!canal) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">Você não tem acesso a este canal.</p>
      </div>
    );
  }

  const conteudosIniciais = await listarConteudos(supabase, id);

  return (
    <QuadroCanal key={id} canalId={id} conteudosIniciais={conteudosIniciais}>
      <QuadroKanban canal={canal} />
    </QuadroCanal>
  );
}
