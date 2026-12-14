import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useSessao } from "@/lib/auth";
import { listarClassificacaoGruFn } from "@/lib/classificacao.functions";
import { baixarCsv, gerarCsv } from "@/lib/csv";
import { COLUNAS_GRU } from "@/lib/csv-colunas";
import { formatarDocumento } from "@/lib/documento";
import { dataBR } from "@/lib/rotulos";
import type { LinhaGru } from "@/lib/tipos";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { brl } from "@/components/juridico/AcoesJulgamento";
import { PagamentoDialog } from "@/components/juridico/ClassificacaoDialogs";
import { hojeISO } from "@/components/juridico/ResultadoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/divida-ativa")({
  head: () => ({
    meta: [
      { title: "Dívida ativa | SAPP" },
      {
        name: "description",
        content: "Processos encaminhados à dívida ativa depois da recobrança.",
      },
    ],
  }),
  component: DividaAtiva,
});

const atraso = (v: string) => Math.floor((Date.parse(hojeISO()) - Date.parse(v)) / 86400000);
const exportarCsv = (linhas: LinhaGru[]) =>
  baixarCsv(
    "divida-ativa",
    gerarCsv(
      [
        ...COLUNAS_GRU.slice(0, 7),
        { titulo: "Dias em atraso", valor: (l: LinhaGru) => atraso(l.vencimento) },
      ],
      linhas,
    ),
  );

function DividaAtiva() {
  const { data: sessao } = useSessao();
  const habilitado = sessao?.tem("advogado", "gestao") ?? false;
  const { data: todas = [], isLoading } = useQuery({
    queryKey: ["classificacao-gru"],
    enabled: habilitado,
    queryFn: () => listarClassificacaoGruFn(),
  });
  const [busca, setBusca] = useState("");
  const [pagar, setPagar] = useState<LinhaGru | null>(null);
  if (!sessao) return null;
  if (!habilitado) return <SemPermissao />;
  const t = busca.trim().toLocaleLowerCase("pt-BR");
  const linhas = todas
    .filter((l) => l.situacao === "divida_ativa")
    .filter(
      (l) =>
        !t ||
        l.numero.includes(t) ||
        (l.numero_ai ?? "").includes(t) ||
        l.numero_gru.toLowerCase().includes(t) ||
        (l.proprietario ?? "").toLocaleLowerCase("pt-BR").includes(t),
    );
  const total = linhas.reduce((s, l) => s + Number(l.valor), 0);
  return (
    <>
      <div className="print:hidden">
        <Cabecalho titulo="Dívida ativa" sub={`${linhas.length} processo(s) · total ${brl(total)}`}>
          <Button variant="outline" onClick={() => exportarCsv(linhas)} disabled={!linhas.length}>
            <Download /> Exportar CSV
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer /> Imprimir
          </Button>
        </Cabecalho>
        <Input
          className="mb-4 max-w-xl"
          aria-label="Buscar"
          placeholder="Buscar por processo, AI, GRU ou autuado"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      <div className="mb-2 hidden print:block">
        <div className="text-base font-bold">IPEM-PE · Dívida ativa · {dataBR(hojeISO())}</div>
      </div>
      {isLoading ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : !linhas.length ? (
        <p className="border-t py-4 text-sm text-muted-foreground">Nenhum processo na listagem.</p>
      ) : (
        <div className="tabela-rolavel rounded-md border">
          <table className="w-full text-left text-sm print:text-xs">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="p-3">Processo</th>
                <th className="p-3">AI</th>
                <th className="p-3">Autuado</th>
                <th className="p-3">CPF/CNPJ</th>
                <th className="p-3">GRU</th>
                <th className="p-3">Vencimento</th>
                <th className="p-3">Atraso</th>
                <th className="p-3">Valor</th>
                <th className="p-3 print:hidden" />
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.processo_id} className="border-t">
                  <td className="p-3">
                    <Link
                      to="/processos/$id"
                      params={{ id: l.processo_id }}
                      search={{ area: "juridico" }}
                      className="num-processo whitespace-nowrap text-primary hover:underline print:text-black print:no-underline"
                    >
                      {l.numero}
                    </Link>
                  </td>
                  <td className="p-3">{l.numero_ai ?? "—"}</td>
                  <td className="p-3">{l.proprietario ?? "—"}</td>
                  <td className="whitespace-nowrap p-3">
                    {formatarDocumento(l.documento_autuado)}
                  </td>
                  <td className="p-3">{l.numero_gru}</td>
                  <td className="whitespace-nowrap p-3">{dataBR(l.vencimento)}</td>
                  <td className="whitespace-nowrap p-3">{atraso(l.vencimento)} d</td>
                  <td className="whitespace-nowrap p-3">{brl(l.valor)}</td>
                  <td className="p-3 print:hidden">
                    {sessao.tem("advogado") && (
                      <Button size="sm" variant="outline" onClick={() => setPagar(l)}>
                        Registrar pagamento
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pagar && (
        <PagamentoDialog
          alvo={{
            processoId: pagar.processo_id,
            numero: pagar.numero,
            valor: pagar.valor,
            valorComDesconto: pagar.valor_com_desconto,
          }}
          fechar={() => setPagar(null)}
        />
      )}
    </>
  );
}
