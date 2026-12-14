import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Eye, Inbox, ListPlus } from "lucide-react";
import { useSessao } from "@/lib/auth";
import { acoesJuridico } from "@/lib/cpma";
import { listarProcessosFn } from "@/lib/processos.functions";
import { criarListaFn, listarListasFn } from "@/lib/juridico.functions";
import { CANAIS_ATIVOS, CANAL, dataBR, erroMsg, SITUACAO } from "@/lib/rotulos";
import type { CanalNotificacao, Processo } from "@/lib/tipos";
import { Cabecalho, SemPermissao } from "@/components/AppShell";
import { hojeISO } from "@/components/juridico/ResultadoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BotaoCsv } from "@/components/BotaoCsv";
import { COLUNAS_PROCESSO } from "@/lib/csv-colunas";

export const Route = createFileRoute("/_authenticated/juridico")({
  head: () => ({
    meta: [
      { title: "Jurídico — Protocolo e notificação | SAPP" },
      {
        name: "description",
        content:
          "Processos encaminhados pela CPMA ao Jurídico: recebimento, protocolo, listas de saída e prazo de defesa.",
      },
      { property: "og:title", content: "Jurídico — Protocolo e notificação | SAPP" },
      {
        property: "og:description",
        content: "Fila do Jurídico: protocolo, notificação e prazo de defesa.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Juridico,
});

type Fila = {
  titulo: string;
  itens: Processo[];
  seleciona?: boolean;
  botao: (p: Processo) => string;
};

function Juridico() {
  const { data: sessao } = useSessao();
  const [busca, setBusca] = useState("");
  const {
    data: processos = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["processos"],
    enabled: sessao?.tem("juridico") ?? false,
    queryFn: () => listarProcessosFn(),
  });
  const { data: listas = [] } = useQuery({
    queryKey: ["listas"],
    enabled: sessao?.tem("juridico") ?? false,
    queryFn: () => listarListasFn(),
  });
  if (!sessao) return null;
  if (!sessao.tem("juridico")) return <SemPermissao />;
  const por = (...s: Processo["situacao"][]) => processos.filter((p) => s.includes(p.situacao));
  const filas: Fila[] = [
    {
      titulo: "A receber (enviados pela CPMA)",
      itens: processos.filter((p) => acoesJuridico(p, sessao.papeis).receber),
      botao: () => "Receber processo",
    },
    { titulo: "A protocolar", itens: por("recebido_juridico"), botao: () => "Protocolar" },
    {
      titulo: "A notificar · protocolados e notificações não entregues",
      itens: por("protocolado_juridico", "notificacao_frustrada"),
      seleciona: true,
      botao: () => "Abrir processo",
    },
    {
      titulo: "Entregas a registrar (notificação enviada)",
      itens: por("notificacao_enviada"),
      botao: () => "Registrar entrega",
    },
    {
      titulo: "Prazo de defesa correndo (segue sozinho se vencer sem defesa)",
      itens: por("aguardando_defesa"),
      botao: () => "Abrir processo",
    },
    {
      titulo:
        "Prontos para julgamento · já com os advogados (com ou sem defesa; o julgamento é do perfil Advogado)",
      itens: por("com_defesa", "sem_defesa"),
      botao: () => "Abrir processo",
    },
  ];
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const casa = (p: Processo) =>
    !termo ||
    p.numero.includes(termo) ||
    (p.numero_ai ?? "").includes(termo) ||
    (p.proprietario ?? "").toLocaleLowerCase("pt-BR").includes(termo);

  return (
    <>
      <Cabecalho
        titulo="Jurídico administrativo"
        sub="Receber, protocolar, notificar e acompanhar o prazo de defesa. Do julgamento em diante, o trabalho é dos advogados."
      />
      <Input
        className="mb-6 max-w-xl"
        aria-label="Buscar processo no Jurídico"
        placeholder="Buscar por nº do processo, nº do AI ou nome do autuado"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      {error ? (
        <p role="alert" className="text-destructive">
          Não foi possível carregar os processos.
        </p>
      ) : isLoading ? (
        <p className="text-muted-foreground">Carregando processos…</p>
      ) : (
        <div className="space-y-8">
          {filas.map((f) => (
            <FilaTabela
              key={f.titulo}
              fila={f}
              visiveis={f.itens.filter(casa)}
              papeis={sessao.papeis}
            />
          ))}
          <section>
            <h2 className="mb-3 font-semibold">Listas de saída recentes ({listas.length})</h2>
            {!listas.length ? (
              <p className="border-t py-4 text-sm text-muted-foreground">Nenhuma lista criada.</p>
            ) : (
              <div className="tabela-rolavel rounded-md border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="p-3">Lista</th>
                      <th className="p-3">Canal</th>
                      <th className="p-3">Itens</th>
                      <th className="p-3">Sem desfecho</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listas.slice(0, 20).map((l) => (
                      <tr key={l.id} className="border-t">
                        <td className="p-3">
                          <Link
                            to="/listas-saida/$id"
                            params={{ id: l.id }}
                            className="text-primary hover:underline"
                          >
                            {dataBR(l.data)} · nº {l.numero_dia}
                            {l.titulo ? ` · ${l.titulo}` : ""}
                          </Link>
                        </td>
                        <td className="p-3">{CANAL[l.canal]}</td>
                        <td className="p-3">{l.total}</td>
                        <td className="p-3">{l.pendentes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function FilaTabela({
  fila,
  visiveis,
  papeis,
}: {
  fila: Fila;
  visiveis: Processo[];
  papeis: Parameters<typeof acoesJuridico>[1];
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [lista, setLista] = useState(false);
  const marcados = visiveis.filter((p) => sel.has(p.id));
  // sem seleção, o botão cria a lista com todos os processos exibidos na fila
  const alvo = marcados.length ? marcados : visiveis;
  const alternar = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {fila.titulo} ({visiveis.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {fila.seleciona && (
            <Button size="sm" disabled={!visiveis.length} onClick={() => setLista(true)}>
              <ListPlus /> Criar lista de saída
              {marcados.length
                ? ` (${marcados.length})`
                : visiveis.length
                  ? ` (todos: ${visiveis.length})`
                  : ""}
            </Button>
          )}
          <BotaoCsv
            nome={fila.titulo
              .split(" ·")[0]!
              .toLowerCase()
              .normalize("NFD")
              .replace(/[^a-z0-9]+/g, "-")}
            colunas={COLUNAS_PROCESSO}
            linhas={visiveis}
          />
        </div>
      </div>
      {!visiveis.length ? (
        <p className="border-t py-4 text-sm text-muted-foreground">Nenhum processo nesta fila.</p>
      ) : (
        <div className="tabela-rolavel rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                {fila.seleciona && (
                  <th className="w-10 p-3">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos"
                      checked={marcados.length === visiveis.length}
                      onChange={(e) =>
                        setSel(e.target.checked ? new Set(visiveis.map((p) => p.id)) : new Set())
                      }
                    />
                  </th>
                )}
                <th className="p-3">Processo</th>
                <th className="p-3">AI</th>
                <th className="p-3">Autuado</th>
                <th className="p-3">Município / bairro</th>
                <th className="p-3">Situação</th>
                <th className="p-3">Providência</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => {
                const { receber } = acoesJuridico(p, papeis);
                return (
                  <tr key={p.id} className="border-t">
                    {fila.seleciona && (
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${p.numero}`}
                          checked={sel.has(p.id)}
                          onChange={() => alternar(p.id)}
                        />
                      </td>
                    )}
                    <td className="p-3">
                      <Link
                        to="/processos/$id"
                        params={{ id: p.id }}
                        search={{ area: "juridico" }}
                        className="num-processo whitespace-nowrap text-primary hover:underline"
                      >
                        {p.numero}
                      </Link>
                    </td>
                    <td className="p-3">{p.numero_ai ?? "—"}</td>
                    <td className="p-3">{p.proprietario ?? "—"}</td>
                    <td className="p-3">
                      {p.municipio ?? "—"}
                      {p.bairro ? ` · ${p.bairro}` : ""}
                    </td>
                    <td className="p-3">
                      <Badge variant="secondary">{SITUACAO[p.situacao]}</Badge>
                      {p.vencimento_defesa && p.situacao === "aguardando_defesa" ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          até {dataBR(p.vencimento_defesa)}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3">
                      <Button asChild variant={receber ? "default" : "outline"} size="sm">
                        <Link
                          to="/processos/$id"
                          params={{ id: p.id }}
                          search={{ area: "juridico" }}
                        >
                          {receber ? <Inbox /> : <Eye />}
                          {fila.botao(p)}
                        </Link>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {lista && (
        <CriarListaDialog
          processos={alvo}
          fechar={() => {
            setLista(false);
            setSel(new Set());
          }}
        />
      )}
    </section>
  );
}

/** Cria a(s) lista(s) de saída: Correios (uma por espécie) ou Veículo IPEM (única). */
function CriarListaDialog({ processos, fechar }: { processos: Processo[]; fechar: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [canal, setCanal] = useState<CanalNotificacao>("correios");
  const [data, setData] = useState(hojeISO());
  const [titulo, setTitulo] = useState("");
  const porEspecie = [
    ...processos.reduce(
      (m, p) => m.set(p.especie ?? "sem espécie", (m.get(p.especie ?? "sem espécie") ?? 0) + 1),
      new Map<string, number>(),
    ),
  ];
  const criar = useMutation({
    mutationFn: () =>
      criarListaFn({
        data: {
          processoIds: processos.map((p) => p.id),
          canal: canal as "correios" | "veiculo_ipem",
          data,
          titulo,
        },
      }),
    onSuccess: async (ids) => {
      toast.success(
        ids.length > 1 ? `${ids.length} listas criadas (uma por espécie)` : "Lista de saída criada",
      );
      await qc.invalidateQueries();
      fechar();
      if (ids.length === 1) navigate({ to: "/listas-saida/$id", params: { id: ids[0]! } });
    },
    onError: (e) => toast.error(erroMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !criar.isPending && fechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Criar lista de saída</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {processos.length} processo(s): {porEspecie.map(([e, n]) => `${e} (${n})`).join(", ")}
        </p>
        <label className="grid gap-1 text-sm">
          Canal
          <select
            className="h-9 rounded border bg-background px-2"
            value={canal}
            onChange={(e) => setCanal(e.target.value as CanalNotificacao)}
          >
            {CANAIS_ATIVOS.map((k) => (
              <option key={k} value={k}>
                {CANAL[k]}
              </option>
            ))}
          </select>
        </label>
        {canal === "correios" && porEspecie.length > 1 && (
          <p className="rounded bg-warning px-2 py-1.5 text-xs text-warning-foreground">
            Os Correios têm uma lista por espécie: serão criadas {porEspecie.length} listas.
          </p>
        )}
        <label className="grid gap-1 text-sm">
          Data de saída
          <Input
            type="date"
            max={hojeISO()}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Título (opcional, ex.: roteiro)
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        </label>
        <ul className="tabela-rolavel max-h-40 space-y-0.5 rounded border p-2 text-sm">
          {processos.map((p) => (
            <li key={p.id}>
              <span className="num-processo">{p.numero}</span> · {p.especie ?? "—"} ·{" "}
              {p.proprietario ?? "—"}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" disabled={criar.isPending} onClick={fechar}>
            Cancelar
          </Button>
          <Button
            disabled={criar.isPending || !data || !processos.length}
            onClick={() => criar.mutate()}
          >
            {criar.isPending ? "Criando…" : "Criar lista(s)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
