-- Valores novos dos tipos enumerados. Ficam num arquivo próprio porque o PostgreSQL só permite usar um
-- valor recém-criado depois do commit; a 0013 já os usa.
alter type situacao_processo add value if not exists 'em_recobranca';
alter type situacao_processo add value if not exists 'divida_ativa';
alter type tipo_evento add value if not exists 'ENVIADO_RECOBRANCA';
alter type tipo_evento add value if not exists 'ENVIADO_DIVIDA_ATIVA';
