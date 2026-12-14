# Produtividade do Jurídico — fase 1 (migração 0015)

Objetivo: acompanhar metas por espécie e a produção dos advogados **sem** pontuação artificial e **sem** incentivar julgamentos apressados. A métrica é a quantidade de processos julgados; a qualidade (devoluções, rejulgamentos) é mostrada separada. Durante o piloto (30 dias) as metas são **informativas**.

## O que existe
| Tela | Quem acessa | O que mostra |
|---|---|---|
| **Produtividade** (`/produtividade`) | advogado, homologador, Jurídico administrativo, gestão | Metas coletivas por grupo (semana **e** mês lado a lado, barras, saldo), evolução (dia do mês / 12 semanas / 12 meses, filtro por grupo) e, para o advogado, **a própria** produtividade (privada) |
| **Gestão de produtividade** (`/gestao-produtividade`) | gestão e administrador | Tudo acima + **equipe** (só a gestão) + configuração de metas e do mapeamento espécie → grupo |

Todos os quadros têm botão CSV.

## Regras de contagem
- A produtividade vem dos **eventos de julgamento**, gravados em `historico_produtividade` **na mesma transação** de `julgar_processo` (um registro por evento, `UNIQUE(evento_id)`). Os julgamentos anteriores à migração foram aproveitados (decisão e valor lidos do histórico).
- **O processo conta uma vez** para a meta: o 1º julgamento. Rejulgamentos são atos à parte (não aumentam a meta, aparecem como indicador). Há "processos únicos" e "atos de julgamento".
- **Devolução** = julgamento que a homologação devolveu (entre aquele julgamento e o seguinte). É indicador de qualidade, não de falta.
- **Semana** = segunda a domingo; **mês** = mês-calendário; sempre pelo dia de Recife.
- O percentual **não tem teto**: 120 de 100 = 120% ("meta superada"). Nada impede julgar depois de bater a meta. A meta semanal não é lida como cumprimento da mensal (Cronotacógrafo: 100/semana × 225/mês).
- O histórico guarda o **grupo da época**: remapear uma espécie depois não reescreve o passado.

## Metas
- Grupos: Instrumentos, Cronotacógrafo, Qualidade, Produtos pré-medidos, Diversos. Metas iniciais (mensal / semanal): 90/23, 225/100, 45/12, 110/28, 14/4.
- **Vigência só para frente** (`definir_meta_grupo` recusa data anterior a hoje) e histórico preservado (tabela só-inclusão). A meta de um período é a de maior vigência que começa até o último dia dele; assim uma mudança feita hoje vale para a semana/mês em curso, mas **nunca altera períodos encerrados**.
- Quem altera: gestão e administrador. Parâmetro `metas_informativas` (administrador) liga/desliga o selo "piloto".

## Privacidade (aplicada no banco, não só na tela)
- `produtividade_usuario`: o advogado só consulta **a si mesmo**; a gestão consulta qualquer um; os demais perfis, ninguém.
- `produtividade_equipe`: **somente a gestão**.
- Resultados **coletivos**: advogado, homologador, Jurídico administrativo, gestão e administrador. CCA/CPMA não.
- Não há ranking entre colegas nesta fase.

## Premissas a confirmar com o Jurídico
1. **Cronotacógrafo**: 100/semana e 225/mês dão ~430/mês se a semanal for cumprida toda semana. Confirmar os números.
2. **Mapeamento**: só `CT → Cronotacógrafo` foi cadastrado (CT é a espécie dos cronotacógrafos). As demais espécies precisam ser associadas aos grupos em *Gestão de produtividade*; até lá aparecem em "Sem grupo".
3. **Diversos**: meta semanal cadastrada como 4 (o texto dizia "aproximadamente 4 a 5").
4. Quem altera metas: gestão (e administrador).

## Ficou para as próximas fases
Tempo estimado e complexidade do processo; metas individuais e jornadas/ausências; conquistas; distribuição diária de pauta (hoje o advogado escolhe da fila); painel Jurídico × LABOR (depende de definir de onde vem a produção da LABOR). A recomendação é calibrar com os 30 dias de dados reais antes de criar metas individuais.
