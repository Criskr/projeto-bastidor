import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Loja } from "@/lib/loja";
import Estrutura from "@/components/Estrutura";
import { criarClienteServidor } from "@/lib/supabase/server";
import { listarCanais } from "@/lib/canais/consultas";
import type { Canal } from "@/lib/canais/tipos";
import { Toasts } from "@/lib/toasts";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--fonte-display" });
const corpo = Instrument_Sans({ subsets: ["latin"], variable: "--fonte-corpo" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--fonte-mono" });

export const metadata: Metadata = {
  title: "Bastidor — gestão de conteúdo",
  description: "Da ideia à publicação, em todos os seus canais.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let canais: Canal[] = [];
  if (user) {
    try {
      canais = await listarCanais(supabase);
    } catch {
      // Falha ao buscar canais não deve derrubar o layout raiz — sidebar fica vazia.
    }
  }

  return (
    <html lang="pt-BR" className={`${display.variable} ${corpo.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("bastidor:tema");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"escuro":"claro";if(t==="escuro")document.documentElement.classList.add("escuro")}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Toasts>
          <Loja canais={canais} usuarioId={user?.id ?? null}>
            <Estrutura emailUsuario={user?.email ?? null}>{children}</Estrutura>
          </Loja>
        </Toasts>
      </body>
    </html>
  );
}
