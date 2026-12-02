-- SAPP · Homologação em etapa única + sistema de recobrança (diferente da dívida ativa).
--
-- 1) A HOMOLOGAÇÃO É DO PRESIDENTE: o homologador (qualquer pessoa com esse perfil, inclusive quem julgou)
--    homologa/encaminha ao Presidente e pronto. Acabou a etapa extra de "assinatura do Presidente".
--      julgado ──homologar──► homologado (com os advogados para a GRU)   |  arquivamento ──► arquivado
-- 2) RECOBRANÇA ≠ DÍVIDA ATIVA. GRU vencida e não paga há N dias (parâmetro, padrão 5) entra AUTOMATICAMENTE no
--    repositório de recobrança do mês (jan–dez). Da recobrança o processo vai a "pago" ou à dívida ativa.
--      gru_gerada ─(vencida há N dias)► em_recobranca ─► pago | divida_ativa

-- ===== 1. homologação única =====
alter table julgamentos add column homologacao_data date;
update julgamentos set homologacao_data = coalesce(assinatura_data, (homologado_em at time zone 'America/Recife')::date)
 where homologado_em is not null;

insert into eventos (processo_id, tipo, setor_origem, usuario_id, observacao)
select id, 'OBSERVACAO', 'JURIDICO', '00000000-0000-0000-0000-000000000000',
       'Etapas simplificadas: a homologação é do Presidente e não há mais registro de assinatura separado'
  from processos where situacao in ('homologado', 'assinado_presidente');
update processos set situacao = 'arquivado'
 where situacao = 'homologado' and id in (select processo_id from julgamentos where decisao = 'arquivamento');
update processos set situacao = 'homologado' where situacao = 'assinado_presidente';

drop function assinar_presidente(uuid, text, date);
drop function homologar_processo(uuid, text);
create function homologar_processo(_processo_id uuid, _obs text default null, _data date default null)
returns void language plpgsql as $$
declare p processos; j julgamentos; d date := coalesce(_data, hoje());
begin
  perform exigir_papel('homologador');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.situacao <> 'julgado' then raise exception 'O processo não está aguardando homologação'; end if;
  select * into j from julgamentos where processo_id = _processo_id;
  if d > hoje() then raise exception 'A data da homologação não pode ser futura'; end if;
  if d < (j.julgado_em at time zone 'America/Recife')::date then
    raise exception 'A homologação não pode ser anterior ao julgamento (%)', _dmy((j.julgado_em at time zone 'America/Recife')::date);
  end if;
  update julgamentos set homologado_por = app_uid(), homologado_em = now(), homologacao_data = d where processo_id = _processo_id;
  update processos set updated_at = now(),
    situacao = case when j.decisao = 'arquivamento' then 'arquivado'::situacao_processo else 'homologado'::situacao_processo end
   where id = _processo_id;
  perform _evento(_processo_id, 'HOMOLOGADO', 'JURIDICO', null,
    'Homologado pelo Presidente em ' || _dmy(d) || ' (registrado pelo homologador). '
    || coalesce(nullif(trim(_obs), '') || '. ', '')
    || (case when j.decisao = 'arquivamento' then 'Arquivamento: processo encerrado, sem GRU.'
             else 'Segue para os advogados gerarem a GRU.' end));
end $$;

create or replace function devolver_julgamento(_processo_id uuid, _obs text) returns void language plpgsql as $$
declare p processos;
begin
  if _obs is null or length(trim(_obs)) < 5 then raise exception 'A devolução exige uma justificativa'; end if;
  select * into p from processos where id = _processo_id for update;
  if p.id is null then raise exception 'Processo não encontrado'; end if;
  if p.situacao <> 'julgado' then raise exception 'O processo não está aguardando homologação'; end if;
  perform exigir_papel('homologador');
  update julgamentos set assinado_por = null, assinado_em = null, assinatura_data = null,
    homologado_por = null, homologado_em = null, homologacao_data = null where processo_id = _processo_id;
  update processos set situacao = 'julgamento_devolvido', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'DEVOLVIDO', 'JURIDICO', 'JURIDICO', 'Devolvido ao julgamento: ' || trim(_obs));
end $$;

-- a GRU agora parte do processo homologado
create or replace function registrar_gru(_processo_id uuid, _numero_gru text, _vencimento date, _obs text default null)
returns void language plpgsql as $$
declare p processos; j julgamentos; num text := trim(coalesce(_numero_gru, '')); pct int; v numeric; vd numeric;
begin
  perform exigir_papel('advogado');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.situacao <> 'homologado' then
    raise exception 'O processo não está aguardando a GRU (precisa estar homologado)';
  end if;
  select * into j from julgamentos where processo_id = _processo_id;
  if j.decisao <> 'multa' or j.valor_multa is null then raise exception 'Só há GRU para decisão de multa'; end if;
  if length(num) < 3 then raise exception 'Informe o número da GRU'; end if;
  if exists (select 1 from grus where lower(numero_gru) = lower(num)) then raise exception 'Este número de GRU já está registrado em outro processo'; end if;
  if _vencimento is null or _vencimento < hoje() then raise exception 'O vencimento da GRU não pode ser anterior a hoje'; end if;
  select valor::int into pct from parametros where chave = 'desconto_vista_percentual';
  v := j.valor_multa;
  vd := round(v * (100 - pct) / 100.0, 2);
  insert into grus (processo_id, numero_gru, valor, desconto_percentual, valor_com_desconto, vencimento, emitida_por)
  values (_processo_id, num, v, pct, vd, _vencimento, app_uid());
  update processos set situacao = 'gru_gerada', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'GRU_REGISTRADA', 'JURIDICO', null,
    'GRU ' || num || ' · valor ' || _brl(v) || ' · à vista com ' || pct || '% de desconto: ' || _brl(vd)
    || ' · vencimento ' || _dmy(_vencimento) || coalesce('. ' || nullif(trim(_obs), ''), ''));
end $$;

-- ===== 2. recobrança =====
insert into parametros (chave, valor) values ('recobranca_dias', '5') on conflict do nothing;
create or replace function definir_parametro(_chave text, _valor text) returns void language plpgsql as $$
declare v text := trim(coalesce(_valor, ''));
begin
  perform exigir_papel('admin');
  if _chave not in ('desconto_vista_percentual', 'gru_codigo_recolhimento', 'gru_unidade_gestora', 'gru_instrucoes', 'especies_com_origem', 'recobranca_dias') then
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
  if length(v) > 1000 then raise exception 'Texto longo demais'; end if;
  update parametros set valor = v, atualizado_em = now(), atualizado_por = app_uid() where chave = _chave;
end $$;

create function _recobranca_dias() returns int language sql stable as $$
  select coalesce((select valor::int from parametros where chave = 'recobranca_dias'), 5)
$$;

-- repositório mensal: o mês é o da data em que o processo ficou elegível (vencimento + N dias, ou o dia do envio manual)
create table recobrancas (
  processo_id uuid primary key references processos(id),
  elegivel_em date not null,
  ano int not null,
  mes int not null check (mes between 1 and 12),
  automatica boolean not null,
  registrada_em timestamptz not null default now(),
  registrada_por uuid
);
create index recobrancas_ano_mes_idx on recobrancas (ano, mes);

create or replace function registrar_pagamento_gru(_processo_id uuid, _data date, _valor numeric, _com_desconto boolean, _obs text default null)
returns void language plpgsql as $$
declare p processos; g grus; esperado numeric; aviso text := '';
begin
  perform exigir_papel('advogado');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.situacao not in ('gru_gerada', 'em_recurso', 'em_recobranca', 'divida_ativa') then
    raise exception 'O processo não está em etapa de pagamento da GRU';
  end if;
  select * into g from grus where processo_id = _processo_id;
  if g.processo_id is null then raise exception 'Processo sem GRU registrada'; end if;
  if _data is null or _data > hoje() then raise exception 'A data do pagamento não pode ser futura'; end if;
  if _valor is null or _valor <= 0 then raise exception 'Informe o valor pago'; end if;
  esperado := case when coalesce(_com_desconto, false) then g.valor_com_desconto else g.valor end;
  if _valor <> esperado then
    aviso := ' — ATENÇÃO: valor diferente do esperado (' || _brl(esperado) || ')';
  end if;
  update grus set pago_em = _data, valor_pago = _valor, pago_com_desconto = coalesce(_com_desconto, false),
    pagamento_obs = nullif(trim(_obs), ''), pagamento_por = app_uid() where processo_id = _processo_id;
  update processos set situacao = 'pago', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'PAGAMENTO_REGISTRADO', 'JURIDICO', null,
    'GRU ' || g.numero_gru || ' paga em ' || _dmy(_data) || ': ' || _brl(_valor)
    || (case when coalesce(_com_desconto, false) then ' (à vista, com desconto)' else '' end) || aviso
    || coalesce('. ' || nullif(trim(_obs), ''), ''));
end $$;

-- Envio MANUAL à recobrança (GRU vencida, ou recurso encerrado sem pagamento). Substitui "classificar como não pago".
drop function classificar_nao_pago(uuid, text);
create function enviar_recobranca(_processo_id uuid, _obs text default null) returns void language plpgsql as $$
declare p processos; g grus; mot text := nullif(trim(_obs), '');
begin
  perform exigir_papel('advogado');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.situacao not in ('gru_gerada', 'em_recurso') then
    raise exception 'O processo não está aguardando classificação da GRU';
  end if;
  select * into g from grus where processo_id = _processo_id;
  if p.situacao = 'gru_gerada' and g.vencimento >= hoje() then
    raise exception 'A GRU vence em %. Só é possível enviar à recobrança depois do vencimento', _dmy(g.vencimento);
  end if;
  if p.situacao = 'em_recurso' and (mot is null or length(mot) < 5) then
    raise exception 'Informe o resultado do recurso que leva à recobrança';
  end if;
  insert into recobrancas (processo_id, elegivel_em, ano, mes, automatica, registrada_por)
  values (_processo_id, hoje(), extract(year from hoje())::int, extract(month from hoje())::int, false, app_uid());
  update processos set situacao = 'em_recobranca', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'ENVIADO_RECOBRANCA', 'JURIDICO', null,
    'GRU ' || g.numero_gru || ' (vencimento ' || _dmy(g.vencimento) || ') não paga: enviada ao repositório de recobrança de '
    || lpad(extract(month from hoje())::int::text, 2, '0') || '/' || extract(year from hoje())::int || coalesce('. ' || mot, ''));
end $$;

-- Entrada AUTOMÁTICA: GRU vencida e não paga há N dias cai sozinha no repositório do mês. Registrada como ação do "Sistema".
-- Chamada pelo servidor sempre que processos/recobrança são listados. Processo em recurso não entra (o recurso suspende a cobrança).
create function enviar_recobrancas_vencidas() returns int language plpgsql as $$
declare n int;
begin
  with v as (
    select p.id, g.numero_gru, g.vencimento, (g.vencimento + _recobranca_dias()) as elegivel
      from processos p join grus g on g.processo_id = p.id
     where p.situacao = 'gru_gerada' and g.pago_em is null and hoje() >= g.vencimento + _recobranca_dias()
  ), u as (
    update processos set situacao = 'em_recobranca', updated_at = now() from v where processos.id = v.id
    returning v.id, v.numero_gru, v.vencimento, v.elegivel
  ), r as (
    insert into recobrancas (processo_id, elegivel_em, ano, mes, automatica)
    select id, elegivel, extract(year from elegivel)::int, extract(month from elegivel)::int, true from u
    returning 1
  ), e as (
    insert into eventos (processo_id, tipo, setor_origem, usuario_id, observacao)
    select id, 'ENVIADO_RECOBRANCA', 'JURIDICO', '00000000-0000-0000-0000-000000000000',
           'GRU ' || numero_gru || ' vencida em ' || _dmy(vencimento) || ' e não paga há ' || _recobranca_dias()
           || ' dias: entrou automaticamente no repositório de recobrança de '
           || lpad(extract(month from elegivel)::int::text, 2, '0') || '/' || extract(year from elegivel)::int
    from u returning 1
  )
  select count(*) into n from r;
  return n;
end $$;

create function encaminhar_divida_ativa(_processo_id uuid, _obs text default null) returns void language plpgsql as $$
declare p processos; g grus;
begin
  perform exigir_papel('advogado');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.situacao <> 'em_recobranca' then raise exception 'O processo não está em recobrança'; end if;
  select * into g from grus where processo_id = _processo_id;
  update processos set situacao = 'divida_ativa', updated_at = now() where id = _processo_id;
  perform _evento(_processo_id, 'ENVIADO_DIVIDA_ATIVA', 'JURIDICO', null,
    'GRU ' || g.numero_gru || ' não recuperada na recobrança: encaminhado à dívida ativa' || coalesce('. ' || nullif(trim(_obs), ''), ''));
end $$;

-- A antiga listagem "não pago" passa a ser a recobrança (a dívida ativa é a etapa seguinte).
insert into recobrancas (processo_id, elegivel_em, ano, mes, automatica)
select id, hoje(), extract(year from hoje())::int, extract(month from hoje())::int, false from processos where situacao = 'nao_pago';
insert into eventos (processo_id, tipo, setor_origem, usuario_id, observacao)
select id, 'OBSERVACAO', 'JURIDICO', '00000000-0000-0000-0000-000000000000', 'Reclassificado: o antigo "não pago" agora é a recobrança (a dívida ativa é a etapa seguinte)'
  from processos where situacao = 'nao_pago';
update processos set situacao = 'em_recobranca' where situacao = 'nao_pago';
