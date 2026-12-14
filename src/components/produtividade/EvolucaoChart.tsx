import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BotaoCsv } from "@/components/BotaoCsv";
import { hojeISO } from "@/components/juridico/ResultadoDialog";
import { serieProdutividadeFn } from "@/lib/produtividade.functions";
import { intervaloSerie, rotuloPeriodo } from "@/lib/metas-calculo";
import type { Coluna } from "@/lib/csv";
import type { GrupoMeta, PontoSerie } from "@/lib/tipos";

type Gran = "dia" | "semana" | "mes";
const VISOES: { valor: Gran; rotulo: string }[] = [
  { valor: "dia", rotulo: "Dias do mês" },
  { valor: "semana", rotulo: "Últimas 12 semanas" },
  { valor: "mes", rotulo: "Últimos 12 meses" },
];

/** Evolução: julgados (barras) × meta (linha), por grupo e período. A meta é a vigente em cada período. */
export function EvolucaoChart({ grupos }: { grupos: GrupoMeta[] }) {
  const [gran, setGran] = useState<Gran>("semana");
  const [grupo, setGrupo] = useState<string>("__todos__");
  const { desde, ate } = intervaloSerie(gran, hojeISO());
  const {
    data = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["serie-produtividade", grupo, gran, desde, ate],
    queryFn: () =>
      serieProdutividadeFn({
        data: {
          grupo: grupo === "__todos__" ? null : grupo === "__sem__" ? "" : grupo,
          gran,
          desde,
          ate,
        },
      }),
  });
  const pontos = data.map((p) => ({ ...p, rotulo: rotuloPeriodo(gran, p.periodo, p.fim) }));
  const colunas: Coluna<PontoSerie>[] = [
    { titulo: "Período", valor: (p) => rotuloPeriodo(gran, p.periodo, p.fim) },
    { titulo: "Início", valor: (p) => p.periodo },
    { titulo: "Fim", valor: (p) => p.fim },
    { titulo: "Processos julgados (únicos)", valor: (p) => p.realizado },
    { titulo: "Atos de julgamento", valor: (p) => p.atos },
    { titulo: "Rejulgamentos", valor: (p) => p.rejulgamentos },
    { titulo: "Meta", valor: (p) => p.meta },
  ];
  const temMeta = gran !== "dia" && data.some((p) => p.meta != null);
  return (
    <section
      aria-label="Evolução da produtividade"
      className="space-y-3 rounded-lg border bg-card p-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-semibold">Evolução: julgados × meta</h2>
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label className="grid gap-1">
            Espécie / grupo
            <select
              className="h-9 rounded border bg-background px-2"
              value={grupo}
              onChange={(e) => setGrupo(e.target.value)}
            >
              <option value="__todos__">Todos</option>
              {grupos.map((g) => (
                <option key={g.codigo} value={g.codigo}>
                  {g.nome}
                </option>
              ))}
              <option value="__sem__">Sem grupo</option>
            </select>
          </label>
          <label className="grid gap-1">
            Período
            <select
              className="h-9 rounded border bg-background px-2"
              value={gran}
              onChange={(e) => setGran(e.target.value as Gran)}
            >
              {VISOES.map((v) => (
                <option key={v.valor} value={v.valor}>
                  {v.rotulo}
                </option>
              ))}
            </select>
          </label>
          <BotaoCsv nome={`evolucao-${gran}`} colunas={colunas} linhas={data} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar o gráfico.
        </p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <div
          className="h-72 w-full"
          role="img"
          aria-label="Gráfico de processos julgados por período em comparação com a meta"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={pontos} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="realizado"
                name="Processos julgados"
                fill="var(--color-primary)"
                radius={[3, 3, 0, 0]}
              />
              {temMeta && (
                <Line
                  dataKey="meta"
                  name="Meta"
                  type="stepAfter"
                  stroke="var(--color-destructive)"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Conta cada processo uma vez (primeiro julgamento).{" "}
        {gran === "dia"
          ? "Metas diárias individuais ainda não existem; por dia só se mostra o realizado."
          : "Períodos anteriores à primeira meta cadastrada aparecem sem meta."}
      </p>
    </section>
  );
}
