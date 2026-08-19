import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL!;
const ANON_KEY = process.env.SUPABASE_ANON_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SENHA_DE_TESTE = "senha-de-teste-123";

export const admin = createClient(URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export type UsuarioDeTeste = { id: string; cliente: SupabaseClient };

export async function criarUsuarioDeTeste(email: string): Promise<UsuarioDeTeste> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: SENHA_DE_TESTE,
    email_confirm: true,
  });
  if (error) throw error;

  const cliente = createClient(URL, ANON_KEY);
  const { error: erroLogin } = await cliente.auth.signInWithPassword({
    email,
    password: SENHA_DE_TESTE,
  });
  if (erroLogin) throw erroLogin;

  return { id: data.user!.id, cliente };
}

export async function limparUsuario(id: string) {
  await admin.auth.admin.deleteUser(id);
}
