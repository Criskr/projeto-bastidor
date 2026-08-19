"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Tema = "claro" | "escuro";

function aplicar(tema: Tema) {
  document.documentElement.classList.toggle("escuro", tema === "escuro");
}

export default function SeletorTema() {
  const [tema, setTema] = useState<Tema>("claro");
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    setTema(document.documentElement.classList.contains("escuro") ? "escuro" : "claro");
    setPronto(true);
  }, []);

  const trocar = () => {
    const proximo: Tema = tema === "escuro" ? "claro" : "escuro";
    setTema(proximo);
    aplicar(proximo);
    try {
      localStorage.setItem("bastidor:tema", proximo);
    } catch {}
  };

  const escuro = tema === "escuro";

  return (
    <button
      onClick={trocar}
      role="switch"
      aria-checked={escuro}
      aria-label={escuro ? "Mudar para tema claro" : "Mudar para tema escuro"}
      title={escuro ? "Tema claro" : "Tema escuro"}
      className="relative h-6 w-11 shrink-0 rounded-full border border-linha bg-papel transition-colors hover:border-tinta-3"
    >
      <span
        className="absolute top-0.5 left-0.5 grid h-4.5 w-4.5 place-items-center rounded-full bg-superficie text-tinta-2 shadow-sm transition-transform duration-200"
        style={{ transform: escuro ? "translateX(20px)" : "none", visibility: pronto ? "visible" : "hidden" }}
      >
        {escuro ? <Moon size={11} /> : <Sun size={11} />}
      </span>
    </button>
  );
}
