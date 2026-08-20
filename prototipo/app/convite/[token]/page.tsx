import { criarClienteServidor } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { aceitarConviteAction } from "@/lib/convites/acoes";

const MENSAGENS: Record<string, string> = {
  convite_invalido: "Este link de convite não existe ou já foi usado incorretamente.",
  convite_expirado: "Este link de convite expirou. Peça ao dono do canal para gerar um novo.",
  convite_revogado: "Este link de convite foi revogado pelo dono do canal.",
};

export default async function PaginaConvite({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { token } = await params;
  const { erro } = await searchParams;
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

  if (erro) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">{MENSAGENS[erro] ?? MENSAGENS.convite_invalido}</p>
      </div>
    );
  }

  async function aceitar() {
    "use server";
    const resultado = await aceitarConviteAction(token);
    if (resultado.ok) {
      redirect(`/canal/${resultado.canalId}`);
    }
    redirect(`/convite/${token}?erro=${resultado.chave}`);
  }

  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <p className="mb-5 text-tinta-2">Você foi convidado para participar de um canal no Bastidor.</p>
      <form action={aceitar}>
        <button
          type="submit"
          className="rounded-lg bg-acao px-4 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90"
        >
          Aceitar convite
        </button>
      </form>
    </div>
  );
}
