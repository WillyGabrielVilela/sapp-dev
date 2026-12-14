// Contas de apresentação das metas (a apuração em si é feita no banco).

/** Percentual de cumprimento. Sem teto: 120/100 = 120%. `null` quando não há meta (ou é zero). */
export function percentual(realizado: number, meta: number | null): number | null {
  if (meta == null || meta <= 0) return null;
  return Math.round((realizado / meta) * 100);
}

/** O que falta para a meta, ou quanto já passou dela. */
export function saldo(
  realizado: number,
  meta: number | null,
): { falta: number; acima: number } | null {
  if (meta == null) return null;
  return realizado >= meta
    ? { falta: 0, acima: realizado - meta }
    : { falta: meta - realizado, acima: 0 };
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const rotuloSemana = (ini: string, fim: string) => `${dm(ini)} a ${dm(fim)}`;
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
export const rotuloMes = (iso: string) =>
  `${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
export const rotuloPeriodo = (gran: "dia" | "semana" | "mes", ini: string, fim: string) =>
  gran === "dia"
    ? dm(ini)
    : gran === "semana"
      ? rotuloSemana(ini, fim)
      : `${MESES[Number(ini.slice(5, 7)) - 1]!.slice(0, 3)}/${ini.slice(2, 4)}`;

const somaDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Janela do gráfico: dia = mês corrente; semana = últimas 12; mês = últimos 12. */
export function intervaloSerie(
  gran: "dia" | "semana" | "mes",
  hoje: string,
): { desde: string; ate: string } {
  if (gran === "dia") return { desde: `${hoje.slice(0, 8)}01`, ate: hoje };
  if (gran === "semana") return { desde: somaDias(hoje, -7 * 11), ate: hoje };
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const total = ano * 12 + (mes - 1) - 11;
  return {
    desde: `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`,
    ate: hoje,
  };
}
