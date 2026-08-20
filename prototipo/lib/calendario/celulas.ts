export function celulasDoMes(referencia: Date): Date[] {
  const primeiro = new Date(referencia.getFullYear(), referencia.getMonth(), 1);
  const deslocamento = (primeiro.getDay() + 6) % 7; // semana começa na segunda
  const inicio = new Date(primeiro);
  inicio.setDate(inicio.getDate() - deslocamento);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    return d;
  });
}

export function celulasDaSemana(referencia: Date): Date[] {
  const deslocamento = (referencia.getDay() + 6) % 7;
  const inicio = new Date(referencia);
  inicio.setDate(inicio.getDate() - deslocamento);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    return d;
  });
}
