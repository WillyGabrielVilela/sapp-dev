import { describe, expect, it } from "vitest";
import {
  intervaloSerie,
  percentual,
  rotuloMes,
  rotuloPeriodo,
  rotuloSemana,
  saldo,
} from "./metas-calculo";

describe("metas: apresentação", () => {
  it("percentual não tem teto e ignora meta ausente", () => {
    expect(percentual(80, 225)).toBe(36);
    expect(percentual(120, 100)).toBe(120); // Cronotacógrafo: passou da meta semanal
    expect(percentual(5, 0)).toBeNull();
    expect(percentual(5, null)).toBeNull();
  });
  it("saldo mostra o que falta ou o quanto passou", () => {
    expect(saldo(80, 100)).toEqual({ falta: 20, acima: 0 });
    expect(saldo(120, 100)).toEqual({ falta: 0, acima: 20 });
    expect(saldo(3, null)).toBeNull();
  });
  it("rótulos de período", () => {
    expect(rotuloSemana("2026-12-07", "2026-12-13")).toBe("07/12 a 13/12");
    expect(rotuloMes("2026-12-01")).toBe("dezembro de 2026");
    expect(rotuloPeriodo("mes", "2026-03-01", "2026-03-31")).toBe("mar/26");
  });
  it("janela do gráfico", () => {
    expect(intervaloSerie("dia", "2026-12-07")).toEqual({ desde: "2026-12-01", ate: "2026-12-07" });
    expect(intervaloSerie("semana", "2026-12-07")).toEqual({
      desde: "2026-09-21",
      ate: "2026-12-07",
    });
    expect(intervaloSerie("mes", "2026-12-07")).toEqual({ desde: "2026-01-01", ate: "2026-12-07" });
    expect(intervaloSerie("mes", "2026-03-10")).toEqual({ desde: "2025-04-01", ate: "2026-03-10" });
  });
});
