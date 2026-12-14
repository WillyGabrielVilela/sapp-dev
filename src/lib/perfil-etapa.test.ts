import { describe, expect, it } from "vitest";
import { PAPEIS, PERFIL_DA_ETAPA, SITUACAO } from "./rotulos";

describe("perfil responsável por etapa do Jurídico", () => {
  it("antes do julgamento é do Jurídico administrativo; do julgamento em diante, dos advogados; a homologação, dos homologadores", () => {
    expect(PERFIL_DA_ETAPA.recebido_juridico).toBe("juridico");
    expect(PERFIL_DA_ETAPA.aguardando_defesa).toBe("juridico");
    expect(PERFIL_DA_ETAPA.sem_defesa).toBe("advogado");
    expect(PERFIL_DA_ETAPA.com_defesa).toBe("advogado");
    expect(PERFIL_DA_ETAPA.julgado).toBe("homologador");
    expect(PERFIL_DA_ETAPA.gru_gerada).toBe("advogado");
    expect(PERFIL_DA_ETAPA.em_recobranca).toBe("advogado");
  });
  it("todo perfil citado existe na lista de perfis e toda situação citada tem rótulo", () => {
    const perfis = new Set(PAPEIS.map((p) => p.valor));
    for (const [situacao, perfil] of Object.entries(PERFIL_DA_ETAPA)) {
      expect(perfis.has(perfil!)).toBe(true);
      expect(Object.keys(SITUACAO)).toContain(situacao);
    }
  });
});
