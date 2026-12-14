// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { traduzirErroBanco } from "./db.server";

describe("traduzirErroBanco", () => {
  it("repassa o texto das regras (RAISE EXCEPTION)", () => {
    expect(traduzirErroBanco({ code: "P0001", message: "Permissão negada" }).message).toBe(
      "Permissão negada",
    );
  });
  it("função/tabela/coluna inexistente vira aviso de versões diferentes", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const code of ["42883", "42P01", "42703"]) {
      const m = traduzirErroBanco({
        code,
        message: "function classificar_nao_pago(uuid, unknown) does not exist",
      }).message;
      expect(m).toMatch(/versões diferentes/);
      expect(m).not.toMatch(/classificar_nao_pago/); // não vaza detalhe do banco para a tela
    }
    log.mockRestore();
  });
  it("erro desconhecido continua genérico", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(traduzirErroBanco({ code: "XX000", message: "algo" }).message).toBe(
      "Erro ao acessar o banco de dados",
    );
    log.mockRestore();
  });
});
