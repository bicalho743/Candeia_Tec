-- Hub → Dinheiro → Faturamento: quanto cada produto vendeu e quanto sobrou (pedido do Solano, 27/12/2026).
--
-- Duas fontes, sem somar a mesma venda duas vezes:
--   Kiwify (infoprodutos): eventos do CRM, que chegam pelo fluxo "CRM — Kiwify" do n8n desde 23/11/2026.
--     eventos.valor já é o que sobra depois da taxa da Kiwify. As vendas de antes de 23/11 ficam em faturamento_dia.
--   RevenueCat (apps): só totais por dia e plano, gravados em faturamento_dia pela função hub-faturamento.
-- Nada de comprador aqui: nem nome, nem e-mail, nem número de pedido.

create table public.faturamento_dia (
  fonte text not null check (fonte in ('kiwify', 'revenuecat')),
  produto text not null,
  item text not null,
  dia date not null,
  teste boolean not null default false,
  vendas integer not null default 0,
  bruto numeric(12,2) not null default 0,
  reembolsos integer not null default 0,
  reembolsado numeric(12,2) not null default 0,
  liquido numeric(12,2) not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (fonte, produto, item, dia, teste),
  -- A partir de 23/11/2026 a Kiwify vem dos eventos: linha manual aqui contaria a venda duas vezes.
  constraint kiwify_so_antes_do_webhook check (fonte <> 'kiwify' or dia < date '2026-11-23')
);
alter table public.faturamento_dia enable row level security;
revoke all on public.faturamento_dia from public, anon, authenticated;
grant all on public.faturamento_dia to service_role;
comment on table public.faturamento_dia is
  'Faturamento por dia, em reais: apps (RevenueCat) e vendas da Kiwify anteriores a 23/11/2026. Só service_role.';

-- Preço cheio a partir do valor que sobrou. Tarifa da Kiwify: 8,99% e mais R$ 2,49 no produto principal;
-- o adicional do carrinho (order bump) paga só os 8,99%. Conferido nas 59 vendas da conta até 27/12/2026.
-- O upsell depois da compra tem pedido pai mas paga os R$ 2,49: vale a opção que dá preço terminado em dezena de centavo.
create function public.kiwify_bruto(p_liquido numeric, p_principal boolean)
returns numeric language sql immutable set search_path = '' as $$
  with o as (select round((p_liquido + 2.49) / 0.9101, 2) as cheio, round(p_liquido / 0.9101, 2) as adicional)
  select case
    when coalesce(p_liquido, 0) <= 0 then 0
    when p_principal then cheio
    when mod(adicional * 100, 10) = 0 then adicional
    when mod(cheio * 100, 10) = 0 then cheio
    else adicional end
  from o
$$;

create function public.faturamento_produtos(p_de date, p_ate date)
returns jsonb language sql stable set search_path = '' as $$
  with ev as (
    -- Uma linha por pedido, mesmo que cheguem dois avisos do mesmo pagamento.
    select distinct on (e.pedido_id) e.pedido_id, e.contato_id, e.marca_id, e.produto_nome, e.utm, e.dados,
           coalesce(e.valor, 0) as liquido, (e.ocorreu_em at time zone 'America/Sao_Paulo')::date as dia
      from public.eventos e
     where e.fonte = 'kiwify' and e.tipo in ('compra_aprovada', 'assinatura_renovada') and e.pedido_id is not null
     order by e.pedido_id, e.ocorreu_em
  ), kw as (
    select ev.dia, coalesce(ev.produto_nome, 'Sem nome') as item,
           case when ev.marca_id = 'frei' then 'Frei Miguel'
                else coalesce(nullif(public.campanha_produto(pr.nome), 'Outros'), pr.nome, 'Sem nome') end as produto,
           coalesce('interno' = any(c.tags), false) or coalesce(ev.utm->>'utm_source', '') ~* '^teste' as teste,
           coalesce((ev.dados->>'valor_bruto')::numeric, public.kiwify_bruto(ev.liquido, ev.dados->>'pedido_pai' is null)) as bruto,
           ev.liquido,
           exists (select 1 from public.eventos r where r.fonte = 'kiwify' and r.pedido_id = ev.pedido_id
                      and r.tipo in ('reembolso', 'chargeback')) as devolvido
      from ev
      left join public.contatos c on c.id = ev.contato_id
      -- O adicional entra no produto principal do mesmo carrinho.
      left join lateral (
        select coalesce((select p.produto_nome from public.eventos p
                          where p.fonte = 'kiwify' and p.pedido_id = ev.dados->>'pedido_pai' and p.produto_nome is not null
                          order by p.id limit 1), ev.produto_nome) as nome) pr on true
  ), tudo as (
    select 'kiwify'::text as fonte, produto, item, dia, teste, 1 as vendas, bruto,
           devolvido::integer as reembolsos, case when devolvido then bruto else 0 end as reembolsado,
           case when devolvido then 0 else liquido end as liquido
      from kw
    union all
    select fonte, produto, item, dia, teste, vendas, bruto, reembolsos, reembolsado, liquido
      from public.faturamento_dia
  ), linhas as (
    select fonte, produto, item, teste, sum(vendas) as vendas, sum(bruto) as bruto, sum(reembolsos) as reembolsos,
           sum(reembolsado) as reembolsado, sum(liquido) as liquido
      from tudo where dia between p_de and p_ate group by 1, 2, 3, 4
  ), meses as (
    select to_char(dia, 'YYYY-MM') as mes, fonte, sum(bruto) as bruto, sum(liquido) as liquido, sum(vendas) as vendas
      from tudo where not teste group by 1, 2
  )
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate,
    'linhas', coalesce((select jsonb_agg(to_jsonb(l) order by l.liquido desc, l.bruto desc, l.item) from linhas l), '[]'::jsonb),
    'meses', coalesce((select jsonb_agg(to_jsonb(m) order by m.mes, m.fonte) from meses m), '[]'::jsonb),
    'inicio', (select min(dia) from tudo),
    'kiwify_ultimo_aviso', (select max(recebido_em) from public.eventos where fonte = 'kiwify')
  )
$$;

-- Troca de uma vez os dias relidos de um app. A leitura nova substitui a antiga, então repetir não duplica.
create function public.faturamento_gravar_app(p_produto text, p_de date, p_linhas jsonb)
returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(p_linhas) is distinct from 'array' then raise exception 'linhas inválidas'; end if;
  delete from public.faturamento_dia where fonte = 'revenuecat' and produto = p_produto and dia >= p_de;
  insert into public.faturamento_dia (fonte, produto, item, dia, vendas, bruto, reembolsado, liquido)
  select 'revenuecat', p_produto, x.item, x.dia, sum(x.vendas), sum(x.bruto), sum(x.reembolsado), sum(x.liquido)
    from jsonb_to_recordset(p_linhas) as x(item text, dia date, vendas integer, bruto numeric, reembolsado numeric, liquido numeric)
   where x.dia >= p_de
   group by x.item, x.dia;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.kiwify_bruto(numeric, boolean) from public, anon, authenticated;
revoke all on function public.faturamento_produtos(date, date) from public, anon, authenticated;
revoke all on function public.faturamento_gravar_app(text, date, jsonb) from public, anon, authenticated;
grant execute on function public.kiwify_bruto(numeric, boolean) to service_role;
grant execute on function public.faturamento_produtos(date, date) to service_role;
grant execute on function public.faturamento_gravar_app(text, date, jsonb) to service_role;
