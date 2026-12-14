import { describe, expect, it } from "vitest";
import { filtrarMunicipios, municipioOficial, semAcento } from "./municipios";

const TODOS = [
  "Caruaru",
  "Olinda",
  "Recife",
  "São Lourenço da Mata",
  "Lourenço",
  "Paulista",
  "Petrolina",
  "Goiana",
];
const RMR = ["Olinda", "Recife", "São Lourenço da Mata", "Paulista"];

describe("municípios", () => {
  it("ignora acento e caixa", () => {
    expect(semAcento("São Lourenço")).toBe("sao lourenco");
    expect(filtrarMunicipios(TODOS, RMR, "sao lourenco").map((m) => m.nome)).toEqual([
      "São Lourenço da Mata",
    ]);
  });
  it("sem texto, a RMR vem primeiro", () => {
    const r = filtrarMunicipios(TODOS, RMR, "");
    expect(r.slice(0, 4).every((m) => m.rmr)).toBe(true);
    expect(r.slice(4).every((m) => !m.rmr)).toBe(true);
  });
  it("quem começa com o texto vem antes de quem só o contém", () => {
    expect(
      filtrarMunicipios(["Barreiros", "Recife", "Reciferia", "Terezinha"], [], "rec").map(
        (m) => m.nome,
      ),
    ).toEqual(["Recife", "Reciferia"]);
    expect(
      filtrarMunicipios(["Lourenço", "São Lourenço da Mata"], [], "lourenc").map((m) => m.nome),
    ).toEqual(["Lourenço", "São Lourenço da Mata"]);
  });
  it("marca a RMR e acha o nome oficial", () => {
    expect(filtrarMunicipios(TODOS, RMR, "recife")[0]).toEqual({ nome: "Recife", rmr: true });
    expect(filtrarMunicipios(TODOS, RMR, "goiana")[0]).toEqual({ nome: "Goiana", rmr: false });
    expect(municipioOficial(TODOS, "  são lourenço da mata ")).toBe("São Lourenço da Mata");
    expect(municipioOficial(TODOS, "sao lourenco da mata")).toBe("São Lourenço da Mata");
    expect(municipioOficial(TODOS, "Atlantis")).toBeUndefined();
    expect(municipioOficial(TODOS, "")).toBeUndefined();
  });
});
