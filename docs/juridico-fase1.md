# Jurídico — fase 1: protocolo → notificação → ciência → prazo de defesa

Fontes: fluxograma CPMA × Gerência Jurídica (rascunho) e Relatório nº 002/RC 2026 (Diretoria Técnica, 13/10/2026).

## Estados (`situacao`)
`recebido_juridico` → **Protocolar** → `protocolado_juridico` → **Lista de saída** → `notificacao_enviada` → **Desfecho**:
- Entregue → `aguardando_defesa` (prazo corre a partir da data da entrega) → **Registrar defesa** → `com_defesa`, ou, vencido o prazo, **Encerrar sem defesa** → `sem_defesa`.
- Devolvido / recusado / mudou-se → `notificacao_frustrada` → volta a uma nova lista de saída.

Depois do protocolo o Jurídico não devolve mais ao CPMA. Julgamento, "divide por espécie", homologação (Presidente), guia GRU, recurso e cobrança são as próximas fases.

## Como o sistema responde aos problemas do relatório
| Relatório | No SAPP |
|---|---|
| 1 número sem "sobrenome"; 2 ano trocado; 3 um número, dois autuados | O processo é escolhido no sistema, nunca digitado; a lista mostra razão social e CNPJ |
| 4 AI chamado de "processo" | `numero_ai` (7 dígitos) separado, único; busca por AI no painel e no Jurídico |
| 5 números quase iguais | Conferência visual com razão social/CPF-CNPJ na lista |
| 6 nome da loja × empresa | Colunas razão social, nome fantasia e CPF/CNPJ (inclui CNPJ alfanumérico) |
| 7 entregue, mas não registrado | Fila "Entregas a registrar"; o prazo só corre com data + recebedor lançados |
| Modelo de linha / lista única por dia | Lista numerada por data, com título, total e legenda E/D/R/M; impressão pela página da lista |
| Reenvios | Só entra em lista quem está protocolado ou com notificação frustrada |

## Hipóteses a validar com a GEJUR
1. Prazo: 10 dias **corridos** a partir do dia seguinte à ciência; se cair em sábado/domingo, vai para a segunda; **sem feriados**. Função `prazo_defesa()` (migração 0002), único lugar a alterar.
2. AI e CPF/CNPJ são opcionais (o sistema avisa).
3. Entrega por DOE dispensa o nome do recebedor.
4. "Protocolo interno automático" do rascunho foi lido como o nº gerado no protocolo (`JUR-AAAA-NNNNN`).
5. Recusa (R) não conta como ciência: gera notificação frustrada.
6. Defesa fora do prazo é registrada e marcada "FORA DO PRAZO" no histórico; a decisão é do julgamento.
7. O desfecho de uma notificação não pode ser editado depois de registrado (não há "corrigir desfecho" ainda).

## Pendências conhecidas
- Listagem de processos carrega tudo no navegador. Com ~8,6 mil processos/ano, paginar e filtrar no servidor é o próximo ajuste.
- Sem tabela de feriados; sem alerta automático de prazo vencendo.

---

# Fase 2A — julgamento → assinatura do Presidente → homologação

Regras confirmadas pelo IPEM-PE: o **advogado** julga, decide e atribui o **valor da multa**; encaminha ao **homologador**, que homologa; depois o **Presidente assina** e o processo **volta à Gerência Jurídica**, que gera a GRU (fase 3). (Uma conversa anterior havia indicado Presidente antes do homologador; a ordem final, igual à do rascunho, é a acima — migração 0006.)

## Fluxo
`com_defesa` / `sem_defesa` → **Julgar** (usuário com perfil **Advogado**; julga todas as espécies por padrão, salvo restrição definida pelos homologadores: multa + valor, ou arquivamento; fundamentação obrigatória) → `julgado` → **Homologador homologa** → `homologado` → **Presidente assina** → `assinado_presidente` (com a Ger. Jurídica, para gerar a GRU). Decisão de **arquivamento** assinada pelo Presidente vai a `arquivado` (encerrado, sem GRU).
Homologador (antes de homologar) e Presidente (antes de assinar) podem **devolver ao julgamento** com justificativa → `julgamento_devolvido` → o advogado rejulga. Cada decisão, inclusive as revisadas, fica no histórico imutável.

## Perfis novos
`advogado` (quem julga), `presidente` e `homologador`, atribuídos em *Usuários e perfis*. O perfil `juridico` continua sendo o do setor (receber, protocolar, notificar) e **não** julga.
**Designação por espécie:** por padrão cada advogado julga **todas** as espécies. Os **homologadores** (que também são advogados) restringem cada advogado a certas espécies na página *Julgamento e assinatura* ("Quem julga cada espécie"); nenhuma marcada = todas.
Controle: **quem julgou o processo não pode homologá-lo**.
Quem já tinha só `juridico` e julgava na versão anterior precisa receber o perfil `advogado`.

## Premissas a confirmar
- Com defesa e sem defesa seguem o mesmo caminho de julgamento (o rascunho não tem seta saindo de "Com defesa").
- Decisões possíveis: multa ou arquivamento.
- Processo sem espécie não pode ser julgado.

## Conferência com o SGI
Cada processo mostra "No SGI deve constar em": Processos cadastrados (digitalização pelo CPMA) → Processos analisados (visto pelo Jurídico, vira carta de autuação) → Processos aptos para julgamento (ciência dada e rito de defesa concluído). O mapeamento de `sgiEsperado()` (`src/lib/rotulos.ts`) é **hipótese a confirmar com o Inmetro**.

## Próximas fases (informações já recebidas)
- GRU: **30% de desconto à vista** (o valor com desconto já aparece no julgamento, só como informação).
- Recurso: julgado pela **instância superior do Inmetro**; **prazo indefinido** — precisa ser definido antes de implementar.
- Cobrança: **dívida ativa** é a etapa seguinte.

## Ações em lote
Nas filas "Aguardando homologação" (homologador) e "Aguardando assinatura do Presidente" há checkboxes e o botão "Homologar/Assinar selecionados", com confirmação e observação única. Cada processo é conferido individualmente (as mesmas regras de sempre, ex.: quem julgou não homologa): os que não puderem avançar são listados no final e os demais seguem. Cada um gera seu próprio evento no histórico.

## Prazo de defesa automático
Vencido o prazo de defesa sem defesa registrada, o processo passa **sozinho** para `sem_defesa`, com evento "automático" atribuído ao ator **Sistema**. Não há agendador: a rotina `encerrar_prazos_vencidos()` roda sempre que o sistema lista ou abre processos (o que acontece em toda sessão de trabalho). Se uma defesa chegar depois (ex.: pelos Correios) e o processo ainda não tiver sido julgado, ela pode ser registrada e fica marcada "FORA DO PRAZO". Há também o botão **Registrar sem defesa** (processo aguardando defesa): depois do vencimento basta confirmar; **antes do vencimento** exige o motivo (ex.: renúncia expressa ao prazo), que fica no histórico (migração 0007). Regra a validar com a GEJUR.

## Fase 3: GRU
Processo com assinatura do Presidente registrada (decisão de multa) → o **advogado** **registra a GRU** (nº da GRU e vencimento) → `gru_gerada`. O SAPP **não emite a guia oficial**: registra os dados da guia emitida, calcula o **valor à vista com desconto** (30% por padrão; parâmetro `desconto_vista_percentual`, ajustável pelo administrador em *Parâmetros (GRU)*) e mostra o **espelho da GRU** (imprimível) com código de recolhimento, UG e instruções, também parametrizáveis. Número de GRU é único no sistema. Hoje não há edição/cancelamento de uma GRU registrada (precisa ser definido).

## Fase 4A: classificação das GRUs (pago / em recurso / não pago)
Com a GRU registrada (`gru_gerada`) o Jurídico classifica o processo (página *GRUs: pago / recurso / não pago* ou na tela do processo):
- **Pago** → `pago` (data, valor pago, "à vista com desconto"). O valor é conferido com o esperado (multa ou valor com desconto); divergência não bloqueia, mas fica avisada no histórico.
- **Em recurso** → `em_recurso` (data do recurso; instância superior do Inmetro). Daí o processo vai a `pago` ou `nao_pago` (este exige informar o resultado do recurso).
- **Não pago** → `nao_pago`, **só depois do vencimento da GRU**; entra na **listagem de dívida ativa para recobrança** (*Dívida ativa*: busca, total, exportação CSV para Excel e impressão). Classificação em lote por checkboxes (cada GRU conferida individualmente).
- Pagamento posterior de um não pago é registrável e o processo sai da listagem.
Modo de teste (`MODO_TESTE=true`): botão "vencer a GRU (−15 dias)".
A inscrição formal em dívida ativa acontece fora do SAPP (o CSV serve de base).

## Pendente (fase 4B)
Envio da decisão + GRU ao autuado (Correios, com AR/ciência) — hoje a classificação parte direto da GRU registrada; **prazo do recurso** (indefinido; o sistema não calcula prazo até ser definido); **resultado do recurso** (mantida/reduzida/cancelada, hoje simplificado a pago/não pago); regras do desconto à vista (até quando vale; se implica renúncia ao recurso).

---

# Áreas e perfis do Jurídico (migração 0010)

O menu é agrupado por área; cada perfil só vê a sua.

| Área | Perfil | O que faz |
|---|---|---|
| Jurídico administrativo (`/juridico`) | `juridico` | Receber, protocolar, listas de saída, desfecho da entrega, prazo de defesa / sem defesa. Tudo **antes** do julgamento |
| Jurídico — advogados (`/advogados`, GRUs, dívida ativa) | `advogado` | Julgar (decisão + multa), **registrar a GRU**, classificar (pago / em recurso / não pago), dívida ativa |
| Homologação (`/homologacao`) | `homologador` | Homologar; **registrar a assinatura do Presidente** (informe com data); definir quem julga cada espécie |

**O Presidente não usa o sistema.** Ele assina em papel e os homologadores registram a data da assinatura (individualmente ou em lote). O perfil `presidente` ficou em desuso (o valor continua no banco; contas antigas só aparecem rotuladas "em desuso").
Atenção ao atualizar: quem hoje faz GRU/classificação com o perfil `juridico` precisa receber o perfil `advogado`. Observações em processo no Jurídico: `juridico`, `advogado` e `homologador`.

## Exportação CSV
Botão **CSV** em cada fila/tabela (painel, CPMA, Jurídico administrativo, advogados, homologação, classificação das GRUs, dívida ativa e cada lista de saída). Exporta as linhas exibidas (respeita a busca), com ";" , BOM e vírgula decimal (abre direto no Excel). Textos que começam com `= + - @` são neutralizados contra injeção de fórmulas.

---

# Ajustes de operação (migração 0011)

- **Origem dos processos CT (CCA).** Na triagem do JR5260, cada processo de espécie **CT** é classificado como **Fiscal IPEM** (segue ao CPMA, como os demais) ou **LABOR** (vai **direto ao Jurídico**, sem passar pelo CPMA: nasce "aguardando Jurídico" e o Jurídico administrativo o recebe). Há marcação em massa ("Todos: Fiscal IPEM / LABOR") e a confirmação do arquivo é bloqueada enquanto houver CT sem origem. As espécies que exigem essa classificação são o parâmetro `especies_com_origem` (padrão `CT`; administrador, em *Parâmetros*).
- **Listas de saída:** só **Correios** e **Veículo IPEM** (os demais canais existem apenas no histórico). Lista dos **Correios é separada por espécie**: ao criar com vários processos, o sistema cria **uma lista por espécie**. Veículo IPEM: lista única. A criação agora é um botão ao lado do título da fila "A notificar" (sem seleção, usa todos os processos exibidos).
- **Desfecho da entrega** não pede mais "quem recebeu" (campo removido; o valor antigo continua no histórico de listas anteriores).
- **Código de rastreio dos Correios:** por notificação nas listas dos Correios, formato `AB123456789BR` (2 letras, 9 números, 2 letras), único no sistema; registro individual ou colando várias linhas `processo;código` (pareamento pelo número completo do processo, nunca pela ordem); correções ficam no histórico. A tela mostra cópia do código e atalho para o site de rastreamento dos Correios. Hoje o SAPP só **guarda** o código: não consulta a situação da encomenda.

---

# Homologação única e recobrança (migrações 0012–0013)

**Homologação = Presidente.** O homologador (qualquer pessoa com o perfil, **inclusive quem julgou** o processo) registra a homologação — "Homologar (encaminhar ao Presidente)", com data — e o processo segue direto para a GRU. Acabou a etapa extra de assinatura (`assinar_presidente` foi removida; `assinado_presidente` ficou só como valor legado). Arquivamento homologado encerra o processo (`arquivado`). Fluxo: `julgado → homologado → (GRU) gru_gerada`.
Dados antigos foram ajustados: processos que estavam "homologado" ou "assinado" viram `homologado`.

**Recobrança ≠ dívida ativa.**
- `gru_gerada` → (vencida e **não paga há N dias**, parâmetro `recobranca_dias`, padrão 5) → **`em_recobranca`**, **automaticamente**, no **repositório do mês** (jan–dez). O mês é o da data em que o processo ficou elegível (vencimento + N dias), mesmo que o sistema só processe depois. Entrada registrada como ação do "Sistema".
- Processo **em recurso** não entra (o recurso suspende a cobrança); quando o recurso termina sem pagamento, o advogado envia à recobrança (entrada manual, mês do envio).
- Envio manual antecipado (GRU vencida): "Enviar à recobrança" (individual ou em lote).
- Da recobrança: **Pago** (pagamento registrável em qualquer momento) ou **Encaminhar à dívida ativa** (individual ou em lote). Dívida ativa tem página própria (listagem + CSV).
- Página **Recobrança (mês a mês)**: 12 cartões (jan–dez) por ano com entradas, em aberto, pagos, dívida ativa e valor em aberto; tabela do mês; CSV do mês e do ano.
- O antigo "não pago" foi migrado para a recobrança.
Hipóteses a validar: o mês do repositório é o do vencimento + N dias; recurso suspende a entrada automática; "5 dias" = a partir do 5º dia após o vencimento.

---

# Município e bairro (migração 0014)

No protocolo (e em *Editar dados de notificação*) o Jurídico administrativo informa o **município de Pernambuco**, escolhido numa lista fechada (os **185 municípios**, base do IBGE, com busca por digitação). Se o município for da **Região Metropolitana do Recife**, o **bairro é obrigatório**; fora dela, o bairro não se registra (o campo some). O município é obrigatório no protocolo.
- A RMR são **14 municípios**: Abreu e Lima, Araçoiaba, Cabo de Santo Agostinho, Camaragibe, Igarassu, Ilha de Itamaracá, Ipojuca, Itapissuma, Jaboatão dos Guararapes, Moreno, Olinda, Paulista, Recife e São Lourenço da Mata. **Goiana saiu da RMR** pela Lei Complementar estadual 426/2020 (conferido em notícias e no IBGE). A lista é o parâmetro `municipios_rmr`, ajustável pelo administrador em *Parâmetros*.
- Trocar o município limpa o bairro quando o novo não é da RMR; mudanças ficam no histórico.
- Aparece na tela do processo, nas filas do Jurídico, na lista de saída (impressa e CSV) e nos CSV de processos.
- Processos protocolados antes desta versão ficam com município "Não informado" até alguém abrir *Editar dados de notificação*.
