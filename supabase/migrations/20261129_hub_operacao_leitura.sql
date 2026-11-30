create table public.hub_operacao_leitura (
  chave text primary key check (chave = 'hub-operacao:leitura'),
  dados jsonb not null,
  atualizado_em timestamptz not null
);

alter table public.hub_operacao_leitura enable row level security;
revoke all on table public.hub_operacao_leitura from public, anon, authenticated;
grant select, insert, update on table public.hub_operacao_leitura to service_role;

create function public.hub_operacao_gravar(leitura jsonb, gerado_em timestamptz)
returns boolean language sql set search_path = '' as $$
  with gravação as (
    insert into public.hub_operacao_leitura as atual (chave, dados, atualizado_em)
    values ('hub-operacao:leitura', leitura, gerado_em)
    on conflict (chave) do update
      set dados = excluded.dados, atualizado_em = excluded.atualizado_em
      where atual.atualizado_em <= excluded.atualizado_em
    returning 1
  )
  select exists (select 1 from gravação);
$$;

revoke all on function public.hub_operacao_gravar(jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.hub_operacao_gravar(jsonb, timestamptz) to service_role;
