-- Hub → Campanhas: todas as contas de anúncios, com conta, página, Instagram, perfil do Chrome e resultado da Meta.
alter table public.campanhas_meta
  add column if not exists conta_nome text,
  add column if not exists pagina text,
  add column if not exists instagram text,
  add column if not exists perfil_chrome text,
  add column if not exists limite_gasto numeric,
  add column if not exists resultado_tipo text,
  add column if not exists resultado_total numeric;
comment on column public.campanhas_meta.perfil_chrome is 'Perfil do Chrome em que a campanha é administrada (fonte: CAMPANHAS-CONTA-E-PERFIL.md do OpenBot). Vazio = não confirmado.';
comment on column public.campanhas_meta.resultado_tipo is 'Indicador de resultado da Meta. Cada campanha tem o seu: não somar tipos diferentes.';

-- Grava a leitura de crm/meta/ler-campanhas.js. Nas contas lidas, o gasto da janela é atualizado e dia que a Meta
-- deixou de informar vai a zero. O nome já gravado é mantido (alguns foram diferenciados com (A), (B) ou data).
create or replace function public.meta_gravar(p jsonb) returns jsonb
language plpgsql set search_path to '' as $f$
declare nc int; nd int; nz int;
begin
  if jsonb_array_length(coalesce(p->'contas', '[]'::jsonb)) = 0 then raise exception 'nenhuma conta lida'; end if;

  insert into public.campanhas_meta as m (campanha_id, conta_id, conta_nome, nome, status, veiculacao, motivo, objetivo, orcamento_diario, orcamento_total,
    limite_gasto, gasto_total, criada_em, inicio, fim, resultado_tipo, resultado_total, pagina, instagram, atualizado_em)
  select x.id, x.conta, c.nome,
    x.nome || case when exists (select 1 from public.campanhas_meta o where o.campanha_id <> x.id and lower(trim(o.nome)) = lower(trim(x.nome)))
      then to_char(x.criada at time zone 'America/Sao_Paulo', ' (DD/MM)') else '' end,
    x.status, x.veiculacao, x.motivo, x.objetivo, x.diario, x.total, x.limite, x.gasto, x.criada, x.inicio, x.fim, x.res_tipo, x.res, x.pagina, x.instagram, now()
  from jsonb_to_recordset(p->'campanhas') x(id text, conta text, nome text, status text, veiculacao text, motivo text, objetivo text, diario numeric, total numeric,
    limite numeric, gasto numeric, criada timestamptz, inicio timestamptz, fim timestamptz, res_tipo text, res numeric, pagina text, instagram text)
  join jsonb_to_recordset(p->'contas') c(id text, nome text) on c.id = x.conta
  on conflict (campanha_id) do update set conta_id = excluded.conta_id, conta_nome = excluded.conta_nome, status = excluded.status, veiculacao = excluded.veiculacao,
    motivo = excluded.motivo, objetivo = excluded.objetivo, orcamento_diario = excluded.orcamento_diario, orcamento_total = excluded.orcamento_total,
    limite_gasto = excluded.limite_gasto, gasto_total = excluded.gasto_total, criada_em = excluded.criada_em, inicio = excluded.inicio, fim = excluded.fim,
    resultado_tipo = excluded.resultado_tipo, resultado_total = excluded.resultado_total, pagina = coalesce(excluded.pagina, m.pagina),
    instagram = coalesce(excluded.instagram, m.instagram), atualizado_em = now();
  get diagnostics nc = row_count;

  insert into public.gastos_campanha (plataforma, dia, conta_id, campanha_id, campanha, anuncio_id, gasto, impressoes, cliques, atualizado_em)
  select 'meta', (d->>1)::date, 'act_' || m.conta_id, m.campanha_id, m.nome, '', (d->>2)::numeric, (d->>3)::int, (d->>4)::int, now()
  from jsonb_array_elements(p->'dias') d join public.campanhas_meta m on m.campanha_id = d->>0
  on conflict (plataforma, dia, campanha_id, anuncio_id) do update set gasto = excluded.gasto, impressoes = excluded.impressoes, cliques = excluded.cliques,
    conta_id = excluded.conta_id, atualizado_em = now();
  get diagnostics nd = row_count;

  update public.gastos_campanha g set gasto = 0, atualizado_em = now()
  from jsonb_to_recordset(p->'contas') c(id text, de date, ate date), public.campanhas_meta m
  where m.conta_id = c.id and g.campanha_id = m.campanha_id and g.dia between c.de and c.ate and g.gasto <> 0
    and not exists (select 1 from jsonb_array_elements(p->'dias') d where d->>0 = g.campanha_id and (d->>1)::date = g.dia);
  get diagnostics nz = row_count;
  return jsonb_build_object('campanhas', nc, 'dias_gravados', nd, 'dias_zerados', nz);
end $f$;
revoke all on function public.meta_gravar(jsonb) from public, anon, authenticated;
grant execute on function public.meta_gravar(jsonb) to service_role;
