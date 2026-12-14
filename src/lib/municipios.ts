// Busca de município: sem diferenciar maiúsculas/minúsculas nem acentos ("sao lourenco" acha "São Lourenço da Mata").

export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export type OpcaoMunicipio = { nome: string; rmr: boolean };

/**
 * Sem texto: os municípios da RMR primeiro (são a maioria dos processos).
 * Com texto: os que COMEÇAM com ele antes dos que apenas o contêm; empates em ordem alfabética.
 */
export function filtrarMunicipios(
  municipios: string[],
  rmr: string[],
  consulta: string,
  limite = 200,
): OpcaoMunicipio[] {
  const q = semAcento(consulta);
  const ehRmr = new Set(rmr);
  const base = municipios.map((nome) => ({ nome, rmr: ehRmr.has(nome), n: semAcento(nome) }));
  if (!q) {
    return [...base]
      .sort((a, b) => Number(b.rmr) - Number(a.rmr) || a.n.localeCompare(b.n))
      .slice(0, limite)
      .map(({ nome, rmr }) => ({ nome, rmr }));
  }
  return base
    .filter((m) => m.n.includes(q))
    .sort((a, b) => Number(b.n.startsWith(q)) - Number(a.n.startsWith(q)) || a.n.localeCompare(b.n))
    .slice(0, limite)
    .map(({ nome, rmr }) => ({ nome, rmr }));
}

/** O nome oficial correspondente ao texto digitado (exato, sem diferenciar acento/caixa), se existir. */
export function municipioOficial(municipios: string[], texto: string): string | undefined {
  const q = semAcento(texto);
  return q ? municipios.find((m) => semAcento(m) === q) : undefined;
}
