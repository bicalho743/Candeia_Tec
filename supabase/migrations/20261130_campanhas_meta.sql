-- Lista de todas as campanhas da conta Meta Ads (inclusive as sem gasto), com a situação
-- de veiculação, para a tela Campanhas do Hub mostrar tudo e permitir filtrar.
-- Aplicada em 30/11/2026. Atualização da lista: Claude Code (Executor, leitura) por enquanto;
-- o ideal é um passo no fluxo n8n do gasto (ver crm/LEIA-ME.md).

create table if not exists public.campanhas_meta (
  campanha_id text primary key,
  conta_id text not null default '382745975868770',
  nome text not null,
  status text,            -- ACTIVE / PAUSED (o botão liga/desliga)
  veiculacao text,        -- active / inactive / off / completed (coluna Veiculação do Gerenciador)
  motivo text,            -- ex.: no_active_ad_set, all_ad_sets_completed
  objetivo text,
  orcamento_diario numeric,
  orcamento_total numeric,
  gasto_total numeric,
  criada_em timestamptz,
  inicio timestamptz,
  fim timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.campanhas_meta enable row level security;
comment on table public.campanhas_meta is 'Lista de todas as campanhas da conta Meta Ads (inclusive sem gasto), com situação. Atualizada pelo Claude Code / n8n.';

create or replace function public.campanhas_todas(p_dias integer default 30)
returns table(campanha text, variante text, gasto numeric, impressoes bigint, cliques bigint, leads bigint, checkouts bigint, compras bigint, receita numeric,
              campanha_id text, status text, veiculacao text, motivo text, objetivo text, orcamento_diario numeric, orcamento_total numeric, gasto_total numeric, inicio timestamptz, fim timestamptz)
language sql stable as $$
  with r as (select * from public.campanhas_resumo(p_dias)),
  ids as (select lower(trim(campanha)) k, max(campanha_id) campanha_id from public.gastos_campanha group by 1),
  casado as (
    select distinct on (r.campanha, r.variante) r.*, m.campanha_id mid
    from r
    left join ids on ids.k = lower(trim(r.campanha))
    left join public.campanhas_meta m on m.campanha_id = ids.campanha_id or lower(trim(m.nome)) = lower(trim(r.campanha))
    order by r.campanha, r.variante, (m.campanha_id = ids.campanha_id) desc nulls last
  )
  select c.campanha, c.variante, c.gasto, c.impressoes, c.cliques, c.leads, c.checkouts, c.compras, c.receita,
         m.campanha_id, m.status, m.veiculacao, m.motivo, m.objetivo, m.orcamento_diario, m.orcamento_total, m.gasto_total, m.inicio, m.fim
  from casado c left join public.campanhas_meta m on m.campanha_id = c.mid
  union all
  select m.nome, null, 0, 0, 0, 0, 0, 0, 0,
         m.campanha_id, m.status, m.veiculacao, m.motivo, m.objetivo, m.orcamento_diario, m.orcamento_total, m.gasto_total, m.inicio, m.fim
  from public.campanhas_meta m
  where m.campanha_id not in (select mid from casado where mid is not null)
$$;
