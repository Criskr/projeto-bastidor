import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?erro=link_invalido`);
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?erro=link_invalido`);
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("bastidor:convite")?.value;

  if (token) {
    cookieStore.delete("bastidor:convite");
    const { data: canalId, error: erroConvite } = await supabase.rpc("aceitar_convite", { token });
    if (!erroConvite && canalId) {
      return NextResponse.redirect(`${origin}/canal/${canalId}`);
    }
  }

  return NextResponse.redirect(`${origin}/`);
}
