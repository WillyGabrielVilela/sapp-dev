import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Copy, ExternalLink, Printer } from "lucide-react";
import { toast } from "sonner";
import { useSessao } from "@/lib/auth";
import {
  obterListaFn,
  registrarCodigoRastreioFn,
  registrarCodigosLoteFn,
} from "@/lib/juridico.functions";
import { formatarDocumento } from "@/lib/documento";
import { CANAL, dataBR, erroMsg, RESULTADO, RESULTADO_SIGLA } from "@/lib/rotulos";
import type { ItemLista, ResultadoLote } from "@/lib/tipos";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { ResultadoDialog } from "@/components/juridico/ResultadoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BotaoCsv } from "@/components/BotaoCsv";
import { COLUNAS_LISTA } from "@/lib/csv-colunas";

export const Route = createFileRoute("/_authenticated/listas-saida/$id")({
  head: () => ({
    meta: [
      { title: "Lista de saída — SAPP" },
      {
        name: "description",
        content: "Lista de saída de notificações do Jurídico, com conferência das entregas.",
      },
    ],
  }),
  component: ListaSaidaPagina,
});

function ListaSaidaPagina() {
  const { id } = Route.useParams();
  const { data: sessao } = useSessao();
  const [item, setItem] = useState<ItemLista | null>(null);
  const [colar, setColar] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["lista", id],
    enabled: sessao?.tem("juridico", "gestao") ?? false,
    queryFn: () => obterListaFn({ data: { id } }),
  });
  if (!sessao) return null;
  if (!sessao.tem("juridico", "gestao")) return <SemPermissao />;
  if (isLoading) return null;
  if (!data) return <p className="text-sm text-muted-foreground">Lista não encontrada.</p>;
  const { lista, itens } = data;
  const titulo = `Lista de saída de notificações — ${dataBR(lista.data)} · nº ${lista.numero_dia}`;
  const pendentes = itens.filter((i) => i.resultado === "pendente").length;
  const correios = lista.canal === "correios";
  const semCodigo = itens.filter((i) => !i.codigo_rastreio).length;
  const editavel = sessao.tem("juridico");

  return (
    <>
      <Link
        to="/juridico"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden"
      >
        <ArrowLeft className="size-4" /> Voltar ao Jurídico
      </Link>
      <div className="print:hidden">
        <Cabecalho
          titulo={titulo}
          sub={`${CANAL[lista.canal]}${lista.especie ? ` · espécie ${lista.especie}` : ""}${lista.titulo ? ` · ${lista.titulo}` : ""} · ${itens.length} item(ns), ${pendentes} sem desfecho${correios ? `, ${semCodigo} sem código de rastreio` : ""}`}
        >
          {correios && editavel && (
            <Button variant="outline" onClick={() => setColar(true)}>
              Colar códigos
            </Button>
          )}
          <BotaoCsv
            nome={`lista-saida-${lista.data}-n${lista.numero_dia}`}
            colunas={COLUNAS_LISTA}
            linhas={itens}
          />
          <Button variant="outline" onClick={() => window.print()}>
            <Printer /> Imprimir
          </Button>
        </Cabecalho>
      </div>
      {/* Cabeçalho da folha impressa: título e data em toda página (relatório 002/RC, item 6) */}
      <div className="mb-2 hidden print:block">
        <div className="text-base font-bold">IPEM-PE · {titulo}</div>
        <div className="text-xs">
          {CANAL[lista.canal]}
          {lista.especie ? ` · espécie ${lista.especie}` : ""}
          {lista.titulo ? ` · ${lista.titulo}` : ""} · Legenda: E = entregue · D = devolvido · R =
          recusado · M = mudou-se
        </div>
      </div>
      <div className="tabela-rolavel rounded-lg border bg-card print:border-0">
        <table className="w-full text-left text-sm print:text-xs">
          <thead className="bg-muted text-xs text-muted-foreground print:bg-transparent print:text-black">
            <tr>
              <th className="px-2 py-2">Nº</th>
              <th className="px-2 py-2">Processo</th>
              <th className="px-2 py-2">AI</th>
              <th className="px-2 py-2">Razão social (nome fantasia)</th>
              <th className="px-2 py-2">CPF/CNPJ</th>
              <th className="px-2 py-2">Município / bairro</th>
              {correios && <th className="px-2 py-2">Código de rastreio</th>}
              <th className="px-2 py-2">Entregue em</th>
              <th className="px-2 py-2 print:hidden">Desfecho</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i, n) => (
              <tr key={i.id} className="border-t align-top">
                <td className="px-2 py-2">{n + 1}</td>
                <td className="num-processo whitespace-nowrap px-2 py-2">
                  <Link
                    to="/processos/$id"
                    params={{ id: i.processo_id }}
                    search={{ area: "juridico" }}
                    className="text-primary hover:underline print:text-black print:no-underline"
                  >
                    {i.numero}
                  </Link>
                </td>
                <td className="px-2 py-2">{i.numero_ai ?? "—"}</td>
                <td className="px-2 py-2">
                  {i.proprietario ?? "—"}
                  {i.nome_fantasia ? ` (${i.nome_fantasia})` : ""}
                </td>
                <td className="whitespace-nowrap px-2 py-2">
                  {formatarDocumento(i.documento_autuado)}
                </td>
                <td className="px-2 py-2">
                  {i.municipio ?? "—"}
                  {i.bairro ? ` · ${i.bairro}` : ""}
                </td>
                {correios && (
                  <td className="whitespace-nowrap px-2 py-2">
                    <CodigoRastreio item={i} editavel={editavel} />
                  </td>
                )}
                <td className="min-w-32 px-2 py-2">
                  {i.resultado === "pendente" ? (
                    <span className="hidden print:inline">__/__/__</span>
                  ) : (
                    <span>
                      {RESULTADO_SIGLA[i.resultado]} · {dataBR(i.data_resultado)}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 print:hidden">
                  {i.resultado === "pendente" ? (
                    editavel ? (
                      <Button size="sm" onClick={() => setItem(i)}>
                        Registrar
                      </Button>
                    ) : (
                      "—"
                    )
                  ) : (
                    RESULTADO[i.resultado]
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 hidden text-xs print:block">
        Total conferido: {itens.length} processo(s).
      </p>
      {colar && <ColarCodigosDialog listaId={lista.id} fechar={() => setColar(false)} />}
      {item && (
        <ResultadoDialog
          notificacaoId={item.id}
          canal={item.canal}
          titulo={item.numero}
          dataSaida={item.data_saida}
          fechar={() => setItem(null)}
        />
      )}
    </>
  );
}

const FORMATO = "AB123456789BR";

/** Código de rastreio dos Correios de uma notificação: mostra, copia e permite registrar/corrigir. */
function CodigoRastreio({ item, editavel }: { item: ItemLista; editavel: boolean }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(item.codigo_rastreio ?? "");
  const salvar = useMutation({
    mutationFn: () => registrarCodigoRastreioFn({ data: { notificacaoId: item.id, codigo: v } }),
    onSuccess: async () => {
      toast.success("Código registrado");
      setEdit(false);
      await qc.invalidateQueries();
    },
    onError: (e) => toast.error(erroMsg(e)),
  });
  if (edit || (!item.codigo_rastreio && editavel)) {
    return (
      <span className="flex items-center gap-1 print:hidden">
        <Input
          className="h-8 w-36 uppercase"
          placeholder={FORMATO}
          aria-label={`Código de rastreio de ${item.numero}`}
          value={v}
          onChange={(e) => setV(e.target.value)}
        />
        <Button
          size="sm"
          disabled={salvar.isPending || v.trim().length < 13}
          onClick={() => salvar.mutate()}
        >
          Salvar
        </Button>
        {edit && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEdit(false);
              setV(item.codigo_rastreio ?? "");
            }}
          >
            Cancelar
          </Button>
        )}
      </span>
    );
  }
  if (!item.codigo_rastreio) return <span>—</span>;
  return (
    <span className="flex items-center gap-1">
      <span className="num-processo">{item.codigo_rastreio}</span>
      <Button
        size="icon"
        variant="ghost"
        className="size-7 print:hidden"
        title="Copiar código"
        aria-label="Copiar código"
        onClick={() => {
          void navigator.clipboard.writeText(item.codigo_rastreio ?? "");
          toast.success("Código copiado");
        }}
      >
        <Copy className="size-3.5" />
      </Button>
      <a
        className="print:hidden"
        href="https://rastreamento.correios.com.br/"
        target="_blank"
        rel="noreferrer"
        title="Abrir o rastreamento dos Correios (cole o código)"
        aria-label="Abrir rastreamento dos Correios"
      >
        <ExternalLink className="size-3.5" />
      </a>
      {editavel && (
        <Button size="sm" variant="ghost" className="print:hidden" onClick={() => setEdit(true)}>
          Corrigir
        </Button>
      )}
    </span>
  );
}

function ColarCodigosDialog({ listaId, fechar }: { listaId: string; fechar: () => void }) {
  const qc = useQueryClient();
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState<ResultadoLote | null>(null);
  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [numero = "", codigo = ""] = l.split(/[;\t]+/).map((x) => x.trim());
      return { numero, codigo };
    });
  const enviar = useMutation({
    mutationFn: () => registrarCodigosLoteFn({ data: { listaId, linhas } }),
    onSuccess: async (r) => {
      setRes(r);
      await qc.invalidateQueries();
      if (!r.falhas.length) {
        toast.success(`${r.feitos} código(s) registrado(s)`);
        fechar();
      }
    },
    onError: (e) => toast.error(erroMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !enviar.isPending && fechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Colar códigos de rastreio</DialogTitle>
        </DialogHeader>
        {res ? (
          <>
            <p className="text-sm">
              {res.feitos} registrado(s); {res.falhas.length} com problema:
            </p>
            <ul className="tabela-rolavel space-y-1 rounded border p-2 text-sm">
              {res.falhas.map((f, i) => (
                <li key={`${f.numero}-${i}`}>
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
              Uma linha por objeto, com o número <strong>completo</strong> do processo e o código,
              separados por ponto e vírgula (ou tabulação, como vem de uma planilha). Cada linha é
              conferida; o pareamento é pelo número, nunca pela ordem.
            </p>
            <Textarea
              rows={8}
              className="font-mono text-xs"
              placeholder={`52627.000010/2026-01;${FORMATO}`}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
            <DialogFooter>
              <Button variant="outline" disabled={enviar.isPending} onClick={fechar}>
                Cancelar
              </Button>
              <Button disabled={enviar.isPending || !linhas.length} onClick={() => enviar.mutate()}>
                {enviar.isPending ? "Registrando…" : `Registrar ${linhas.length} código(s)`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
