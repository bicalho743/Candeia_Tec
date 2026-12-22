-- Módulo "Ativos" do Hub (pedido do CEO, 22/12/2026).
-- A fonte dos ativos continua sendo o CADASTRO-DE-ATIVOS.md (OpenBot\Shared). O script do PC ativos_hub.py lê o cadastro,
-- o Upload-Post e os relatórios, tira e-mail, telefone, senha e token, e envia uma "foto" pela função hub-ativos.
-- O gasto das contas de anúncio vem daqui mesmo (campanhas_meta e gastos_campanha).

create table public.hub_ativos_leitura (
  chave text primary key,
  dados jsonb not null,
  gerado_em timestamptz not null,
  recebido_em timestamptz not null default now()
);
alter table public.hub_ativos_leitura enable row level security;
revoke all on public.hub_ativos_leitura from public, anon, authenticated;
comment on table public.hub_ativos_leitura is
  'Foto dos ativos enviada pelo ativos_hub.py (PC). Só service_role. Sem e-mail, telefone, senha ou token.';

-- Conta de anúncio: gasto do mês (horário de Brasília, só linhas lidas direto da Meta) e campanhas por situação.
create function public.ativos_contas_anuncio()
returns table (conta_id text, gasto_mes numeric, gasto_ontem numeric, ultimo_dia date,
               campanhas_ativas integer, campanhas_agendadas integer, campanhas_total integer, lido_em timestamptz)
language sql stable set search_path = '' as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  g as (
    select regexp_replace(g.conta_id, '^act_', '') as conta_id,
           sum(g.gasto) filter (where g.dia >= date_trunc('month', h.d)::date) as gasto_mes,
           sum(g.gasto) filter (where g.dia = h.d - 1) as gasto_ontem,
           max(g.dia) as ultimo_dia
      from public.gastos_campanha g, hoje h
     where g.campanha_id ~ '^[0-9]+$' and g.conta_id is not null
     group by 1
  ),
  c as (
    select regexp_replace(m.conta_id, '^act_', '') as conta_id,
           count(*) filter (where m.veiculacao = 'active')::integer as ativas,
           count(*) filter (where m.veiculacao = 'pending')::integer as agendadas,
           count(*)::integer as total,
           max(m.atualizado_em) as lido_em
      from public.campanhas_meta m
     where m.conta_id is not null
     group by 1
  )
  select coalesce(g.conta_id, c.conta_id), coalesce(g.gasto_mes, 0), coalesce(g.gasto_ontem, 0), g.ultimo_dia,
         coalesce(c.ativas, 0), coalesce(c.agendadas, 0), coalesce(c.total, 0), c.lido_em
    from g full join c on c.conta_id = g.conta_id;
$$;
revoke all on function public.ativos_contas_anuncio() from public, anon, authenticated;
grant execute on function public.ativos_contas_anuncio() to service_role;
