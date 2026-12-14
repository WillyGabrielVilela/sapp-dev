// Homologação / assinatura em lote ("em cascata"). Cada processo roda dentro de um SAVEPOINT: o que não puder
// avançar (ex.: o homologador julgou aquele processo) é relatado e os demais seguem. As regras continuam sendo
// as das funções SQL, aplicadas uma a uma.
import { comUsuario, traduzirErroBanco } from "./db.server";
import type { ResultadoLote } from "@/lib/tipos";

export async function executarLote(
  usuarioId: string,
  ids: string[],
  fn: "homologar_processo" | "enviar_recobranca" | "encaminhar_divida_ativa",
  obs: string,
  data?: string,
): Promise<ResultadoLote> {
  const unicos = [...new Set(ids)];
  return comUsuario(usuarioId, async (c) => {
    let feitos = 0;
    const falhas: ResultadoLote["falhas"] = [];
    for (const [i, id] of unicos.entries()) {
      await c.query(`savepoint lote_${i}`);
      try {
        if (fn === "homologar_processo")
          await c.query("select homologar_processo($1, $2, $3::date)", [id, obs, data ?? null]);
        else await c.query(`select ${fn}($1, $2)`, [id, obs]);
        await c.query(`release savepoint lote_${i}`);
        feitos++;
      } catch (e) {
        await c.query(`rollback to savepoint lote_${i}`);
        const numero =
          (await c.query<{ numero: string }>("select numero from processos where id = $1", [id]))
            .rows[0]?.numero ?? id;
        falhas.push({ numero, motivo: traduzirErroBanco(e).message });
      }
    }
    return { feitos, falhas };
  });
}

/** Registra códigos de rastreio de uma lista dos Correios; cada linha ("processo;código") roda num SAVEPOINT. */
export async function registrarCodigosEmLote(
  usuarioId: string,
  listaId: string,
  linhas: { numero: string; codigo: string }[],
): Promise<ResultadoLote> {
  return comUsuario(usuarioId, async (c) => {
    let feitos = 0;
    const falhas: ResultadoLote["falhas"] = [];
    for (const [i, l] of linhas.entries()) {
      await c.query(`savepoint cod_${i}`);
      try {
        const { rows } = await c.query<{ id: string }>(
          "select n.id from notificacoes n join processos p on p.id = n.processo_id where n.lista_id = $1 and p.numero = $2",
          [listaId, l.numero.trim()],
        );
        if (!rows[0]) throw new Error("Processo não está nesta lista");
        await c.query("select registrar_codigo_rastreio($1, $2)", [rows[0].id, l.codigo]);
        await c.query(`release savepoint cod_${i}`);
        feitos++;
      } catch (e) {
        await c.query(`rollback to savepoint cod_${i}`);
        falhas.push({
          numero: l.numero.trim() || `linha ${i + 1}`,
          motivo: traduzirErroBanco(e).message,
        });
      }
    }
    return { feitos, falhas };
  });
}
