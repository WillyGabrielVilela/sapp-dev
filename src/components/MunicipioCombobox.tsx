import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { filtrarMunicipios, municipioOficial } from "@/lib/municipios";

/**
 * Seletor de município de Pernambuco: digita para buscar (sem acento/caixa), setas + Enter, Esc fecha.
 * Sem texto lista primeiro os da RMR. A lista abre no fluxo da página (sem pop-up solto), então funciona
 * dentro de diálogos e no celular.
 */
export function MunicipioCombobox({
  id,
  value,
  onChange,
  municipios,
  rmr,
  invalido,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  municipios: string[];
  rmr: string[];
  invalido?: boolean;
}) {
  const lista = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const oficial = municipioOficial(municipios, value);
  const opcoes = useMemo(
    () => filtrarMunicipios(municipios, rmr, oficial ? "" : value),
    [municipios, rmr, value, oficial],
  );

  useEffect(() => setAtivo(0), [value, aberto]);
  useEffect(() => {
    // fecha ao clicar fora
    const fora = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const escolher = (nome: string) => {
    onChange(nome);
    setAberto(false);
  };
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAberto(true);
      setAtivo((i) => Math.min(i + 1, opcoes.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAtivo((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && aberto && opcoes[ativo]) {
      e.preventDefault();
      escolher(opcoes[ativo].nome);
    } else if (e.key === "Escape" && aberto) {
      e.stopPropagation();
      setAberto(false);
    } else if (e.key === "Tab") setAberto(false);
  };

  return (
    <div ref={raiz} className="grid gap-1.5">
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={lista}
          aria-autocomplete="list"
          aria-activedescendant={aberto && opcoes[ativo] ? `${lista}-${ativo}` : undefined}
          aria-invalid={invalido || undefined}
          autoComplete="off"
          placeholder="Digite o município (ex.: Recife)"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setAberto(true);
          }}
          onFocus={() => setAberto(true)}
          onKeyDown={tecla}
          className={`h-10 w-full rounded-md border bg-background px-3 pr-16 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${invalido ? "border-destructive" : "border-input"}`}
        />
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              aria-label="Limpar município"
              className="rounded p-1.5 text-muted-foreground hover:bg-muted"
              onClick={() => {
                onChange("");
                setAberto(true);
                document.getElementById(id)?.focus();
              }}
            >
              <X className="size-4" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={aberto ? "Fechar lista" : "Abrir lista"}
            className="rounded p-1.5 text-muted-foreground hover:bg-muted"
            onClick={() => setAberto((a) => !a)}
          >
            <ChevronsUpDown className="size-4" />
          </button>
        </div>
      </div>

      {aberto && (
        <ul
          id={lista}
          role="listbox"
          aria-label="Municípios de Pernambuco"
          className="max-h-52 overflow-auto rounded-md border bg-popover p-1 text-sm shadow-sm"
        >
          {!value.trim() && (
            <li role="presentation" className="px-2 py-1 text-xs text-muted-foreground">
              Região Metropolitana do Recife primeiro; digite para buscar nos 185 municípios
            </li>
          )}
          {opcoes.length === 0 && (
            <li role="presentation" className="px-2 py-2 text-muted-foreground">
              Nenhum município de Pernambuco com “{value.trim()}”.
            </li>
          )}
          {opcoes.map((o, i) => (
            <li
              key={o.nome}
              id={`${lista}-${i}`}
              role="option"
              aria-selected={o.nome === oficial}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 ${i === ativo ? "bg-accent text-accent-foreground" : ""}`}
              onMouseEnter={() => setAtivo(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(o.nome);
              }}
            >
              <span className="flex items-center gap-1.5">
                {o.nome === oficial && <Check className="size-3.5" />}
                {o.nome}
              </span>
              {o.rmr && <Badge variant="secondary">RMR</Badge>}
            </li>
          ))}
        </ul>
      )}

      {/* estado da escolha, sempre visível */}
      {oficial ? (
        <p className="text-xs text-muted-foreground">
          {rmr.includes(oficial) ? (
            <>
              Região Metropolitana do Recife: <strong>informe o bairro</strong>.
            </>
          ) : (
            "Fora da Região Metropolitana do Recife: não se registra bairro."
          )}
        </p>
      ) : value.trim() && !aberto ? (
        <p className="text-xs text-destructive">Escolha um município da lista de Pernambuco.</p>
      ) : null}
    </div>
  );
}
