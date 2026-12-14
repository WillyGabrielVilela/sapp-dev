import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useSessao } from "@/lib/auth";
import { minhaProdutividadeFn, painelMetasFn } from "@/lib/produtividade.functions";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { EvolucaoChart } from "@/components/produtividade/EvolucaoChart";
import { PainelMetas } from "@/components/produtividade/PainelMetas";

export const Route = createFileRoute("/_authenticated/produtividade")({
  head: () => ({
    meta: [
      { title: "Produtividade | SAPP" },
      {
        name: "description",
        content: "Metas coletivas do Jurídico e a sua produtividade (privada).",
      },
    ],
  }),
  component: Produtividade,
});

function Caixa({
  titulo,
  valor,
  sub,
}: {
  titulo: string;
  valor: string | number;
  sub?: string | undefined;
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{titulo}</div>
      <div className="text-2xl font-semibold">{valor}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Produtividade() {
  const { data: sessao } = useSessao();
  const habilitado = sessao?.tem("advogado", "homologador", "juridico", "gestao") ?? false;
  const souAdvogado = sessao?.tem("advogado") ?? false;
  const {
    data: painel,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["painel-metas"],
    enabled: habilitado,
    queryFn: () => painelMetasFn({ data: {} }),
  });
  const { data: eu } = useQuery({
    queryKey: ["minha-produtividade"],
    enabled: souAdvogado,
    queryFn: () => minhaProdutividadeFn({ data: {} }),
  });
  const grupos = (painel?.linhas ?? [])
    .filter((l) => l.grupo !== "")
    .map((l) => ({ codigo: l.grupo, nome: l.nome, ordem: l.ordem }));
  if (!sessao) return null;
  if (!habilitado) return <SemPermissao />;
  const taxa = eu?.taxa_devolucao == null ? "—" : `${Math.round(eu.taxa_devolucao * 100)}%`;
  return (
    <>
      <Cabecalho
        titulo="Produtividade"
        sub="Metas coletivas do Jurídico e, se você é advogado, o seu desempenho — que só você (e a gestão) enxerga."
      />
      <div className="space-y-8">
        {souAdvogado && eu && (
          <section aria-label="Minha produtividade" className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <Lock className="size-4 text-muted-foreground" /> Minha produtividade{" "}
              <span className="text-xs font-normal text-muted-foreground">(privada)</span>
            </h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Caixa
                titulo="Julgados hoje"
                valor={eu.hoje_unicos}
                sub={
                  eu.hoje_atos !== eu.hoje_unicos
                    ? `${eu.hoje_atos} atos (com rejulgamentos)`
                    : undefined
                }
              />
              <Caixa titulo="Julgados na semana" valor={eu.semana_unicos} />
              <Caixa
                titulo="Julgados no mês"
                valor={eu.mes_unicos}
                sub={`${eu.dias_com_julgamento_mes} dia(s) com julgamento`}
              />
              <Caixa
                titulo="Devolvidos pela homologação (mês)"
                valor={eu.mes_devolvidos}
                sub={`taxa ${taxa} dos seus atos`}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Cada processo conta uma vez. Rejulgamentos ({eu.mes_rejulgamentos} no mês) aparecem à
              parte e não aumentam a meta. Devolução não é falta: indica onde revisar. Metas
              individuais ainda não foram definidas — durante o piloto só acompanhamos o que é
              realizado.
            </p>
          </section>
        )}
        {error ? (
          <p role="alert" className="text-destructive">
            Não foi possível carregar as metas.
          </p>
        ) : isLoading || !painel ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : (
          <>
            <PainelMetas linhas={painel.linhas} informativas={painel.informativas} />
            <EvolucaoChart grupos={grupos} />
          </>
        )}
      </div>
    </>
  );
}
