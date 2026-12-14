import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PainelMetasLinha } from "@/lib/tipos";
import { PainelMetas } from "./PainelMetas";

const base = {
  semana_inicio: "2026-12-07",
  semana_fim: "2026-12-13",
  mes_inicio: "2026-12-01",
  mes_fim: "2026-12-31",
  ordem: 1,
  pendentes: 4,
  rejulgamentos_mes: 0,
};
const linhas: PainelMetasLinha[] = [
  {
    ...base,
    grupo: "cronotacografo",
    nome: "Cronotacógrafo",
    meta_semanal: 100,
    realizado_semana: 120,
    meta_mensal: 225,
    realizado_mes: 120,
  },
  {
    ...base,
    grupo: "qualidade",
    nome: "Qualidade",
    ordem: 3,
    meta_semanal: 12,
    realizado_semana: 3,
    meta_mensal: 45,
    realizado_mes: 20,
    rejulgamentos_mes: 2,
  },
  {
    ...base,
    grupo: "",
    nome: "Sem grupo",
    ordem: 999,
    meta_semanal: null,
    realizado_semana: 2,
    meta_mensal: null,
    realizado_mes: 2,
  },
];

describe("PainelMetas", () => {
  it("mostra semana e mês juntos, sem teto: 120 de 100 é 120% e 'meta superada'", () => {
    render(<PainelMetas linhas={linhas} informativas />);
    expect(screen.getByText(/120 \/ 100 · 120%/)).toBeTruthy(); // semana do Cronotacógrafo passou da meta
    expect(screen.getByText("Meta superada em 20")).toBeTruthy();
    expect(screen.getByText(/120 \/ 225 · 53%/)).toBeTruthy(); // a meta semanal não "cumpre" a mensal
    expect(screen.getByText("Faltam 9")).toBeTruthy(); // qualidade: 3 de 12 na semana
  });
  it("sem meta definida não inventa percentual e rejulgamentos aparecem à parte", () => {
    render(<PainelMetas linhas={linhas} informativas={false} />);
    expect(screen.getAllByText("Sem meta definida").length).toBeGreaterThan(0);
    expect(screen.getByText(/2 rejulgamento\(s\) no mês/)).toBeTruthy();
    expect(screen.queryByText(/Metas informativas/)).toBeNull();
  });
  it("sinaliza o período piloto", () => {
    render(<PainelMetas linhas={linhas} informativas />);
    expect(screen.getByText("Metas informativas (piloto)")).toBeTruthy();
  });
});
