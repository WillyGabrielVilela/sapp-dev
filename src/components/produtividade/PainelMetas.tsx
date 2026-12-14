import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BotaoCsv } from "@/components/BotaoCsv";
import type { Coluna } from "@/lib/csv";
import { percentual, rotuloMes, rotuloSemana, saldo } from "@/lib/metas-calculo";
import type { PainelMetasLinha } from "@/lib/tipos";

const COLUNAS: Coluna<PainelMetasLinha>[] = [
  { titulo: "Grupo", valor: (l) => l.nome },
  { titulo: "Semana", valor: (l) => rotuloSemana(l.semana_inicio, l.semana_fim) },
  { titulo: "Meta semanal", valor: (l) => l.meta_semanal },
  { titulo: "Julgados na semana", valor: (l) => l.realizado_semana },
  { titulo: "% semana", valor: (l) => percentual(l.realizado_semana, l.meta_semanal) },
  { titulo: "Mês", valor: (l) => rotuloMes(l.mes_inicio) },
  { titulo: "Meta mensal", valor: (l) => l.meta_mensal },
  { titulo: "Julgados no mês", valor: (l) => l.realizado_mes },
  { titulo: "% mês", valor: (l) => percentual(l.realizado_mes, l.meta_mensal) },
  { titulo: "Pendentes", valor: (l) => l.pendentes },
  { titulo: "Rejulgamentos no mês", valor: (l) => l.rejulgamentos_mes },
];

function Barra({
  realizado,
  meta,
  rotulo,
}: {
  realizado: number;
  meta: number | null;
  rotulo: string;
}) {
  const pct = percentual(realizado, meta);
  const s = saldo(realizado, meta);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <span>{rotulo}</span>
        <span className="font-medium text-foreground">
          {realizado}
          {meta != null ? ` / ${meta}` : ""}
          {pct != null ? ` · ${pct}%` : ""}
        </span>
      </div>
      <Progress
        value={Math.min(pct ?? 0, 100)}
        aria-label={`${rotulo}: ${realizado} de ${meta ?? "sem meta"}`}
        className={pct != null && pct >= 100 ? "bg-primary/30 [&>div]:bg-success" : ""}
      />
      <div className="text-xs text-muted-foreground">
        {s == null
          ? "Sem meta definida"
          : s.acima > 0
            ? `Meta superada em ${s.acima}`
            : s.falta === 0
              ? "Meta atingida"
              : `Faltam ${s.falta}`}
      </div>
    </div>
  );
}

/** Resultados coletivos por grupo: semana e mês lado a lado (um não implica o outro). Sem teto nos percentuais. */
export function PainelMetas({
  linhas,
  informativas,
}: {
  linhas: PainelMetasLinha[];
  informativas: boolean;
}) {
  const primeira = linhas[0];
  const comMeta = linhas.filter((l) => l.meta_mensal != null);
  const totSemMeta = comMeta.reduce((t, l) => t + (l.meta_semanal ?? 0), 0);
  const totSemReal = comMeta.reduce((t, l) => t + l.realizado_semana, 0);
  const totMesMeta = comMeta.reduce((t, l) => t + (l.meta_mensal ?? 0), 0);
  const totMesReal = comMeta.reduce((t, l) => t + l.realizado_mes, 0);
  return (
    <section aria-label="Metas coletivas do Jurídico" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Metas coletivas por espécie</h2>
          {primeira && (
            <p className="text-xs text-muted-foreground">
              Semana de {rotuloSemana(primeira.semana_inicio, primeira.semana_fim)} ·{" "}
              {rotuloMes(primeira.mes_inicio)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {informativas && (
            <Badge
              variant="secondary"
              title="Período piloto: as metas ainda não são cobradas, servem para calibrar"
            >
              Metas informativas (piloto)
            </Badge>
          )}
          <BotaoCsv nome="metas-por-especie" colunas={COLUNAS} linhas={linhas} />
        </div>
      </div>
      <div className="rounded-lg border bg-card p-4">
        <div className="mb-1 text-sm font-medium">Total do Jurídico</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Barra realizado={totSemReal} meta={comMeta.length ? totSemMeta : null} rotulo="Semana" />
          <Barra realizado={totMesReal} meta={comMeta.length ? totMesMeta : null} rotulo="Mês" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {linhas.map((l) => (
          <div key={l.grupo || "sem"} className="space-y-3 rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-medium">{l.nome}</h3>
              <span
                className="text-xs text-muted-foreground"
                title="Processos aptos aguardando julgamento"
              >
                {l.pendentes} pendente(s)
              </span>
            </div>
            <Barra realizado={l.realizado_semana} meta={l.meta_semanal} rotulo="Semana" />
            <Barra realizado={l.realizado_mes} meta={l.meta_mensal} rotulo="Mês" />
            {l.rejulgamentos_mes > 0 && (
              <p className="text-xs text-muted-foreground">
                {l.rejulgamentos_mes} rejulgamento(s) no mês (não entram na meta)
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
