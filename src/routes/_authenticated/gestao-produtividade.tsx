import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useSessao } from "@/lib/auth";
import {
  configProdutividadeFn,
  definirGrupoEspecieFn,
  definirMetaGrupoFn,
  equipeProdutividadeFn,
  painelMetasFn,
} from "@/lib/produtividade.functions";
import { dataBR, erroMsg } from "@/lib/rotulos";
import type { Coluna } from "@/lib/csv";
import type { ConfigProdutividade, ProdutividadeEquipeLinha } from "@/lib/tipos";
import { BotaoCsv } from "@/components/BotaoCsv";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { hojeISO } from "@/components/juridico/ResultadoDialog";
import { EvolucaoChart } from "@/components/produtividade/EvolucaoChart";
import { PainelMetas } from "@/components/produtividade/PainelMetas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/gestao-produtividade")({
  head: () => ({
    meta: [
      { title: "Gestão de produtividade | SAPP" },
      {
        name: "description",
        content: "Metas, equipe e configuração da produtividade do Jurídico.",
      },
    ],
  }),
  component: GestaoProdutividade,
});

const pct = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)}%`);
const COLUNAS_EQUIPE: Coluna<ProdutividadeEquipeLinha>[] = [
  { titulo: "Advogado", valor: (l) => l.nome },
  { titulo: "Julgados hoje", valor: (l) => l.hoje_unicos },
  { titulo: "Julgados na semana", valor: (l) => l.semana_unicos },
  { titulo: "Julgados no mês (únicos)", valor: (l) => l.mes_unicos },
  { titulo: "Atos de julgamento no mês", valor: (l) => l.mes_atos },
  { titulo: "Rejulgamentos no mês", valor: (l) => l.mes_rejulgamentos },
  { titulo: "Devolvidos no mês", valor: (l) => l.mes_devolvidos },
  { titulo: "Taxa de devolução", valor: (l) => pct(l.taxa_devolucao) },
  { titulo: "Dias com julgamento no mês", valor: (l) => l.dias_com_julgamento_mes },
];

function GestaoProdutividade() {
  const { data: sessao } = useSessao();
  const gestao = sessao?.tem("gestao") ?? false;
  const habilitado = sessao?.tem("gestao", "admin") ?? false;
  const { data: painel } = useQuery({
    queryKey: ["painel-metas"],
    enabled: habilitado,
    queryFn: () => painelMetasFn({ data: {} }),
  });
  const { data: equipe = [] } = useQuery({
    queryKey: ["equipe-produtividade"],
    enabled: gestao,
    queryFn: () => equipeProdutividadeFn({ data: {} }),
  });
  const { data: config } = useQuery({
    queryKey: ["config-produtividade"],
    enabled: habilitado,
    queryFn: () => configProdutividadeFn(),
  });
  if (!sessao) return null;
  if (!habilitado) return <SemPermissao />;
  const grupos = config?.grupos ?? [];
  return (
    <>
      <Cabecalho
        titulo="Gestão de produtividade"
        sub="Acompanhamento da equipe, metas por espécie e configuração. Dados individuais só para a gestão."
      />
      <div className="space-y-8">
        {painel && <PainelMetas linhas={painel.linhas} informativas={painel.informativas} />}
        <EvolucaoChart grupos={grupos} />
        {gestao && (
          <section aria-label="Equipe" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Equipe (mês corrente)</h2>
              <BotaoCsv nome="produtividade-equipe" colunas={COLUNAS_EQUIPE} linhas={equipe} />
            </div>
            {!equipe.length ? (
              <p className="border-t py-4 text-sm text-muted-foreground">
                Nenhum advogado com perfil ou julgamento registrado.
              </p>
            ) : (
              <div className="tabela-rolavel rounded-md border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="p-3">Advogado</th>
                      <th className="p-3">Hoje</th>
                      <th className="p-3">Semana</th>
                      <th className="p-3">Mês</th>
                      <th className="p-3">Atos</th>
                      <th className="p-3">Rejulg.</th>
                      <th className="p-3">Devolvidos</th>
                      <th className="p-3">Taxa</th>
                      <th className="p-3">Dias</th>
                    </tr>
                  </thead>
                  <tbody>
                    {equipe.map((l) => (
                      <tr key={l.usuario_id} className="border-t">
                        <td className="p-3 font-medium">{l.nome}</td>
                        <td className="p-3">{l.hoje_unicos}</td>
                        <td className="p-3">{l.semana_unicos}</td>
                        <td className="p-3">{l.mes_unicos}</td>
                        <td className="p-3">{l.mes_atos}</td>
                        <td className="p-3">{l.mes_rejulgamentos}</td>
                        <td className="p-3">{l.mes_devolvidos}</td>
                        <td className="p-3">{pct(l.taxa_devolucao) || "—"}</td>
                        <td className="p-3">{l.dias_com_julgamento_mes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Uso gerencial para distribuir a carga e apoiar a equipe; não para penalizar. "Taxa" =
              julgamentos do mês devolvidos pela homologação ÷ atos do mês.
            </p>
          </section>
        )}
        {config && <ConfigMetas config={config} />}
      </div>
    </>
  );
}

function ConfigMetas({ config }: { config: ConfigProdutividade }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<
    Record<string, { mensal: string; semanal: string; desde: string }>
  >({});
  const vigente = (g: string) =>
    config.metas.find((m) => m.grupo === g && m.vigente_desde <= hojeISO());
  const campo = (g: string) =>
    form[g] ?? {
      mensal: String(vigente(g)?.meta_mensal ?? ""),
      semanal: String(vigente(g)?.meta_semanal ?? ""),
      desde: hojeISO(),
    };
  const atualizar = () => qc.invalidateQueries();
  const salvarMeta = useMutation({
    mutationFn: (g: string) => {
      const c = campo(g);
      return definirMetaGrupoFn({
        data: {
          grupo: g,
          metaMensal: Number(c.mensal),
          metaSemanal: Number(c.semanal),
          vigenteDesde: c.desde,
        },
      });
    },
    onSuccess: async () => {
      toast.success("Meta registrada");
      setForm({});
      await atualizar();
    },
    onError: (e) => toast.error(erroMsg(e)),
  });
  const mapear = useMutation({
    mutationFn: ({ especie, grupo }: { especie: string; grupo: string | null }) =>
      definirGrupoEspecieFn({ data: { especie, grupo } }),
    onSuccess: atualizar,
    onError: (e) => toast.error(erroMsg(e)),
  });
  const mapa = new Map(config.mapeamento.map((m) => [m.especie, m.grupo]));
  const todasEspecies = [
    ...new Set([...config.especies, ...config.mapeamento.map((m) => m.especie)]),
  ].sort();
  return (
    <section aria-label="Configuração" className="space-y-6">
      <div>
        <h2 className="mb-1 font-semibold">Metas por grupo</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          A nova meta vale <strong>a partir da data de vigência</strong> (hoje ou depois) e{" "}
          <strong>nunca altera períodos já encerrados</strong>. Uma mudança com vigência dentro da
          semana/mês em curso vale para o período inteiro.
        </p>
        <div className="space-y-2">
          {config.grupos.map((g) => {
            const c = campo(g.codigo);
            const set = (k: "mensal" | "semanal" | "desde", v: string) =>
              setForm({ ...form, [g.codigo]: { ...c, [k]: v } });
            const historico = config.metas.filter((m) => m.grupo === g.codigo);
            return (
              <div key={g.codigo} className="rounded-lg border bg-card p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-44 font-medium">{g.nome}</div>
                  <label className="grid gap-1 text-xs">
                    Meta mensal
                    <Input
                      className="h-9 w-24"
                      inputMode="numeric"
                      value={c.mensal}
                      onChange={(e) => set("mensal", e.target.value.replace(/\D/g, ""))}
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    Meta semanal
                    <Input
                      className="h-9 w-24"
                      inputMode="numeric"
                      value={c.semanal}
                      onChange={(e) => set("semanal", e.target.value.replace(/\D/g, ""))}
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    Vigente desde
                    <Input
                      className="h-9"
                      type="date"
                      min={hojeISO()}
                      value={c.desde}
                      onChange={(e) => set("desde", e.target.value)}
                    />
                  </label>
                  <Button
                    size="sm"
                    disabled={salvarMeta.isPending || c.mensal === "" || c.semanal === ""}
                    onClick={() => salvarMeta.mutate(g.codigo)}
                  >
                    Registrar nova meta
                  </Button>
                </div>
                <details className="mt-2 text-xs text-muted-foreground">
                  <summary className="cursor-pointer">
                    Histórico de metas ({historico.length})
                  </summary>
                  <ul className="mt-1 space-y-0.5">
                    {historico.map((m) => (
                      <li key={m.id}>
                        desde {dataBR(m.vigente_desde)}: {m.meta_mensal}/mês · {m.meta_semanal}
                        /semana
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <h2 className="mb-1 font-semibold">Espécies de cada grupo</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Define em qual meta cada espécie é contada. Vale para os próximos julgamentos; o que já
          foi julgado mantém o grupo da época. Espécie sem grupo aparece em “Sem grupo”.
        </p>
        <div className="tabela-rolavel rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="p-3">Espécie</th>
                <th className="p-3">Grupo da meta</th>
              </tr>
            </thead>
            <tbody>
              {todasEspecies.map((e) => (
                <tr key={e} className="border-t">
                  <td className="p-3 font-medium">{e}</td>
                  <td className="p-3">
                    <select
                      aria-label={`Grupo da espécie ${e}`}
                      className="h-9 rounded border bg-background px-2"
                      disabled={mapear.isPending}
                      value={mapa.get(e) ?? ""}
                      onChange={(ev) =>
                        mapear.mutate({ especie: e, grupo: ev.target.value || null })
                      }
                    >
                      <option value="">Sem grupo</option>
                      {config.grupos.map((g) => (
                        <option key={g.codigo} value={g.codigo}>
                          {g.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
