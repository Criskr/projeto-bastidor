"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { listarConteudosComPrazo } from "./consultas";
import type { ConteudoComPrazo } from "./tipos";

export function useConteudosComPrazo() {
  const [conteudos, setConteudos] = useState<ConteudoComPrazo[]>([]);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();
    try {
      const dados = await listarConteudosComPrazo(supabase);
      setConteudos(dados);
    } catch {
      // Silencioso de propósito: estes widgets não têm um lugar natural
      // para mostrar erro (Fita, sino, calendário todos convivem com
      // outros conteúdos na tela); na pior hipótese a lista fica
      // desatualizada até a próxima recarga, sem travar a página.
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { conteudos, recarregar };
}
