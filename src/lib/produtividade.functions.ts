import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exigirSessao } from "@/lib/auth-middleware";
import type {
  ConfigProdutividade,
  PainelMetasLinha,
  PontoSerie,
  ProdutividadeEquipeLinha,
  ProdutividadeUsuario,
} from "@/lib/tipos";

const DATA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const num = (v: unknown) => (v == null ? null : Number(v));
const paraUsuario = (r: Record<string, unknown>): ProdutividadeUsuario => ({
  hoje_unicos: Number(r["hoje_unicos"]),
  hoje_atos: Number(r["hoje_atos"]),
  semana_unicos: Number(r["semana_unicos"]),
  mes_unicos: Number(r["mes_unicos"]),
  mes_atos: Number(r["mes_atos"]),
  mes_rejulgamentos: Number(r["mes_rejulgamentos"]),
  mes_devolvidos: Number(r["mes_devolvidos"]),
  taxa_devolucao: num(r["taxa_devolucao"]),
  dias_com_julgamento_mes: Number(r["dias_com_julgamento_mes"]),
});

/** Resultados COLETIVOS (meta × realizado, semana e mês): visíveis a todo o Jurídico. A permissão é conferida no banco. */
export const painelMetasFn = createServerFn({ method: "GET" })
  .middleware([exigirSessao])
  .inputValidator(z.object({ ref: DATA.optional() }))
  .handler(
    async ({ context, data }): Promise<{ linhas: PainelMetasLinha[]; informativas: boolean }> => {
      const { comUsuario } = await import("@/server/db.server");
      return comUsuario(context.sessao.id, async (c) => {
        const linhas = (
          await c.query<PainelMetasLinha>("select * from painel_metas($1::date)", [
            data.ref ?? null,
          ])
        ).rows;
        const inf = (
          await c.query<{ valor: string }>(
            "select valor from parametros where chave = 'metas_informativas'",
          )
        ).rows[0]?.valor;
        return { linhas, informativas: inf !== "false" };
      });
    },
  );

export const serieProdutividadeFn = createServerFn({ method: "GET" })
  .middleware([exigirSessao])
  .inputValidator(
    z.object({
      grupo: z.string().max(40).nullable(),
      gran: z.enum(["dia", "semana", "mes"]),
      desde: DATA,
      ate: DATA,
    }),
  )
  .handler(async ({ context, data }): Promise<PontoSerie[]> => {
    const { comUsuario } = await import("@/server/db.server");
    return comUsuario(
      context.sessao.id,
      async (c) =>
        (
          await c.query<PontoSerie>(
            "select * from serie_produtividade($1, $2, $3::date, $4::date)",
            [data.grupo, data.gran, data.desde, data.ate],
          )
        ).rows,
    );
  });

/** Produtividade PRIVADA do próprio advogado (o banco recusa consulta de outro usuário). */
export const minhaProdutividadeFn = createServerFn({ method: "GET" })
  .middleware([exigirSessao])
  .inputValidator(z.object({ ref: DATA.optional() }))
  .handler(async ({ context, data }): Promise<ProdutividadeUsuario> => {
    const { comUsuario } = await import("@/server/db.server");
    return comUsuario(context.sessao.id, async (c) =>
      paraUsuario(
        (
          await c.query("select * from produtividade_usuario($1, $2::date)", [
            context.sessao.id,
            data.ref ?? null,
          ])
        ).rows[0] ?? {},
      ),
    );
  });

/** Equipe, usuário a usuário: somente a gestão. */
export const equipeProdutividadeFn = createServerFn({ method: "GET" })
  .middleware([exigirSessao])
  .inputValidator(z.object({ ref: DATA.optional() }))
  .handler(async ({ context, data }): Promise<ProdutividadeEquipeLinha[]> => {
    const { comUsuario } = await import("@/server/db.server");
    return comUsuario(context.sessao.id, async (c) =>
      (await c.query("select * from produtividade_equipe($1::date)", [data.ref ?? null])).rows.map(
        (r) => ({
          ...paraUsuario(r),
          usuario_id: String(r["usuario_id"]),
          nome: String(r["nome"]),
        }),
      ),
    );
  });

export const configProdutividadeFn = createServerFn({ method: "GET" })
  .middleware([exigirSessao])
  .handler(async ({ context }): Promise<ConfigProdutividade> => {
    const { comUsuario } = await import("@/server/db.server");
    const { exigirPapel } = await import("@/server/guarda.server");
    exigirPapel(context.sessao, "gestao", "admin");
    return comUsuario(context.sessao.id, async (c) => ({
      grupos: (
        await c.query<ConfigProdutividade["grupos"][number]>(
          "select codigo, nome, ordem from grupos_meta where ativo order by ordem",
        )
      ).rows,
      metas: (
        await c.query<ConfigProdutividade["metas"][number]>(
          "select id, grupo, meta_mensal, meta_semanal, vigente_desde, criado_em from metas_grupo order by vigente_desde desc, grupo",
        )
      ).rows,
      mapeamento: (
        await c.query<{ especie: string; grupo: string }>(
          "select especie, grupo from grupo_especies order by especie",
        )
      ).rows,
      especies: (
        await c.query<{ codigo: string }>("select codigo from especies order by codigo")
      ).rows.map((r) => r.codigo),
    }));
  });

export const definirMetaGrupoFn = createServerFn({ method: "POST" })
  .middleware([exigirSessao])
  .inputValidator(
    z.object({
      grupo: z.string().max(40),
      metaMensal: z.number().int().min(0).max(100000),
      metaSemanal: z.number().int().min(0).max(100000),
      vigenteDesde: DATA,
    }),
  )
  .handler(async ({ context, data }) => {
    const { comUsuario } = await import("@/server/db.server");
    await comUsuario(context.sessao.id, (c) =>
      c.query("select definir_meta_grupo($1, $2, $3, $4::date)", [
        data.grupo,
        data.metaMensal,
        data.metaSemanal,
        data.vigenteDesde,
      ]),
    );
    return { ok: true as const };
  });

export const definirGrupoEspecieFn = createServerFn({ method: "POST" })
  .middleware([exigirSessao])
  .inputValidator(
    z.object({ especie: z.string().min(1).max(10), grupo: z.string().max(40).nullable() }),
  )
  .handler(async ({ context, data }) => {
    const { comUsuario } = await import("@/server/db.server");
    await comUsuario(context.sessao.id, (c) =>
      c.query("select definir_grupo_especie($1, $2)", [data.especie, data.grupo]),
    );
    return { ok: true as const };
  });
