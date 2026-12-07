-- Resumo de vendas e anúncios (Hub → Campanhas, parte de cima): totais e ritmo por dia do período,
-- de todas as vendas do CRM (com ou sem etiqueta de campanha) e de todo o gasto em gastos_campanha.
-- Dia de Brasília. Só totais: nenhum dado pessoal sai daqui.
create or replace function public.vendas_resumo(p_dias integer default 30)
returns jsonb language sql stable set search_path = '' as $$
  with dias as (
    select generate_series((now() at time zone 'America/Sao_Paulo')::date - (p_dias - 1),
                           (now() at time zone 'America/Sao_Paulo')::date, interval '1 day')::date dia
  ), ev as (
    select (e.ocorreu_em at time zone 'America/Sao_Paulo')::date dia, e.tipo, e.valor, e.contato_id, e.utm,
           coalesce(e.dados->>'app', '') app
    from public.eventos e
    where e.ocorreu_em >= ((now() at time zone 'America/Sao_Paulo')::date - (p_dias - 1))::timestamp at time zone 'America/Sao_Paulo'
  ), g as (
    select dia, sum(gasto) gasto, sum(cliques) cliques, sum(impressoes) impressoes
    from public.gastos_campanha where dia >= (select min(dia) from dias) group by 1
  ), pd as (
    select d.dia, coalesce(g.gasto, 0) gasto, coalesce(g.cliques, 0) cliques,
      (select count(*) from ev where ev.dia = d.dia and ev.tipo = 'trial_iniciado') cadastros,
      (select count(distinct contato_id) from ev where ev.dia = d.dia and ev.tipo in ('lead_formulario','lista_espera','mensagem_recebida','comentario_instagram')) leads,
      (select count(distinct contato_id) from ev where ev.dia = d.dia and ev.tipo in ('checkout_abandonado','pix_gerado','boleto_gerado','compra_aprovada')) checkouts,
      (select count(*) from ev where ev.dia = d.dia and ev.tipo in ('compra_aprovada','assinatura_ativa')) compras,
      (select coalesce(sum(valor), 0) from ev where ev.dia = d.dia and ev.tipo in ('compra_aprovada','assinatura_ativa','assinatura_renovada')) receita,
      (select count(*) from ev where ev.dia = d.dia and ev.tipo in ('reembolso','chargeback')) reembolsos,
      (select coalesce(sum(valor), 0) from ev where ev.dia = d.dia and ev.tipo in ('reembolso','chargeback')) valor_reembolsado
    from dias d left join g on g.dia = d.dia
  )
  select jsonb_build_object(
    'dias', (select jsonb_agg(to_jsonb(pd) order by pd.dia) from pd),
    'totais', (select jsonb_build_object('gasto', sum(gasto), 'cliques', sum(cliques), 'cadastros', sum(cadastros), 'leads', sum(leads),
               'checkouts', sum(checkouts), 'compras', sum(compras), 'receita', sum(receita), 'reembolsos', sum(reembolsos),
               'valor_reembolsado', sum(valor_reembolsado)) from pd),
    'cadastros_por_app', (select coalesce(jsonb_object_agg(app, n), '{}'::jsonb) from
               (select nullif(app, '') app, count(*) n from ev where tipo = 'trial_iniciado' group by 1) x where app is not null),
    'por_origem', (select coalesce(jsonb_agg(x order by x.cadastros + x.leads desc), '[]'::jsonb) from (
               select coalesce(nullif(lower(utm->>'utm_source'), ''), 'sem etiqueta') origem,
                      count(*) filter (where tipo = 'trial_iniciado') cadastros,
                      count(distinct contato_id) filter (where tipo in ('lead_formulario','lista_espera','mensagem_recebida','comentario_instagram')) leads,
                      count(*) filter (where tipo in ('compra_aprovada','assinatura_ativa')) compras,
                      coalesce(sum(valor) filter (where tipo in ('compra_aprovada','assinatura_ativa','assinatura_renovada')), 0) receita
               from ev group by 1) x)
  )
$$;
revoke all on function public.vendas_resumo(integer) from public, anon, authenticated;
