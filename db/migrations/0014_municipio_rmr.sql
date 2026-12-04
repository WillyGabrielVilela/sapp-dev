-- SAPP · Município do processo (Pernambuco) e bairro só na Região Metropolitana do Recife.
-- O município sai de uma lista fechada (os 185 de PE, base IBGE). Se for da RMR, o bairro é obrigatório;
-- fora da RMR o bairro não se registra. A RMR tem 14 municípios desde a Lei Complementar 426/2020 (Goiana saiu);
-- a lista é um parâmetro, ajustável pelo administrador.

create table municipios_pe (nome text primary key, codigo_ibge int not null unique);
insert into municipios_pe (nome, codigo_ibge) values
  ('Abreu e Lima', 2600054),
  ('Afogados da Ingazeira', 2600104),
  ('Afrânio', 2600203),
  ('Agrestina', 2600302),
  ('Alagoinha', 2600609),
  ('Aliança', 2600708),
  ('Altinho', 2600807),
  ('Amaraji', 2600906),
  ('Angelim', 2601003),
  ('Araripina', 2601102),
  ('Araçoiaba', 2601052),
  ('Arcoverde', 2601201),
  ('Barra de Guabiraba', 2601300),
  ('Barreiros', 2601409),
  ('Belo Jardim', 2601706),
  ('Belém de Maria', 2601508),
  ('Belém do São Francisco', 2601607),
  ('Betânia', 2601805),
  ('Bezerros', 2601904),
  ('Bodocó', 2602001),
  ('Bom Conselho', 2602100),
  ('Bom Jardim', 2602209),
  ('Bonito', 2602308),
  ('Brejinho', 2602506),
  ('Brejo da Madre de Deus', 2602605),
  ('Brejão', 2602407),
  ('Buenos Aires', 2602704),
  ('Buíque', 2602803),
  ('Cabo de Santo Agostinho', 2602902),
  ('Cabrobó', 2603009),
  ('Cachoeirinha', 2603108),
  ('Caetés', 2603207),
  ('Calumbi', 2603405),
  ('Calçado', 2603306),
  ('Camaragibe', 2603454),
  ('Camocim de São Félix', 2603504),
  ('Camutanga', 2603603),
  ('Canhotinho', 2603702),
  ('Capoeiras', 2603801),
  ('Carnaubeira da Penha', 2603926),
  ('Carnaíba', 2603900),
  ('Carpina', 2604007),
  ('Caruaru', 2604106),
  ('Casinhas', 2604155),
  ('Catende', 2604205),
  ('Cedro', 2604304),
  ('Chã de Alegria', 2604403),
  ('Chã Grande', 2604502),
  ('Condado', 2604601),
  ('Correntes', 2604700),
  ('Cortês', 2604809),
  ('Cumaru', 2604908),
  ('Cupira', 2605004),
  ('Custódia', 2605103),
  ('Dormentes', 2605152),
  ('Escada', 2605202),
  ('Exu', 2605301),
  ('Feira Nova', 2605400),
  ('Fernando de Noronha', 2605459),
  ('Ferreiros', 2605509),
  ('Flores', 2605608),
  ('Floresta', 2605707),
  ('Frei Miguelinho', 2605806),
  ('Gameleira', 2605905),
  ('Garanhuns', 2606002),
  ('Glória do Goitá', 2606101),
  ('Goiana', 2606200),
  ('Granito', 2606309),
  ('Gravatá', 2606408),
  ('Iati', 2606507),
  ('Ibimirim', 2606606),
  ('Ibirajuba', 2606705),
  ('Igarassu', 2606804),
  ('Iguaracy', 2606903),
  ('Ilha de Itamaracá', 2607604),
  ('Inajá', 2607000),
  ('Ingazeira', 2607109),
  ('Ipojuca', 2607208),
  ('Ipubi', 2607307),
  ('Itacuruba', 2607406),
  ('Itambé', 2607653),
  ('Itapetim', 2607703),
  ('Itapissuma', 2607752),
  ('Itaquitinga', 2607802),
  ('Itaíba', 2607505),
  ('Jaboatão dos Guararapes', 2607901),
  ('Jaqueira', 2607950),
  ('Jataúba', 2608008),
  ('Jatobá', 2608057),
  ('Joaquim Nabuco', 2608206),
  ('João Alfredo', 2608107),
  ('Jucati', 2608255),
  ('Jupi', 2608305),
  ('Jurema', 2608404),
  ('Lagoa de Itaenga', 2608503),
  ('Lagoa do Carro', 2608453),
  ('Lagoa do Ouro', 2608602),
  ('Lagoa dos Gatos', 2608701),
  ('Lagoa Grande', 2608750),
  ('Lajedo', 2608800),
  ('Limoeiro', 2608909),
  ('Macaparana', 2609006),
  ('Machados', 2609105),
  ('Manari', 2609154),
  ('Maraial', 2609204),
  ('Mirandiba', 2609303),
  ('Moreilândia', 2614303),
  ('Moreno', 2609402),
  ('Nazaré da Mata', 2609501),
  ('Olinda', 2609600),
  ('Orobó', 2609709),
  ('Orocó', 2609808),
  ('Ouricuri', 2609907),
  ('Palmares', 2610004),
  ('Palmeirina', 2610103),
  ('Panelas', 2610202),
  ('Paranatama', 2610301),
  ('Parnamirim', 2610400),
  ('Passira', 2610509),
  ('Paudalho', 2610608),
  ('Paulista', 2610707),
  ('Pedra', 2610806),
  ('Pesqueira', 2610905),
  ('Petrolina', 2611101),
  ('Petrolândia', 2611002),
  ('Pombos', 2611309),
  ('Poção', 2611200),
  ('Primavera', 2611408),
  ('Quipapá', 2611507),
  ('Quixaba', 2611533),
  ('Recife', 2611606),
  ('Riacho das Almas', 2611705),
  ('Ribeirão', 2611804),
  ('Rio Formoso', 2611903),
  ('Sairé', 2612000),
  ('Salgadinho', 2612109),
  ('Salgueiro', 2612208),
  ('Saloá', 2612307),
  ('Sanharó', 2612406),
  ('Santa Cruz', 2612455),
  ('Santa Cruz da Baixa Verde', 2612471),
  ('Santa Cruz do Capibaribe', 2612505),
  ('Santa Filomena', 2612554),
  ('Santa Maria da Boa Vista', 2612604),
  ('Santa Maria do Cambucá', 2612703),
  ('Santa Terezinha', 2612802),
  ('Serra Talhada', 2613909),
  ('Serrita', 2614006),
  ('Sertânia', 2614105),
  ('Sirinhaém', 2614204),
  ('Solidão', 2614402),
  ('Surubim', 2614501),
  ('São Benedito do Sul', 2612901),
  ('São Bento do Una', 2613008),
  ('São Caetano', 2613107),
  ('São Joaquim do Monte', 2613305),
  ('São José da Coroa Grande', 2613404),
  ('São José do Belmonte', 2613503),
  ('São José do Egito', 2613602),
  ('São João', 2613206),
  ('São Lourenço da Mata', 2613701),
  ('São Vicente Ferrer', 2613800),
  ('Tabira', 2614600),
  ('Tacaimbó', 2614709),
  ('Tacaratu', 2614808),
  ('Tamandaré', 2614857),
  ('Taquaritinga do Norte', 2615003),
  ('Terezinha', 2615102),
  ('Terra Nova', 2615201),
  ('Timbaúba', 2615300),
  ('Toritama', 2615409),
  ('Tracunhaém', 2615508),
  ('Trindade', 2615607),
  ('Triunfo', 2615706),
  ('Tupanatinga', 2615805),
  ('Tuparetama', 2615904),
  ('Venturosa', 2616001),
  ('Verdejante', 2616100),
  ('Vertente do Lério', 2616183),
  ('Vertentes', 2616209),
  ('Vicência', 2616308),
  ('Vitória de Santo Antão', 2616407),
  ('Xexéu', 2616506),
  ('Água Preta', 2600401),
  ('Águas Belas', 2600500);

alter table processos add column municipio text references municipios_pe(nome);

insert into parametros (chave, valor) values ('municipios_rmr', 'Abreu e Lima,Araçoiaba,Cabo de Santo Agostinho,Camaragibe,Igarassu,Ilha de Itamaracá,Ipojuca,Itapissuma,Jaboatão dos Guararapes,Moreno,Olinda,Paulista,Recife,São Lourenço da Mata') on conflict do nothing;
create function _municipios_rmr() returns text[] language sql stable as $$
  select coalesce((select string_to_array(lower(valor), ',') from parametros where chave = 'municipios_rmr'), '{}'::text[])
$$;

create or replace function definir_parametro(_chave text, _valor text) returns void language plpgsql as $$
declare v text := trim(coalesce(_valor, ''));
begin
  perform exigir_papel('admin');
  if _chave not in ('desconto_vista_percentual', 'gru_codigo_recolhimento', 'gru_unidade_gestora', 'gru_instrucoes', 'especies_com_origem', 'recobranca_dias', 'municipios_rmr') then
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
  if length(v) > 1000 then raise exception 'Texto longo demais'; end if;
  update parametros set valor = v, atualizado_em = now(), atualizado_por = app_uid() where chave = _chave;
end $$;

create function _normalizar_local(_municipio text, _bairro text, out mun text, out bai text) language plpgsql as $$
declare rmr boolean;
begin
  mun := (select nome from municipios_pe where lower(nome) = lower(trim(coalesce(_municipio, ''))));
  if mun is null then
    if nullif(trim(coalesce(_municipio, '')), '') is null then raise exception 'Informe o município (Pernambuco)'; end if;
    raise exception 'O município "%" não existe na lista de Pernambuco', trim(_municipio);
  end if;
  rmr := lower(mun) = any(_municipios_rmr());
  bai := nullif(trim(coalesce(_bairro, '')), '');
  if rmr and bai is null then raise exception 'Informe o bairro (% pertence à Região Metropolitana do Recife)', mun; end if;
  if not rmr then bai := null; end if;  -- fora da RMR não se registra bairro
end $$;

drop function protocolar_processo(uuid, text, text, text, text, text);
create function protocolar_processo(
  _processo_id uuid, _numero_ai text, _documento text, _nome_fantasia text, _municipio text, _bairro text, _obs text default null
) returns text language plpgsql as $$
declare
  p processos; prot text; outro text; loc record;
  ai text := nullif(trim(_numero_ai), '');
  doc text := nullif(upper(regexp_replace(coalesce(_documento, ''), '[^0-9A-Za-z]', '', 'g')), '');
begin
  perform exigir_papel('juridico');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.setor_atual <> 'JURIDICO' or p.setor_destino is not null or p.situacao <> 'recebido_juridico' then
    raise exception 'O processo precisa estar recebido pelo Jurídico e ainda não protocolado';
  end if;
  if ai is not null and ai !~ '^\d{7}$' then raise exception 'O nº do auto de infração (AI) deve ter 7 dígitos'; end if;
  if ai is not null then
    select numero into outro from processos where numero_ai = ai and id <> _processo_id;
    if outro is not null then raise exception 'O AI % já está vinculado ao processo %', ai, outro; end if;
  end if;
  if doc is not null and doc !~ '^(\d{11}|[A-Z0-9]{12}\d{2})$' then raise exception 'CPF deve ter 11 dígitos e CNPJ, 14 caracteres (os 2 últimos numéricos)'; end if;
  loc := _normalizar_local(_municipio, _bairro);
  prot := proximo_protocolo();
  update processos set numero_ai = ai, documento_autuado = doc,
    nome_fantasia = nullif(trim(_nome_fantasia), ''), municipio = loc.mun, bairro = loc.bai,
    protocolo_juridico = prot, protocolado_em = now(), protocolado_por = app_uid(),
    situacao = 'protocolado_juridico', updated_at = now()
  where id = _processo_id;
  perform _evento(_processo_id, 'PROTOCOLADO', 'JURIDICO', null,
    'Protocolo ' || prot || (case when ai is null then ' — AI não informado' else '; AI ' || ai end)
    || coalesce('. ' || nullif(trim(_obs), ''), ''));
  return prot;
end $$;

drop function atualizar_dados_notificacao(uuid, text, text, text, text);
create function atualizar_dados_notificacao(
  _processo_id uuid, _numero_ai text, _documento text, _nome_fantasia text, _municipio text, _bairro text
) returns void language plpgsql as $$
declare
  p processos; outro text; loc record;
  ai text := nullif(trim(_numero_ai), '');
  doc text := nullif(upper(regexp_replace(coalesce(_documento, ''), '[^0-9A-Za-z]', '', 'g')), '');
  fan text := nullif(trim(_nome_fantasia), '');
begin
  perform exigir_papel('juridico');
  select * into p from processos where id = _processo_id for update;
  if p.id is null or p.setor_atual <> 'JURIDICO'
     or p.situacao not in ('protocolado_juridico', 'notificacao_frustrada', 'notificacao_enviada', 'aguardando_defesa') then
    raise exception 'Os dados de notificação só podem ser alterados depois do protocolo';
  end if;
  if ai is not null and ai !~ '^\d{7}$' then raise exception 'O nº do auto de infração (AI) deve ter 7 dígitos'; end if;
  if ai is not null then
    select numero into outro from processos where numero_ai = ai and id <> _processo_id;
    if outro is not null then raise exception 'O AI % já está vinculado ao processo %', ai, outro; end if;
  end if;
  if doc is not null and doc !~ '^(\d{11}|[A-Z0-9]{12}\d{2})$' then raise exception 'CPF deve ter 11 dígitos e CNPJ, 14 caracteres (os 2 últimos numéricos)'; end if;

  loc := _normalizar_local(_municipio, _bairro);
  if p.numero_ai is distinct from ai then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id) values (_processo_id, 'numero_ai', p.numero_ai, ai, app_uid());
    perform _evento(_processo_id, 'CORRECAO', 'JURIDICO', null, 'AI: ' || coalesce(p.numero_ai, '—') || ' → ' || coalesce(ai, '—'));
  end if;
  if p.documento_autuado is distinct from doc then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id) values (_processo_id, 'documento_autuado', p.documento_autuado, doc, app_uid());
    perform _evento(_processo_id, 'CORRECAO', 'JURIDICO', null, 'CPF/CNPJ do autuado alterado');
  end if;
  if p.nome_fantasia is distinct from fan then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id) values (_processo_id, 'nome_fantasia', p.nome_fantasia, fan, app_uid());
    perform _evento(_processo_id, 'CORRECAO', 'JURIDICO', null, 'Nome fantasia alterado');
  end if;
  if p.municipio is distinct from loc.mun then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id) values (_processo_id, 'municipio', p.municipio, loc.mun, app_uid());
    perform _evento(_processo_id, 'CORRECAO', 'JURIDICO', null, 'Município: ' || coalesce(p.municipio, '—') || ' → ' || loc.mun);
  end if;
  if p.bairro is distinct from loc.bai then
    insert into correcoes (processo_id, campo, valor_antigo, valor_novo, usuario_id) values (_processo_id, 'bairro', p.bairro, loc.bai, app_uid());
    perform _evento(_processo_id, 'CORRECAO', 'JURIDICO', null, 'Bairro: ' || coalesce(p.bairro, '—') || ' → ' || coalesce(loc.bai, '—'));
  end if;
  update processos set numero_ai = ai, documento_autuado = doc, nome_fantasia = fan, municipio = loc.mun, bairro = loc.bai, updated_at = now()
  where id = _processo_id;
end $$;
