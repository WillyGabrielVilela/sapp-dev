-- SAPP · Produtividade do Jurídico (fase 1): metas por grupo de espécies, histórico de julgamentos, painéis.
--
-- Princípios:
--  * a produtividade vem dos EVENTOS de julgamento (histórico imutável), nunca do estado atual do processo
--    (a tabela julgamentos guarda só o julgamento vigente e um rejulgamento a sobrescreve);
--  * cada julgamento grava, na MESMA transação, uma linha em historico_produtividade com os parâmetros da época
--    (grupo, data, semana, mês); UNIQUE(evento_id) impede contar duas vezes;
--  * o processo conta UMA vez para a meta (primeiro julgamento); rejulgamentos são medidos à parte;
--  * metas têm vigência e só valem para frente: mudar meta não altera períodos já encerrados;
--  * semana = segunda a domingo; mês = mês-calendário; sempre no fuso de Recife.
-- Metas iniciais são informativas (período piloto de 30 dias).

create function inicio_semana(_d date) returns date language sql immutable as $$
  select _d - (extract(isodow from _d)::int - 1)
$$;
create function inicio_mes(_d date) returns date language sql immutable as $$
  select date_trunc('month', _d)::date
$$;

-- ===== grupos de meta e o mapeamento espécie → grupo =====
create table grupos_meta (
  codigo text primary key,
  nome text not null,
  ordem int not null,
  ativo boolean not null default true
);
insert into grupos_meta (codigo, nome, ordem) values
  ('instrumentos', 'Instrumentos', 1),
  ('cronotacografo', 'Cronotacógrafo', 2),
  ('qualidade', 'Qualidade', 3),
  ('pre_medidos', 'Produtos pré-medidos', 4),
  ('diversos', 'Diversos', 5);

create table grupo_especies (
  especie text primary key,
  grupo text not null references grupos_meta(codigo)
);
-- CT (cronotacógrafo) é o único mapeamento seguro; o restante a gestão define em "Gestão de produtividade".
insert into grupo_especies (especie, grupo) values ('CT', 'cronotacografo');

create function _grupo_da_especie(_especie text) returns text language sql stable as $$
  select grupo from grupo_especies where upper(especie) = upper(coalesce(_especie, ''))
$$;

-- ===== metas com vigência (somente inclusão) =====
create table metas_grupo (
  id bigint generated always as identity primary key,
  grupo text not null references grupos_meta(codigo),
  meta_mensal int not null check (meta_mensal >= 0),
  meta_semanal int not null check (meta_semanal >= 0),
  vigente_desde date not null,
  criado_em timestamptz not null default now(),
  criado_por uuid,
  unique (grupo, vigente_desde)
);
create trigger metas_imutaveis before update or delete on metas_grupo
  for each row execute function bloquear_alteracao();
-- Metas iniciais do Jurídico (informativas). Cronotacógrafo: 100/semana x 225/mês pede confirmação do Jurídico.
insert into metas_grupo (grupo, meta_mensal, meta_semanal, vigente_desde) values
  ('instrumentos', 90, 23, hoje()),
  ('cronotacografo', 225, 100, hoje()),
  ('qualidade', 45, 12, hoje()),
  ('pre_medidos', 110, 28, hoje()),
  ('diversos', 14, 4, hoje());

insert into parametros (chave, valor) values ('metas_informativas', 'true') on conflict do nothing;
create or replace function definir_parametro(_chave text, _valor text) returns void language plpgsql as $$
declare v text := trim(coalesce(_valor, ''));
begin
  perform exigir_papel('admin');
  if _chave not in ('desconto_vista_percentual', 'gru_codigo_recolhimento', 'gru_unidade_gestora', 'gru_instrucoes', 'especies_com_origem', 'recobranca_dias', 'municipios_rmr', 'metas_informativas') then
    raise exception 'Parâmetro desconhecido';
  end if;
  if _chave = 'desconto_vista_percentual' and (v !~ '^\d{1,2}$' or v::int > 90) then
    raise exception 'O desconto deve ser um número inteiro de 0 a 90';
  end if;
  if _chave = 'especies_com_origem' and v <> '' and v !~ '^[A-Za-z0-9]{1,10}(,[A-Za-z0-9]{1,10})*$' then
    raise exception 'Informe códigos de espécie separados por vírgula (ex.: CT)';
  end if;
  if _chave = 'recobranca_dias' and (v !~ '^\d{1,2}$' or v::int > 60) then
    raise exception 'Informe os dias (número inteiro de 0 a 60)';
  end if;
  if _chave = 'municipios_rmr' then
    if v = '' then raise exception 'Informe ao menos um município'; end if;
    if exists (select 1 from unnest(string_to_array(v, ',')) m where not exists (select 1 from municipios_pe where lower(nome) = lower(trim(m)))) then
      raise exception 'Há município inexistente em Pernambuco na lista da RMR (separe por vírgula, nomes completos)';
    end if;
    v := (select string_agg(mp.nome, ',' order by mp.nome) from municipios_pe mp
           where lower(mp.nome) in (select lower(trim(m)) from unnest(string_to_array(v, ',')) m));
  end if;
  if _chave = 'metas_informativas' and v not in ('true', 'false') then
    raise exception 'Use true ou false';
  end if;
  if length(v) > 1000 then raise exception 'Texto longo demais'; end if;
  update parametros set valor = v, atualizado_em = now(), atualizado_por = app_uid() where chave = _chave;
end $$;

-- ===== histórico de produtividade (somente inclusão) =====
create table historico_produtividade (
  id bigint generated always as identity primary key,
  evento_id bigint not null unique references eventos(id),
  processo_id uuid not null references processos(id),
  usuario_id uuid not null,
  especie text,
  grupo text,                            -- grupo vigente no momento do julgamento (remapear depois não reescreve o passado)
  decisao decisao_julgamento not null,
  valor_multa numeric(12, 2),
  primeiro_julgamento boolean not null,  -- conta para a meta (1x por processo)
  rejulgamento boolean not null,
  data_local date not null,              -- dia em Recife
  semana_inicio date not null,           -- segunda-feira
  mes_inicio date not null,
  registrado_em timestamptz not null default now(),
  check (primeiro_julgamento <> rejulgamento)
);
create index hp_data_idx on historico_produtividade (data_local);
create index hp_usuario_idx on historico_produtividade (usuario_id, data_local);
create index hp_grupo_idx on historico_produtividade (grupo, data_local);
create index hp_processo_idx on historico_produtividade (processo_id, evento_id);
create trigger hp_imutavel before update or delete on historico_produtividade
  for each row execute function bloquear_alteracao();

-- o julgamento e o registro de produtividade acontecem juntos (mesma transação)
create or replace function julgar_processo(_processo_id uuid, _decisao decisao_julgamento, _valor numeric, _fundamentacao text)
returns void language plpgsql as $$
declare p processos; fund text := trim(coalesce(_fundamentacao, '')); ev bigint; primeiro boolean;
begin
  perform exigir_papel('advogado');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.setor_atual <> 'JURIDICO' or p.setor_destino is not null
     or p.situacao not in ('com_defesa', 'sem_defesa', 'julgamento_devolvido') then
    raise exception 'O processo não está apto para julgamento';
  end if;
  if p.especie is null then raise exception 'O processo não tem espécie: corrija antes de julgar'; end if;
  if exists (select 1 from julgadores_especies where usuario_id = app_uid())
     and not exists (select 1 from julgadores_especies where usuario_id = app_uid() and especie = p.especie) then
    raise exception 'Você não está designado para julgar a espécie %', p.especie;
  end if;
  if length(fund) < 10 then raise exception 'Informe a fundamentação da decisão'; end if;
  if _decisao = 'multa' and (_valor is null or _valor <= 0) then raise exception 'Informe o valor da multa'; end if;
  if _decisao = 'arquivamento' and _valor is not null then raise exception 'Arquivamento não tem valor de multa'; end if;

  insert into julgamentos (processo_id, julgador_id, decisao, valor_multa, fundamentacao)
  values (_processo_id, app_uid(), _decisao, _valor, fund)
  on conflict (processo_id) do update set julgador_id = app_uid(), decisao = excluded.decisao,
    valor_multa = excluded.valor_multa, fundamentacao = excluded.fundamentacao, julgado_em = now(),
    assinado_por = null, assinado_em = null, homologado_por = null, homologado_em = null;
  update processos set situacao = 'julgado', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'JULGADO', 'JURIDICO', null,
    (case _decisao when 'multa' then 'Decisão: multa de ' || _brl(_valor) else 'Decisão: arquivamento' end)
    || '. Fundamentação: ' || fund);
  select id into ev from eventos where processo_id = _processo_id and tipo = 'JULGADO' order by id desc limit 1;
  primeiro := not exists (select 1 from historico_produtividade where processo_id = _processo_id);
  insert into historico_produtividade (evento_id, processo_id, usuario_id, especie, grupo, decisao, valor_multa,
                                       primeiro_julgamento, rejulgamento, data_local, semana_inicio, mes_inicio)
  values (ev, _processo_id, app_uid(), p.especie, _grupo_da_especie(p.especie), _decisao, _valor,
          primeiro, not primeiro, hoje(), inicio_semana(hoje()), inicio_mes(hoje()));
end $$;

-- aproveita o que já foi julgado: um registro por evento JULGADO existente
insert into historico_produtividade (evento_id, processo_id, usuario_id, especie, grupo, decisao, valor_multa,
                                     primeiro_julgamento, rejulgamento, data_local, semana_inicio, mes_inicio, registrado_em)
select e.id, e.processo_id, e.usuario_id, p.especie, _grupo_da_especie(p.especie),
       (case when e.observacao like 'Decisão: arquivamento%' then 'arquivamento' else 'multa' end)::decisao_julgamento,
       case when m.v is null then null else ((m.v)[1] || '.' || (m.v)[2])::numeric end,
       row_number() over (partition by e.processo_id order by e.id) = 1,
       row_number() over (partition by e.processo_id order by e.id) > 1,
       (e.criado_em at time zone 'America/Recife')::date,
       inicio_semana((e.criado_em at time zone 'America/Recife')::date),
       inicio_mes((e.criado_em at time zone 'America/Recife')::date),
       e.criado_em
  from eventos e
  join processos p on p.id = e.processo_id
  left join lateral (select regexp_match(e.observacao, 'R\$ ([0-9]+),([0-9]{2})') as v) m on e.observacao like 'Decisão: multa%'
 where e.tipo = 'JULGADO';

-- ===== permissões =====
create function _exigir_leitura_metas() returns void language plpgsql as $$
begin
  if app_uid() is null or not has_any_role(app_uid(), array['advogado', 'homologador', 'juridico', 'gestao', 'admin']::app_role[]) then
    raise exception 'Permissão negada';
  end if;
end $$;

-- ===== alteração de metas e grupos (gestão ou administrador) =====
create function definir_meta_grupo(_grupo text, _meta_mensal int, _meta_semanal int, _vigente_desde date)
returns void language plpgsql as $$
begin
  if app_uid() is null or not has_any_role(app_uid(), array['gestao', 'admin']::app_role[]) then raise exception 'Permissão negada'; end if;
  if not exists (select 1 from grupos_meta where codigo = _grupo and ativo) then raise exception 'Grupo inexistente'; end if;
  if _meta_mensal is null or _meta_semanal is null or _meta_mensal < 0 or _meta_semanal < 0 then raise exception 'Informe metas inteiras, zero ou maiores'; end if;
  if _vigente_desde is null or _vigente_desde < hoje() then
    raise exception 'A vigência não pode ser anterior a hoje: metas só valem para frente e não alteram períodos encerrados';
  end if;
  if exists (select 1 from metas_grupo where grupo = _grupo and vigente_desde = _vigente_desde) then
    raise exception 'Já existe uma meta deste grupo com essa vigência; escolha outra data';
  end if;
  insert into metas_grupo (grupo, meta_mensal, meta_semanal, vigente_desde, criado_por)
  values (_grupo, _meta_mensal, _meta_semanal, _vigente_desde, app_uid());
end $$;

-- _grupo nulo remove o mapeamento da espécie. Vale para os próximos julgamentos; o histórico guarda o grupo da época.
create function definir_grupo_especie(_especie text, _grupo text) returns void language plpgsql as $$
declare esp text := upper(trim(coalesce(_especie, '')));
begin
  if app_uid() is null or not has_any_role(app_uid(), array['gestao', 'admin']::app_role[]) then raise exception 'Permissão negada'; end if;
  if esp = '' then raise exception 'Informe a espécie'; end if;
  if _grupo is null then
    delete from grupo_especies where especie = esp;
  else
    if not exists (select 1 from grupos_meta where codigo = _grupo and ativo) then raise exception 'Grupo inexistente'; end if;
    insert into grupo_especies (especie, grupo) values (esp, _grupo)
    on conflict (especie) do update set grupo = excluded.grupo;
  end if;
end $$;

-- ===== painel coletivo: meta × realizado, semana e mês lado a lado =====
-- Meta do período = a de maior vigência que começa até o último dia do período (mudança dentro do período vale para o período todo;
-- períodos já encerrados não são afetados porque a vigência não pode ser retroativa).
create function painel_metas(_ref date default null)
returns table(
  grupo text, nome text, ordem int,
  semana_inicio date, semana_fim date, mes_inicio date, mes_fim date,
  meta_semanal int, realizado_semana int, meta_mensal int, realizado_mes int,
  pendentes int, rejulgamentos_mes int)
language plpgsql stable as $$
declare
  si date := inicio_semana(coalesce(_ref, hoje()));
  mi date := inicio_mes(coalesce(_ref, hoje()));
  mf date := (inicio_mes(coalesce(_ref, hoje())) + interval '1 month - 1 day')::date;
begin
  perform _exigir_leitura_metas();
  return query
  with g as (
    select gm.codigo, gm.nome, gm.ordem from grupos_meta gm where gm.ativo
    union all
    select '', 'Sem grupo', 999
     where exists (select 1 from historico_produtividade h where coalesce(h.grupo, '') = '' and h.data_local between mi and mf)
        or exists (select 1 from processos p where p.situacao in ('com_defesa', 'sem_defesa', 'julgamento_devolvido') and _grupo_da_especie(p.especie) is null)
  )
  select g.codigo, g.nome, g.ordem, si, si + 6, mi, mf,
    (select m.meta_semanal from metas_grupo m where m.grupo = g.codigo and m.vigente_desde <= si + 6 order by m.vigente_desde desc limit 1),
    (select count(*)::int from historico_produtividade h where h.primeiro_julgamento and coalesce(h.grupo, '') = g.codigo and h.data_local between si and si + 6),
    (select m.meta_mensal from metas_grupo m where m.grupo = g.codigo and m.vigente_desde <= mf order by m.vigente_desde desc limit 1),
    (select count(*)::int from historico_produtividade h where h.primeiro_julgamento and coalesce(h.grupo, '') = g.codigo and h.data_local between mi and mf),
    (select count(*)::int from processos p where p.situacao in ('com_defesa', 'sem_defesa', 'julgamento_devolvido') and coalesce(_grupo_da_especie(p.especie), '') = g.codigo),
    (select count(*)::int from historico_produtividade h where h.rejulgamento and coalesce(h.grupo, '') = g.codigo and h.data_local between mi and mf)
  from g order by g.ordem;
end $$;

-- ===== evolução (dia / semana / mês): realizado × meta =====
-- _grupo nulo = todos os grupos somados; '' = sem grupo.
create function serie_produtividade(_grupo text, _gran text, _desde date, _ate date)
returns table(periodo date, fim date, realizado int, atos int, rejulgamentos int, meta int)
language plpgsql stable as $$
declare ini date;
begin
  perform _exigir_leitura_metas();
  if _gran not in ('dia', 'semana', 'mes') then raise exception 'Granularidade inválida'; end if;
  if _desde is null or _ate is null or _ate < _desde then raise exception 'Período inválido'; end if;
  if (_ate - _desde) > 800 then raise exception 'Período longo demais'; end if;
  ini := case _gran when 'semana' then inicio_semana(_desde) when 'mes' then inicio_mes(_desde) else _desde end;
  return query
  with per as (
    select p::date as i,
           (case _gran when 'dia' then p::date when 'semana' then p::date + 6
                       else (date_trunc('month', p) + interval '1 month - 1 day')::date end) as f
      from generate_series(ini::timestamp, _ate::timestamp,
             (case _gran when 'dia' then interval '1 day' when 'semana' then interval '7 days' else interval '1 month' end)) p
  )
  select per.i, per.f,
    (select count(*)::int from historico_produtividade h where h.primeiro_julgamento and h.data_local between per.i and per.f
        and (_grupo is null or coalesce(h.grupo, '') = _grupo)),
    (select count(*)::int from historico_produtividade h where h.data_local between per.i and per.f
        and (_grupo is null or coalesce(h.grupo, '') = _grupo)),
    (select count(*)::int from historico_produtividade h where h.rejulgamento and h.data_local between per.i and per.f
        and (_grupo is null or coalesce(h.grupo, '') = _grupo)),
    case when _gran = 'dia' then null else
      (select sum(x.v)::int from (
         select (select case when _gran = 'semana' then m.meta_semanal else m.meta_mensal end
                   from metas_grupo m where m.grupo = gm.codigo and m.vigente_desde <= per.f order by m.vigente_desde desc limit 1) as v
           from grupos_meta gm where gm.ativo and (_grupo is null or gm.codigo = _grupo)) x)
    end
  from per order by per.i;
end $$;

-- ===== produtividade individual (privada) e da equipe (só gestão) =====
create function _produtividade_de(_usuario uuid, _ref date)
returns table(hoje_unicos int, hoje_atos int, semana_unicos int, mes_unicos int, mes_atos int,
              mes_rejulgamentos int, mes_devolvidos int, dias_com_julgamento_mes int)
language sql stable as $$
  with b as (select coalesce(_ref, hoje()) as d, inicio_semana(coalesce(_ref, hoje())) as si, inicio_mes(coalesce(_ref, hoje())) as mi,
                    (inicio_mes(coalesce(_ref, hoje())) + interval '1 month - 1 day')::date as mf),
       h as (select * from historico_produtividade where usuario_id = _usuario)
  select
    (select count(*)::int from h, b where h.primeiro_julgamento and h.data_local = b.d),
    (select count(*)::int from h, b where h.data_local = b.d),
    (select count(*)::int from h, b where h.primeiro_julgamento and h.data_local between b.si and b.si + 6),
    (select count(*)::int from h, b where h.primeiro_julgamento and h.data_local between b.mi and b.mf),
    (select count(*)::int from h, b where h.data_local between b.mi and b.mf),
    (select count(*)::int from h, b where h.rejulgamento and h.data_local between b.mi and b.mf),
    -- julgamentos do mês que o homologador devolveu (devolução entre este julgamento e o seguinte)
    (select count(*)::int from h, b where h.data_local between b.mi and b.mf and exists (
        select 1 from eventos e where e.processo_id = h.processo_id and e.tipo = 'DEVOLVIDO'
           and e.setor_origem = 'JURIDICO' and e.setor_destino = 'JURIDICO' and e.id > h.evento_id
           and e.id < coalesce((select min(h2.evento_id) from historico_produtividade h2 where h2.processo_id = h.processo_id and h2.evento_id > h.evento_id), 9223372036854775807))),
    (select count(distinct h.data_local)::int from h, b where h.data_local between b.mi and b.mf)
$$;

create function produtividade_usuario(_usuario uuid, _ref date default null)
returns table(hoje_unicos int, hoje_atos int, semana_unicos int, mes_unicos int, mes_atos int,
              mes_rejulgamentos int, mes_devolvidos int, taxa_devolucao numeric, dias_com_julgamento_mes int)
language plpgsql stable as $$
begin
  -- privacidade no BANCO: cada advogado só vê a si mesmo; a gestão vê todos
  if app_uid() is null or not has_any_role(app_uid(), array['advogado', 'gestao']::app_role[]) then raise exception 'Permissão negada'; end if;
  if _usuario is distinct from app_uid() and not has_role(app_uid(), 'gestao') then raise exception 'Permissão negada'; end if;
  return query
  select t.hoje_unicos, t.hoje_atos, t.semana_unicos, t.mes_unicos, t.mes_atos, t.mes_rejulgamentos, t.mes_devolvidos,
         round(t.mes_devolvidos::numeric / nullif(t.mes_atos, 0), 4), t.dias_com_julgamento_mes
    from _produtividade_de(_usuario, _ref) t;
end $$;

create function produtividade_equipe(_ref date default null)
returns table(usuario_id uuid, nome text, hoje_unicos int, hoje_atos int, semana_unicos int, mes_unicos int, mes_atos int,
              mes_rejulgamentos int, mes_devolvidos int, taxa_devolucao numeric, dias_com_julgamento_mes int)
language plpgsql stable as $$
begin
  perform exigir_papel('gestao');
  return query
  select u.id, coalesce(nullif(u.nome, ''), u.email), t.hoje_unicos, t.hoje_atos, t.semana_unicos, t.mes_unicos, t.mes_atos,
         t.mes_rejulgamentos, t.mes_devolvidos, round(t.mes_devolvidos::numeric / nullif(t.mes_atos, 0), 4), t.dias_com_julgamento_mes
    from usuarios u
    cross join lateral _produtividade_de(u.id, _ref) t
   where u.id in (select ur.user_id from user_roles ur where ur.role = 'advogado')
      or u.id in (select h.usuario_id from historico_produtividade h)
   order by t.mes_unicos desc, 2;
end $$;
