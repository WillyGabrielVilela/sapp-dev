-- SAPP · Ajustes de operação (CCA, listas de saída, Correios).
--  1. CCA classifica a ORIGEM dos processos de espécie CT: "Fiscal IPEM" (segue ao CPMA, como os demais) ou
--     "LABOR" (vai direto ao Jurídico, sem passar pelo CPMA). Espécies configuráveis em Parâmetros.
--  2. Listas de saída: apenas "Correios" e "Veículo IPEM"; as dos Correios são separadas por espécie.
--  3. Desfecho da entrega não pede mais "quem recebeu".
--  4. Código de rastreio dos Correios, por notificação, para acompanhamento.

alter type canal_notificacao add value if not exists 'veiculo_ipem';

insert into parametros (chave, valor) values ('especies_com_origem', 'CT') on conflict do nothing;
create or replace function definir_parametro(_chave text, _valor text) returns void language plpgsql as $$
declare v text := trim(coalesce(_valor, ''));
begin
  perform exigir_papel('admin');
  if _chave not in ('desconto_vista_percentual', 'gru_codigo_recolhimento', 'gru_unidade_gestora', 'gru_instrucoes', 'especies_com_origem') then
    raise exception 'Parâmetro desconhecido';
  end if;
  if _chave = 'desconto_vista_percentual' and (v !~ '^\d{1,2}$' or v::int > 90) then
    raise exception 'O desconto deve ser um número inteiro de 0 a 90';
  end if;
  if _chave = 'especies_com_origem' and v <> '' and v !~ '^[A-Za-z0-9]{1,10}(,[A-Za-z0-9]{1,10})*$' then
    raise exception 'Informe códigos de espécie separados por vírgula (ex.: CT)';
  end if;
  if length(v) > 1000 then raise exception 'Texto longo demais'; end if;
  update parametros set valor = v, atualizado_em = now(), atualizado_por = app_uid() where chave = _chave;
end $$;

alter table processos add column origem_autuante text check (origem_autuante in ('IPEM', 'LABOR'));
alter table itens_importados add column origem_autuante text check (origem_autuante in ('IPEM', 'LABOR'));
alter table listas_saida add column especie text;
alter table notificacoes add column codigo_rastreio text;
create unique index notificacoes_codigo_rastreio_uq on notificacoes (upper(codigo_rastreio)) where codigo_rastreio is not null;

create function _especies_com_origem() returns text[] language sql stable as $$
  select coalesce((select string_to_array(upper(replace(valor, ' ', '')), ',') from parametros where chave = 'especies_com_origem'), '{}'::text[])
$$;

-- ===== 1. origem dos processos CT =====
create function classificar_origem_item(_item_id uuid, _origem text) returns void language plpgsql as $$
declare i record;
begin
  perform exigir_papel('cca');
  if _origem not in ('IPEM', 'LABOR') then raise exception 'Origem inválida: use Fiscal IPEM ou LABOR'; end if;
  select * into i from itens_importados where id = _item_id for update;
  if i is null or i.situacao <> 'pendente' then raise exception 'A linha não está pendente'; end if;
  if (select situacao from arquivos_originais where id = i.arquivo_id) <> 'em_triagem' then raise exception 'Arquivo não está em triagem'; end if;
  if not (upper(coalesce(i.especie, '')) = any(_especies_com_origem())) then
    raise exception 'A origem só se classifica nas espécies: %', array_to_string(_especies_com_origem(), ', ');
  end if;
  if i.origem_autuante is not distinct from _origem then return; end if;
  update itens_importados set origem_autuante = _origem where id = _item_id;
  insert into correcoes (item_id, campo, valor_antigo, valor_novo, usuario_id) values (_item_id, 'origem_autuante', i.origem_autuante, _origem, app_uid());
end $$;

-- marca de uma vez todas as linhas pendentes dessas espécies que ainda não têm origem
create function classificar_origem_arquivo(_arquivo_id uuid, _origem text) returns int language plpgsql as $$
declare n int;
begin
  perform exigir_papel('cca');
  if _origem not in ('IPEM', 'LABOR') then raise exception 'Origem inválida: use Fiscal IPEM ou LABOR'; end if;
  if (select situacao from arquivos_originais where id = _arquivo_id) is distinct from 'em_triagem' then raise exception 'Arquivo não está em triagem'; end if;
  with alvo as (
    update itens_importados set origem_autuante = _origem
     where arquivo_id = _arquivo_id and situacao = 'pendente' and origem_autuante is null
       and upper(coalesce(especie, '')) = any(_especies_com_origem())
    returning id
  ), reg as (
    insert into correcoes (item_id, campo, valor_antigo, valor_novo, usuario_id)
    select id, 'origem_autuante', null, _origem, app_uid() from alvo returning 1
  )
  select count(*) into n from reg;
  return n;
end $$;

create or replace function confirmar_arquivo(_arquivo_id uuid) returns int language plpgsql as $$
declare a record; i record; pid uuid; n int := 0; org text; dest setor;
begin
  perform exigir_papel('cca');
  select * into a from arquivos_originais where id = _arquivo_id for update;
  if a is null or a.situacao <> 'em_triagem' then raise exception 'Arquivo não está em triagem'; end if;
  if a.total_rodape is null or a.total_rodape <> (select count(*) from itens_importados where arquivo_id = _arquivo_id) then
    raise exception 'Quantidade de linhas lidas difere do total do rodapé';
  end if;
  if exists (select 1 from itens_importados where arquivo_id = _arquivo_id and situacao = 'pendente'
     and (numero is null or numero !~ '^\d{5}\.\d{6}/\d{4}-\d{2}$' or abertura is null)) then
    raise exception 'Há itens com número ou data inválidos. Corrija ou descarte antes de confirmar';
  end if;
  if exists (select numero from itens_importados where arquivo_id = _arquivo_id and situacao = 'pendente'
     group by numero having count(*) > 1) then
    raise exception 'Há números duplicados no arquivo. Descarte as duplicatas';
  end if;
  if exists (select 1 from itens_importados where arquivo_id = _arquivo_id and situacao = 'pendente'
     and origem_autuante is null and upper(coalesce(especie, '')) = any(_especies_com_origem())) then
    raise exception 'Classifique a origem (Fiscal IPEM ou LABOR) dos processos das espécies: %', array_to_string(_especies_com_origem(), ', ');
  end if;
  for i in select * from itens_importados where arquivo_id = _arquivo_id and situacao = 'pendente' order by pagina, linha loop
    if exists (select 1 from processos where numero = i.numero) then
      update itens_importados set situacao = 'descartado', alertas = array_append(alertas, 'Já cadastrado na base') where id = i.id;
      continue;
    end if;
    org := case when upper(coalesce(i.especie, '')) = any(_especies_com_origem()) then i.origem_autuante else null end;
    dest := case when org = 'LABOR' then 'JURIDICO'::setor else 'CPMA'::setor end;
    insert into processos (numero, abertura, especie, proprietario, setor_atual, setor_destino, situacao, arquivo_id, responsavel_atual, origem_autuante)
    values (i.numero, i.abertura, i.especie, i.proprietario, 'CCA', dest,
            case when dest = 'JURIDICO' then 'aguardando_juridico'::situacao_processo else 'aguardando_cpma'::situacao_processo end,
            _arquivo_id, app_uid(), org)
    returning id into pid;
    perform _evento(pid, 'IMPORTADO', null, 'CCA', 'Arquivo ' || a.nome || ' — pág. ' || i.pagina || ', linha ' || i.linha);
    perform _evento(pid, 'CONFERIDO', 'CCA', null, case when org is null then null else 'Origem: ' || (case org when 'LABOR' then 'LABOR' else 'Fiscal IPEM' end) end);
    perform _evento(pid, 'ENCAMINHADO', 'CCA', dest, case when org = 'LABOR' then 'Origem LABOR: segue direto ao Jurídico, sem passar pelo CPMA' else null end);
    update itens_importados set situacao = 'confirmado', processo_id = pid where id = i.id;
    n := n + 1;
  end loop;
  update arquivos_originais set situacao = 'confirmado' where id = _arquivo_id;
  return n;
end $$;

-- ===== 2. listas de saída: Correios (por espécie) e Veículo IPEM =====
create or replace function criar_lista_saida(_processos uuid[], _canal canal_notificacao, _data date, _titulo text default null)
returns uuid language plpgsql as $$
declare lid uuid; n int; p record; feitos int := 0; rotulo text; esp text; k int;
begin
  perform exigir_papel('juridico');
  if _canal not in ('correios', 'veiculo_ipem') then raise exception 'As listas de saída usam apenas Correios ou Veículo IPEM'; end if;
  if _processos is null or cardinality(_processos) = 0 then raise exception 'Selecione ao menos um processo'; end if;
  if (select count(distinct x) from unnest(_processos) x) <> cardinality(_processos) then
    raise exception 'Há processos repetidos na seleção';
  end if;
  if _data is null or _data > hoje() then raise exception 'A data de saída não pode ser futura'; end if;
  if _canal = 'correios' then
    select count(distinct coalesce(especie, '')), max(especie) into k, esp from processos where id = any(_processos);
    if k > 1 then raise exception 'As listas dos Correios são separadas por espécie: crie uma lista para cada espécie'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('sapp:lista:' || _data::text));
  select coalesce(max(numero_dia), 0) + 1 into n from listas_saida where data = _data;
  insert into listas_saida (data, numero_dia, canal, titulo, especie, criada_por)
  values (_data, n, _canal, nullif(trim(_titulo), ''), esp, app_uid()) returning id into lid;
  rotulo := 'Lista ' || _dmy(_data) || ' nº ' || n || ' — ' || (case _canal when 'correios' then 'Correios' else 'Veículo IPEM' end)
    || coalesce(' (espécie ' || esp || ')', '');
  for p in select * from processos where id = any(_processos) order by numero for update loop
    if p.setor_atual <> 'JURIDICO' or p.setor_destino is not null
       or p.situacao not in ('protocolado_juridico', 'notificacao_frustrada') then
      raise exception 'O processo % não está apto para notificação (precisa estar protocolado, ou com notificação frustrada)', p.numero;
    end if;
    insert into notificacoes (processo_id, lista_id, canal, data_saida, criada_por)
    values (p.id, lid, _canal, _data, app_uid());
    update processos set situacao = 'notificacao_enviada', updated_at = now() where id = p.id;
    perform _evento(p.id, 'NOTIFICADO', 'JURIDICO', null, rotulo);
    feitos := feitos + 1;
  end loop;
  if feitos <> cardinality(_processos) then raise exception 'Algum processo da seleção não existe'; end if;
  return lid;
end $$;

-- Correios: uma lista por espécie, numa só operação. Veículo IPEM: uma lista única.
create function criar_listas_saida(_processos uuid[], _canal canal_notificacao, _data date, _titulo text default null)
returns uuid[] language plpgsql as $$
declare ids uuid[] := '{}'; g record;
begin
  perform exigir_papel('juridico');
  if _processos is null or cardinality(_processos) = 0 then raise exception 'Selecione ao menos um processo'; end if;
  if _canal = 'correios' then
    if (select count(*) from processos where id = any(_processos)) <> cardinality(_processos) then
      raise exception 'Algum processo da seleção não existe';
    end if;
    for g in select array_agg(id order by numero) as ps from processos where id = any(_processos)
             group by coalesce(especie, '') order by coalesce(especie, '') loop
      ids := ids || criar_lista_saida(g.ps, _canal, _data, _titulo);
    end loop;
  else
    ids := array[criar_lista_saida(_processos, _canal, _data, _titulo)];
  end if;
  return ids;
end $$;

-- ===== 3. desfecho sem "quem recebeu" =====
drop function registrar_resultado_notificacao(uuid, resultado_notificacao, date, text, text);
create function registrar_resultado_notificacao(_notificacao_id uuid, _resultado resultado_notificacao, _data date, _obs text default null)
returns void language plpgsql as $$
declare n notificacoes; p processos; venc date; rotulo text;
begin
  perform exigir_papel('juridico');
  select * into n from notificacoes where id = _notificacao_id for update;
  if n.id is null then raise exception 'Notificação não encontrada'; end if;
  if n.resultado <> 'pendente' then raise exception 'O desfecho desta notificação já foi registrado'; end if;
  if _resultado = 'pendente' then raise exception 'Informe o desfecho: entregue, devolvido, recusado ou mudou-se'; end if;
  if _data is null then raise exception 'Informe a data'; end if;
  if _data > hoje() then raise exception 'A data não pode ser futura'; end if;
  if _data < n.data_saida then raise exception 'A data não pode ser anterior à saída da lista (%)', _dmy(n.data_saida); end if;
  select * into p from processos where id = n.processo_id for update;
  if p.situacao <> 'notificacao_enviada' then raise exception 'O processo não está aguardando o desfecho da notificação'; end if;

  update notificacoes set resultado = _resultado, data_resultado = _data, observacao = nullif(trim(_obs), ''),
    resultado_por = app_uid(), resultado_em = now()
  where id = _notificacao_id;

  if _resultado = 'entregue' then
    venc := prazo_defesa(_data);
    update processos set ciencia_em = _data, vencimento_defesa = venc, situacao = 'aguardando_defesa', updated_at = now()
    where id = p.id;
    perform _evento(p.id, 'CIENCIA_REGISTRADA', 'JURIDICO', null,
      'Entregue em ' || _dmy(_data) || '. Prazo de defesa até ' || _dmy(venc) || coalesce('. ' || nullif(trim(_obs), ''), ''));
  else
    rotulo := case _resultado when 'devolvido' then 'Devolvida' when 'recusado' then 'Recusada' else 'Destinatário mudou-se' end;
    update processos set situacao = 'notificacao_frustrada', updated_at = now() where id = p.id;
    perform _evento(p.id, 'NOTIFICACAO_FRUSTRADA', 'JURIDICO', null,
      rotulo || ' em ' || _dmy(_data) || coalesce('. ' || nullif(trim(_obs), ''), ''));
  end if;
end $$;

-- ===== 4. código de rastreio dos Correios =====
create function registrar_codigo_rastreio(_notificacao_id uuid, _codigo text) returns void language plpgsql as $$
declare n notificacoes; c text := upper(regexp_replace(coalesce(_codigo, ''), '\s', '', 'g'));
begin
  perform exigir_papel('juridico');
  select * into n from notificacoes where id = _notificacao_id for update;
  if n.id is null then raise exception 'Notificação não encontrada'; end if;
  if n.canal <> 'correios' then raise exception 'Só as notificações pelos Correios têm código de rastreio'; end if;
  if c !~ '^[A-Z]{2}\d{9}[A-Z]{2}$' then
    raise exception 'Código de rastreio inválido: use o formato dos Correios (2 letras, 9 números, 2 letras; ex.: AB123456789BR)';
  end if;
  if exists (select 1 from notificacoes where upper(codigo_rastreio) = c and id <> _notificacao_id) then
    raise exception 'O código % já está registrado em outra notificação', c;
  end if;
  if n.codigo_rastreio is not distinct from c then return; end if;
  if n.codigo_rastreio is not null then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id)
    values (n.processo_id, 'codigo_rastreio', n.codigo_rastreio, c, app_uid());
  end if;
  update notificacoes set codigo_rastreio = c where id = _notificacao_id;
  perform _evento(n.processo_id, 'OBSERVACAO', 'JURIDICO', null, 'Código de rastreio dos Correios: ' || c);
end $$;
