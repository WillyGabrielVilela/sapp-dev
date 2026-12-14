import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useSessao } from "@/lib/auth";
import { encaminharDividaAtivaLoteFn, listarRecobrancaFn } from "@/lib/classificacao.functions";
import { COLUNAS_RECOBRANCA } from "@/lib/csv-colunas";
import { dataBR, erroMsg, MESES, SITUACAO } from "@/lib/rotulos";
import type { LinhaRecobranca, ResultadoLote } from "@/lib/tipos";
import { BotaoCsv } from "@/components/BotaoCsv";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { brl } from "@/components/juridico/AcoesJulgamento";
import {
  DividaAtivaDialog,
  PagamentoDialog,
  type AlvoGru,
} from "@/components/juridico/ClassificacaoDialogs";
import { hojeISO } from "@/components/juridico/ResultadoDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/recobranca")({
  head: () => ({
    meta: [
      { title: "Recobrança | SAPP" },
      {
        name: "description",
        content: "Repositório mensal de recobrança (jan–dez): GRUs vencidas e não pagas.",
      },
    ],
  }),
  component: Recobranca,
});

const alvoDe = (l: LinhaRecobranca): AlvoGru => ({
  processoId: l.processo_id,
  numero: l.numero,
  valor: l.valor,
  valorComDesconto: l.valor_com_desconto,
});

function Recobranca() {
  const { data: sessao } = useSessao();
  const habilitado = sessao?.tem("advogado", "gestao") ?? false;
  const [ano, setAno] = useState<number | undefined>(undefined);
  const { data, isLoading, error } = useQuery({
    queryKey: ["recobranca", ano ?? "atual"],
    enabled: habilitado,
    queryFn: () => listarRecobrancaFn({ data: ano ? { ano } : {} }),
  });
  const [mes, setMes] = useState<number | null>(null);
  const [pagar, setPagar] = useState<LinhaRecobranca | null>(null);
  const [divida, setDivida] = useState<LinhaRecobranca | null>(null);
  const [lote, setLote] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const linhas = useMemo(() => data?.linhas ?? [], [data]);
  // abre no mês corrente (ou no primeiro mês com processos)
  useEffect(() => {
    if (!data || mes !== null) return;
    const atual = new Date().getMonth() + 1;
    setMes(data.ano === new Date().getFullYear() ? atual : (linhas[0]?.mes ?? 1));
  }, [data, mes, linhas]);
  if (!sessao) return null;
  if (!habilitado) return <SemPermissao />;
  const edita = sessao.tem("advogado");
  const doMes = (m: number) => linhas.filter((l) => l.mes === m);
  const abertos = (ls: LinhaRecobranca[]) => ls.filter((l) => l.situacao === "em_recobranca");
  const mesLinhas = mes ? doMes(mes) : [];
  const mesAbertos = abertos(mesLinhas);
  const marcados = mesAbertos.filter((l) => sel.has(l.processo_id));
  const alternar = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const mudarMes = (m: number) => {
    setMes(m);
    setSel(new Set());
  };
  const hoje = new Date(`${hojeISO()}T12:00:00`);

  return (
    <>
      <Cabecalho
        titulo="Recobrança"
        sub="Repositório mês a mês: a GRU vencida e não paga entra sozinha no mês em que ficou elegível. Da recobrança o processo vai a pago ou à dívida ativa."
      >
        <label className="flex items-center gap-2 text-sm">
          Ano
          <select
            className="h-9 rounded border bg-background px-2"
            value={data?.ano ?? ""}
            onChange={(e) => {
              setAno(Number(e.target.value));
              setMes(null);
              setSel(new Set());
            }}
          >
            {(data?.anos ?? [new Date().getFullYear()]).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <BotaoCsv
          nome={`recobranca-${data?.ano ?? ""}`}
          colunas={COLUNAS_RECOBRANCA}
          linhas={linhas}
        />
      </Cabecalho>
      {error ? (
        <p role="alert" className="text-destructive">
          Não foi possível carregar.
        </p>
      ) : isLoading || !data ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {MESES.map((nome, i) => {
              const m = i + 1;
              const ls = doMes(m);
              const ab = abertos(ls);
              const futuro =
                data.ano > hoje.getFullYear() ||
                (data.ano === hoje.getFullYear() && m > hoje.getMonth() + 1);
              return (
                <button
                  key={nome}
                  type="button"
                  onClick={() => mudarMes(m)}
                  aria-pressed={mes === m}
                  className={`rounded-lg border p-3 text-left transition-colors hover:bg-muted ${mes === m ? "border-primary bg-card ring-1 ring-primary" : "bg-card"} ${futuro && !ls.length ? "opacity-50" : ""}`}
                >
                  <div className="text-sm font-semibold">{nome.slice(0, 3)}</div>
                  <div className="text-2xl font-semibold">{ls.length}</div>
                  <div className="text-xs text-muted-foreground">
                    {ab.length} em aberto · {ls.filter((l) => l.situacao === "pago").length} pagos ·{" "}
                    {ls.filter((l) => l.situacao === "divida_ativa").length} dívida ativa
                  </div>
                  <div className="text-xs font-medium">
                    {ab.length ? brl(ab.reduce((t, l) => t + Number(l.valor), 0)) : "—"}
                  </div>
                </button>
              );
            })}
          </div>

          {mes && (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">
                  {MESES[mes - 1]} de {data.ano} ({mesLinhas.length}) · em aberto:{" "}
                  {mesAbertos.length}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {edita && (
                    <Button size="sm" disabled={!marcados.length} onClick={() => setLote(true)}>
                      Encaminhar à dívida ativa{marcados.length ? ` (${marcados.length})` : ""}
                    </Button>
                  )}
                  <BotaoCsv
                    nome={`recobranca-${data.ano}-${String(mes).padStart(2, "0")}`}
                    colunas={COLUNAS_RECOBRANCA}
                    linhas={mesLinhas}
                  />
                </div>
              </div>
              {!mesLinhas.length ? (
                <p className="border-t py-4 text-sm text-muted-foreground">
                  Nenhum processo neste mês.
                </p>
              ) : (
                <div className="tabela-rolavel rounded-md border">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted text-muted-foreground">
                      <tr>
                        {edita && (
                          <th className="w-10 p-3">
                            <input
                              type="checkbox"
                              aria-label="Selecionar todos os em aberto"
                              checked={
                                mesAbertos.length > 0 && marcados.length === mesAbertos.length
                              }
                              onChange={(e) =>
                                setSel(
                                  e.target.checked
                                    ? new Set(mesAbertos.map((l) => l.processo_id))
                                    : new Set(),
                                )
                              }
                            />
                          </th>
                        )}
                        <th className="p-3">Processo</th>
                        <th className="p-3">Autuado</th>
                        <th className="p-3">GRU</th>
                        <th className="p-3">Vencimento</th>
                        <th className="p-3">Entrada</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Situação</th>
                        {edita && <th className="p-3" />}
                      </tr>
                    </thead>
                    <tbody>
                      {mesLinhas.map((l) => (
                        <tr key={l.processo_id} className="border-t">
                          {edita && (
                            <td className="p-3">
                              {l.situacao === "em_recobranca" && (
                                <input
                                  type="checkbox"
                                  aria-label={`Selecionar ${l.numero}`}
                                  checked={sel.has(l.processo_id)}
                                  onChange={() => alternar(l.processo_id)}
                                />
                              )}
                            </td>
                          )}
                          <td className="p-3">
                            <Link
                              to="/processos/$id"
                              params={{ id: l.processo_id }}
                              search={{ area: "juridico" }}
                              className="num-processo whitespace-nowrap text-primary hover:underline"
                            >
                              {l.numero}
                            </Link>
                          </td>
                          <td className="p-3">{l.proprietario ?? "—"}</td>
                          <td className="p-3">{l.numero_gru}</td>
                          <td className="whitespace-nowrap p-3">{dataBR(l.vencimento)}</td>
                          <td className="whitespace-nowrap p-3">
                            {dataBR(l.elegivel_em)}{" "}
                            <Badge variant="secondary">
                              {l.automatica ? "automática" : "manual"}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap p-3">{brl(l.valor)}</td>
                          <td className="p-3">
                            <Badge variant={l.situacao === "pago" ? "secondary" : "outline"}>
                              {SITUACAO[l.situacao]}
                            </Badge>
                          </td>
                          {edita && (
                            <td className="p-3">
                              {l.situacao === "em_recobranca" && (
                                <div className="flex flex-wrap gap-1">
                                  <Button size="sm" onClick={() => setPagar(l)}>
                                    Pago
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setDivida(l)}>
                                    Dívida ativa
                                  </Button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}
      {pagar && <PagamentoDialog alvo={alvoDe(pagar)} fechar={() => setPagar(null)} />}
      {divida && <DividaAtivaDialog alvo={alvoDe(divida)} fechar={() => setDivida(null)} />}
      {lote && (
        <LoteDividaAtiva
          linhas={marcados}
          fechar={() => {
            setLote(false);
            setSel(new Set());
          }}
        />
      )}
    </>
  );
}

function LoteDividaAtiva({ linhas, fechar }: { linhas: LinhaRecobranca[]; fechar: () => void }) {
  const qc = useQueryClient();
  const [obs, setObs] = useState("");
  const [res, setRes] = useState<ResultadoLote | null>(null);
  const executar = useMutation({
    mutationFn: () =>
      encaminharDividaAtivaLoteFn({ data: { processoIds: linhas.map((l) => l.processo_id), obs } }),
    onSuccess: async (r) => {
      setRes(r);
      await qc.invalidateQueries();
      if (!r.falhas.length) {
        toast.success(`${r.feitos} processo(s) encaminhado(s) à dívida ativa`);
        fechar();
      }
    },
    onError: (e) => toast.error(erroMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !executar.isPending && fechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Encaminhar {linhas.length} processo(s) à dívida ativa</DialogTitle>
        </DialogHeader>
        {res ? (
          <>
            <p className="text-sm">
              {res.feitos} encaminhado(s); {res.falhas.length} não pôde(ram) avançar:
            </p>
            <ul className="tabela-rolavel space-y-1 rounded border p-2 text-sm">
              {res.falhas.map((f) => (
                <li key={f.numero}>
                  <span className="num-processo">{f.numero}</span> — {f.motivo}
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={fechar}>Fechar</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              A recobrança não recuperou o valor desses processos: eles passam para a listagem de
              dívida ativa.
            </p>
            <ul className="tabela-rolavel max-h-48 space-y-0.5 rounded border p-2 text-sm">
              {linhas.map((l) => (
                <li key={l.processo_id}>
                  <span className="num-processo">{l.numero}</span> · GRU {l.numero_gru} ·{" "}
                  {brl(l.valor)}
                </li>
              ))}
            </ul>
            <Textarea
              rows={2}
              aria-label="Observação"
              placeholder="Observação (opcional, vale para todos)"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
            />
            <DialogFooter>
              <Button variant="outline" disabled={executar.isPending} onClick={fechar}>
                Cancelar
              </Button>
              <Button disabled={executar.isPending} onClick={() => executar.mutate()}>
                {executar.isPending ? "Processando…" : `Encaminhar ${linhas.length}`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
