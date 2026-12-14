// @vitest-environment node
// Integração contra PostgreSQL REAL e VAZIO, já migrado. Veja fluxo.integration.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const url = process.env["DATABASE_URL_TESTE"];
const nomeBanco = url ? new URL(url).pathname.slice(1) : "";
const habilitado = !!url && /_(test|teste)$/.test(nomeBanco);

describe.skipIf(!habilitado)("produtividade do Jurídico (PostgreSQL real)", () => {
  let comUsuario: typeof import("./db.server").comUsuario;
  let pool: typeof import("./db.server").pool;
  type Quem = "adm" | "adv1" | "adv2" | "ges" | "hom" | "jur" | "cca";
  const u = {} as Record<Quem, string>;
  let n = 0;
  const num = () => `52627.${String(++n).padStart(6, "0")}/2026-01`;

  const sql = async <T = Record<string, unknown>>(
    quem: string | null,
    q: string,
    p: unknown[] = [],
  ) => comUsuario(quem, async (c) => (await c.query(q, p)).rows as T[]);
  const falha = (quem: string, q: string, p: unknown[], msg: RegExp) =>
    expect(sql(quem, q, p)).rejects.toThrow(msg);
  const J = "select julgar_processo($1,'multa',100,'Fundamentação suficiente')";

  const mk = async (especie: string) =>
    (
      await sql<{ id: string }>(
        null,
        "insert into processos (numero, especie, setor_atual, situacao) values ($1,$2,'JURIDICO','com_defesa') returning id",
        [num(), especie],
      )
    )[0]!.id;

  /** Insere um julgamento já ocorrido numa data (para testar virada de semana/mês sem depender do relógio). */
  const hist = async (
    data: string,
    grupo: string | null,
    quem: string = u.adv1,
    primeiro = true,
  ) => {
    const [p] = await sql<{ id: string }>(
      null,
      "insert into processos (numero, especie, setor_atual, situacao) values ($1,'CT','JURIDICO','julgado') returning id",
      [num()],
    );
    const [e] = await sql<{ id: number }>(
      null,
      "insert into eventos (processo_id, tipo, usuario_id) values ($1,'JULGADO',$2) returning id",
      [p!.id, quem],
    );
    await sql(
      null,
      `insert into historico_produtividade (evento_id, processo_id, usuario_id, especie, grupo, decisao, primeiro_julgamento, rejulgamento, data_local, semana_inicio, mes_inicio)
                     values ($1,$2,$3,'CT',$4,'arquivamento',$5,$6,$7::date, inicio_semana($7::date), inicio_mes($7::date))`,
      [e!.id, p!.id, quem, grupo, primeiro, !primeiro, data],
    );
  };
  const painel = async (quem: string, ref: string | null, grupo: string) =>
    (
      await sql<Record<string, string | number | null>>(
        quem,
        "select * from painel_metas($1::date)",
        [ref],
      )
    ).find((r) => r["grupo"] === grupo)!;

  beforeAll(async () => {
    process.env["DATABASE_URL"] = url;
    ({ comUsuario, pool } = await import("./db.server"));
    const { hashSenha } = await import("./auth.server");
    await pool().query(
      "truncate usuarios, user_roles, sessoes, especies, fiscais, arquivos_originais, itens_importados, processos, eventos, correcoes, acesso_logs, listas_saida, notificacoes, protocolo_seq, julgadores_especies, julgamentos, grus, recobrancas, recursos, historico_produtividade restart identity cascade",
    );
    // configuração de fábrica, lida da própria migração (metas só-inclusão: o teste precisa poder rodar de novo)
    await pool().query("truncate metas_grupo restart identity");
    const seed =
      /insert into metas_grupo \(grupo, meta_mensal, meta_semanal, vigente_desde\) values[\s\S]*?;/.exec(
        readFileSync("db/migrations/0015_produtividade_fase1.sql", "utf8"),
      );
    // valores da migração; só a vigência é recuada 10 dias para o teste poder definir metas "a partir de hoje"
    await pool().query(seed![0].replace(/hoje\(\)/g, "hoje() - 10"));
    await pool().query("delete from grupo_especies where especie <> 'CT'");
    await pool().query("update parametros set valor = 'true' where chave = 'metas_informativas'");
    const h = await hashSenha("senha-de-teste-1");
    const papeis: Record<Quem, string[]> = {
      adm: [],
      adv1: ["advogado"],
      adv2: ["advogado"],
      ges: ["gestao"],
      hom: ["homologador"],
      jur: ["juridico"],
      cca: ["cca"],
    };
    for (const [k, rs] of Object.entries(papeis)) {
      const r = await sql<{ id: string }>(null, "select criar_usuario($1,$2,$3) as id", [
        k,
        `${k}@ipem.test`,
        h,
      ]); // o 1º (adm) vira administrador
      u[k as Quem] = r[0]!.id;
      for (const role of rs)
        await pool().query("insert into user_roles (user_id, role) values ($1,$2)", [
          u[k as Quem],
          role,
        ]);
    }
  });
  afterAll(async () => {
    await pool().query("delete from grupo_especies where especie in ('BO','DI')"); // restaura o mapeamento de fábrica
    await pool().end();
  });

  it("o julgamento grava a produtividade na mesma transação, uma vez por evento, e o histórico é imutável", async () => {
    const p1 = await mk("CT");
    await sql(u.adv1, J, [p1]);
    const [h] = await sql<{
      evento_id: number;
      grupo: string;
      primeiro_julgamento: boolean;
      usuario_id: string;
      ok: boolean;
    }>(
      null,
      "select evento_id, grupo, primeiro_julgamento, usuario_id, data_local = hoje() as ok from historico_produtividade where processo_id = $1",
      [p1],
    );
    expect(h).toMatchObject({
      grupo: "cronotacografo",
      primeiro_julgamento: true,
      usuario_id: u.adv1,
      ok: true,
    });
    // mesmo evento não pode ser contado duas vezes
    await expect(
      pool().query(
        `insert into historico_produtividade (evento_id, processo_id, usuario_id, decisao, primeiro_julgamento, rejulgamento, data_local, semana_inicio, mes_inicio)
      values ($1,$2,$3,'multa',false,true, hoje(), inicio_semana(hoje()), inicio_mes(hoje()))`,
        [h!.evento_id, p1, u.adv1],
      ),
    ).rejects.toThrow(/duplicate key|unique/i);
    // se o julgamento falha, nada é registrado (transação única)
    const antes = (
      await sql<{ n: number }>(null, "select count(*)::int as n from historico_produtividade")
    )[0]!.n;
    await falha(u.adv1, J, [p1], /não está apto para julgamento/);
    await falha(u.jur, J, [await mk("CT")], /Permissão negada/);
    expect(
      (await sql<{ n: number }>(null, "select count(*)::int as n from historico_produtividade"))[0]!
        .n,
    ).toBe(antes);
    await expect(pool().query("update historico_produtividade set grupo = 'x'")).rejects.toThrow(
      /não podem ser editados/,
    );
    await expect(pool().query("delete from historico_produtividade")).rejects.toThrow(
      /não podem ser editados/,
    );
  });

  it("rejulgamento é um ato à parte: o processo conta uma vez; devolução aparece como qualidade", async () => {
    const [p1] = await sql<{ processo_id: string }>(
      null,
      "select processo_id from historico_produtividade limit 1",
    );
    const antes = Number((await painel(u.adv1, null, "cronotacografo"))["realizado_mes"]);
    await sql(u.hom, "select devolver_julgamento($1,'Rever o valor da multa')", [p1!.processo_id]);
    await sql(
      u.adv2,
      "select julgar_processo($1,'multa',80,'Valor revisto pelo outro advogado.')",
      [p1!.processo_id],
    );
    const linhas = await sql<{ rejulgamento: boolean; usuario_id: string }>(
      null,
      "select rejulgamento, usuario_id from historico_produtividade where processo_id = $1 order by evento_id",
      [p1!.processo_id],
    );
    expect(linhas.map((l) => [l.rejulgamento, l.usuario_id])).toEqual([
      [false, u.adv1],
      [true, u.adv2],
    ]);
    const g = await painel(u.adv1, null, "cronotacografo");
    expect(Number(g["realizado_mes"])).toBe(antes); // não conta de novo para o estoque
    expect(Number(g["rejulgamentos_mes"])).toBe(1);
    const [a1] = await sql<Record<string, number | string>>(
      u.adv1,
      "select * from produtividade_usuario($1)",
      [u.adv1],
    );
    expect(a1).toMatchObject({ mes_unicos: 1, mes_atos: 1, mes_devolvidos: 1 }); // o julgamento do adv1 foi devolvido
    expect(Number(a1!["taxa_devolucao"])).toBe(1);
    const [a2] = await sql<Record<string, number | string>>(
      u.adv2,
      "select * from produtividade_usuario($1)",
      [u.adv2],
    );
    expect(a2).toMatchObject({
      mes_unicos: 0,
      mes_atos: 1,
      mes_rejulgamentos: 1,
      mes_devolvidos: 0,
    });
    const s = await sql<{ realizado: number; atos: number }>(
      u.adv1,
      "select * from serie_produtividade('cronotacografo','dia', hoje(), hoje())",
    );
    expect(s[0]).toMatchObject({ realizado: 1, atos: 2 }); // dois atos, um processo
  });

  it("o grupo é o da época: remapear a espécie não reescreve o passado; sem mapeamento cai em 'Sem grupo'", async () => {
    const p2 = await mk("BO");
    await sql(u.adv1, J, [p2]);
    expect((await painel(u.adv1, null, ""))["realizado_mes"]).toBe(1); // BO ainda sem grupo
    await falha(u.adv1, "select definir_grupo_especie('BO','qualidade')", [], /Permissão negada/);
    await falha(u.ges, "select definir_grupo_especie('BO','nao_existe')", [], /Grupo inexistente/);
    await sql(u.ges, "select definir_grupo_especie('bo','qualidade')");
    const p3 = await mk("BO");
    await sql(u.adv1, J, [p3]);
    expect((await painel(u.adv1, null, "qualidade"))["realizado_mes"]).toBe(1);
    expect((await painel(u.adv1, null, ""))["realizado_mes"]).toBe(1); // o julgamento antigo continua "sem grupo"
    const g = await sql<{ grupo: string | null }>(
      null,
      "select grupo from historico_produtividade where processo_id = $1",
      [p2],
    );
    expect(g[0]!.grupo).toBeNull();
  });

  it("metas iniciais; vigência só para frente; períodos encerrados não mudam", async () => {
    const m = await painel(u.adv1, null, "cronotacografo");
    expect([m["meta_semanal"], m["meta_mensal"]]).toEqual([100, 225]);
    const todas = await sql<{ grupo: string; meta_semanal: number; meta_mensal: number }>(
      u.adv1,
      "select grupo, meta_semanal, meta_mensal from painel_metas() where grupo <> ''",
    );
    expect(
      Object.fromEntries(todas.map((t) => [t.grupo, [t.meta_mensal, t.meta_semanal]])),
    ).toMatchObject({
      instrumentos: [90, 23],
      cronotacografo: [225, 100],
      qualidade: [45, 12],
      pre_medidos: [110, 28],
      diversos: [14, 4],
    });
    await falha(
      u.adv1,
      "select definir_meta_grupo('qualidade', 50, 13, hoje() + 1)",
      [],
      /Permissão negada/,
    );
    await falha(
      u.cca,
      "select definir_meta_grupo('qualidade', 50, 13, hoje() + 1)",
      [],
      /Permissão negada/,
    );
    await falha(
      u.ges,
      "select definir_meta_grupo('qualidade', 50, 13, hoje() - 1)",
      [],
      /não pode ser anterior a hoje/,
    ); // sem retroatividade
    await falha(
      u.ges,
      "select definir_meta_grupo('qualidade', -1, 13, hoje() + 1)",
      [],
      /inteiras/,
    );
    await falha(
      u.ges,
      "select definir_meta_grupo('outro', 50, 13, hoje() + 1)",
      [],
      /Grupo inexistente/,
    );
    await sql(u.ges, "select definir_meta_grupo('cronotacografo', 300, 110, hoje() + 40)");
    await sql(u.adm, "select definir_meta_grupo('instrumentos', 95, 24, hoje() + 40)"); // o administrador também configura
    await falha(
      u.ges,
      "select definir_meta_grupo('cronotacografo', 310, 115, hoje() + 40)",
      [],
      /Já existe/,
    );
    expect((await painel(u.adv1, null, "cronotacografo"))["meta_mensal"]).toBe(225); // período atual segue com a meta vigente
    const futuro = (await sql<{ d: string }>(null, "select (hoje() + 45)::text as d"))[0]!.d;
    expect((await painel(u.adv1, futuro, "cronotacografo"))["meta_mensal"]).toBe(300); // mês futuro usa a nova
    const passado = (await sql<{ d: string }>(null, "select (hoje() - 70)::text as d"))[0]!.d;
    expect((await painel(u.adv1, passado, "cronotacografo"))["meta_mensal"]).toBeNull(); // antes da 1ª vigência: sem meta
    // mudança com vigência HOJE vale para o período em curso (nunca para os encerrados)
    await sql(u.ges, "select definir_meta_grupo('qualidade', 50, 13, hoje())");
    expect((await painel(u.adv1, null, "qualidade"))["meta_mensal"]).toBe(50);
    await expect(pool().query("update metas_grupo set meta_mensal = 1")).rejects.toThrow(
      /não podem ser editados/,
    );
  });

  it("meta semanal acima da proporção mensal (Cronotacógrafo): resultado ultrapassa a meta e nada é limitado", async () => {
    const antes = await painel(u.adv1, null, "cronotacografo");
    await sql(
      null,
      `with p as (insert into processos (numero, especie, setor_atual, situacao)
                                select '52627.'||lpad((900000+g)::text,6,'0')||'/2026-01','CT','JURIDICO','julgado' from generate_series(1,120) g returning id),
                          e as (insert into eventos (processo_id, tipo, usuario_id) select id,'JULGADO',$1 from p returning id, processo_id)
                     insert into historico_produtividade (evento_id, processo_id, usuario_id, especie, grupo, decisao, primeiro_julgamento, rejulgamento, data_local, semana_inicio, mes_inicio)
                     select id, processo_id, $1, 'CT','cronotacografo','arquivamento', true, false, hoje(), inicio_semana(hoje()), inicio_mes(hoje()) from e`,
      [u.adv1],
    );
    const depois = await painel(u.adv1, null, "cronotacografo");
    expect(Number(depois["realizado_semana"]) - Number(antes["realizado_semana"])).toBe(120);
    expect(Number(depois["realizado_semana"])).toBeGreaterThan(Number(depois["meta_semanal"])); // 120+ de 100: meta superada
    // ainda é possível julgar com a meta já atingida
    await sql(u.adv1, J, [await mk("CT")]);
    expect(Number((await painel(u.adv1, null, "cronotacografo"))["realizado_semana"])).toBe(
      Number(depois["realizado_semana"]) + 1,
    );
  });

  it("virada de semana (domingo → segunda) e de mês (30/11 → 01/12), semana de segunda a domingo", async () => {
    // 30/11/2025 é domingo; 01/12/2025 é segunda: dupla fronteira
    for (const d of ["2025-11-24", "2025-11-30", "2025-12-01", "2025-12-02"])
      await hist(d, "diversos");
    const dom = await painel(u.adv1, "2025-11-30", "diversos");
    expect([
      dom["semana_inicio"],
      dom["semana_fim"],
      dom["realizado_semana"],
      dom["mes_inicio"],
      dom["mes_fim"],
      dom["realizado_mes"],
    ]).toEqual(["2025-11-24", "2025-11-30", 2, "2025-11-01", "2025-11-30", 2]);
    const seg = await painel(u.adv1, "2025-12-01", "diversos");
    expect([
      seg["semana_inicio"],
      seg["semana_fim"],
      seg["realizado_semana"],
      seg["mes_inicio"],
      seg["mes_fim"],
      seg["realizado_mes"],
    ]).toEqual(["2025-12-01", "2025-12-07", 2, "2025-12-01", "2025-12-31", 2]);
    const serie = await sql<{ periodo: string; fim: string; realizado: number }>(
      u.adv1,
      "select * from serie_produtividade('diversos','semana','2025-11-24','2025-12-07')",
    );
    expect(serie.map((s) => [s.periodo, s.fim, s.realizado])).toEqual([
      ["2025-11-24", "2025-11-30", 2],
      ["2025-12-01", "2025-12-07", 2],
    ]);
    const meses = await sql<{ periodo: string; realizado: number }>(
      u.adv1,
      "select * from serie_produtividade('diversos','mes','2025-11-15','2025-12-15')",
    );
    expect(meses.map((s) => [s.periodo, s.realizado])).toEqual([
      ["2025-11-01", 2],
      ["2025-12-01", 2],
    ]);
    const dias = await sql<{ n: number }>(
      u.adv1,
      "select count(*)::int as n from serie_produtividade('diversos','dia','2025-11-28','2025-12-03')",
    );
    expect(dias[0]!.n).toBe(6);
    await falha(
      u.adv1,
      "select * from serie_produtividade('diversos','ano','2025-11-28','2025-12-03')",
      [],
      /Granularidade inválida/,
    );
    await falha(
      u.adv1,
      "select * from serie_produtividade('diversos','dia','2020-01-01','2025-12-03')",
      [],
      /longo demais/,
    );
  });

  it("privacidade no banco: cada advogado vê só a si; equipe só a gestão; coletivo para o Jurídico", async () => {
    await falha(u.adv1, "select * from produtividade_usuario($1)", [u.adv2], /Permissão negada/);
    await falha(u.adv2, "select * from produtividade_usuario($1)", [u.adv1], /Permissão negada/);
    await sql(u.adv1, "select * from produtividade_usuario($1)", [u.adv1]);
    await sql(u.ges, "select * from produtividade_usuario($1)", [u.adv2]); // gestão vê qualquer um
    for (const q of ["jur", "hom", "adm", "cca"] as Quem[])
      await falha(u[q], "select * from produtividade_usuario($1)", [u.adv1], /Permissão negada/);
    for (const q of ["adv1", "adv2", "jur", "hom", "adm", "cca"] as Quem[])
      await falha(u[q], "select * from produtividade_equipe()", [], /Permissão negada/);
    const eq = await sql<{ usuario_id: string; mes_unicos: number }>(
      u.ges,
      "select * from produtividade_equipe()",
    );
    expect(eq.map((e) => e.usuario_id).sort()).toEqual([u.adv1, u.adv2].sort());
    expect(eq.find((e) => e.usuario_id === u.adv2)!.mes_unicos).toBe(0);
    // resultados coletivos: todos do Jurídico; CCA e usuário sem perfil, não
    for (const q of ["adv1", "adv2", "jur", "hom", "ges", "adm"] as Quem[])
      await sql(u[q], "select * from painel_metas()");
    await falha(u.cca, "select * from painel_metas()", [], /Permissão negada/);
    await falha(
      u.cca,
      "select * from serie_produtividade(null,'dia',hoje(),hoje())",
      [],
      /Permissão negada/,
    );
    await expect(sql(null, "select * from painel_metas()")).rejects.toThrow(/Permissão negada/);
  });

  it("parâmetro que marca as metas como informativas (piloto)", async () => {
    expect(
      (
        await sql<{ valor: string }>(
          null,
          "select valor from parametros where chave = 'metas_informativas'",
        )
      )[0]!.valor,
    ).toBe("true");
    await falha(
      u.ges,
      "select definir_parametro('metas_informativas','false')",
      [],
      /Permissão negada/,
    );
    await falha(
      u.adm,
      "select definir_parametro('metas_informativas','talvez')",
      [],
      /true ou false/,
    );
    await sql(u.adm, "select definir_parametro('metas_informativas','false')");
    await sql(u.adm, "select definir_parametro('metas_informativas','true')");
  });
});
