import { criarClienteServidor } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

const MENSAGENS: Record<string, string> = {
  convite_invalido: "Este link de convite não existe ou já foi usado incorretamente.",
  convite_expirado: "Este link de convite expirou. Peça ao dono do canal para gerar um novo.",
  convite_revogado: "Este link de convite foi revogado pelo dono do canal.",
};

export default async function PaginaConvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await criarClienteServidor();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // Não deveria chegar aqui — o middleware já intercepta usuários
    // deslogados e manda para /login antes desta página renderizar. Se
    // chegar (ex.: navegação client-side incomum), trata como se não
    // tivesse convite pendente nenhum e manda para o login mesmo assim.
    redirect("/login");
  }

  const { data: canalId, error } = await supabase.rpc("aceitar_convite", { token });

  if (error || !canalId) {
    const chave = error?.message?.includes("convite_expirado")
      ? "convite_expirado"
      : error?.message?.includes("convite_revogado")
        ? "convite_revogado"
        : "convite_invalido";

    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">{MENSAGENS[chave]}</p>
      </div>
    );
  }

  redirect(`/canal/${canalId}`);
}
