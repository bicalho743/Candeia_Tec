-- Hub → Campanhas: produto gravado por campanha, com regra pelo nome e pela página. Sem certeza, 'Outros'.
create or replace function public.campanha_produto(p_nome text, p_pagina text default null, p_conta text default null) returns text
language plpgsql immutable set search_path to '' as $f$
declare
  acentos constant text := 'áàâãéêíóôõúç'; limpos constant text := 'aaaaeeiooouc';
  n text := translate(lower(trim(coalesce(p_nome, ''))), acentos, limpos);
  pg text := translate(lower(trim(coalesce(p_pagina, ''))), acentos, limpos);
  c text := translate(lower(coalesce(p_conta, '')), acentos, limpos);
  r text[];
begin
  if n like '[demo%' then return 'Outros'; end if;
  -- 1) Pelo nome. Dois produtos no mesmo nome: sem certeza.
  select array_agg(x.produto) into r from (values
    ('Planner Organiza', 'planner'),
    ('Meu Studio em Dia', '^studio[_-]|studio[ _]?em[ _]?dia'),
    ('Enxoval em Dia', '^enxoval[_-]|enxoval[ _]?em[ _]?dia'),
    ('Dinheiro em Ordem', '^dinheiro[_-]|dinheiro[ _]?em[ _]?ordem'),
    ('Conservas de Geladeira', '^conservas[_-]|conservas[ _]?de[ _]?geladeira'),
    ('Primeiros Passos no Piano', '^piano[_-]|passos[ _]?no[ _]?piano'),
    ('Recheios sem Fogo', '^recheios[_-]|recheios[ _]?sem[ _]?fogo'),
    ('Casa em Ordem', '^ceo-|casa[ _]?em[ _]?ordem'), -- CEO-*: os anúncios levam ao quiz Casa em Ordem
    ('Frei Miguel', 'frei[ _]?miguel|^frei[_-]'),
    ('Tâmara (serviços e cursos)', '^tamara[_-]|cursotamara|cursotmo|profissaoorganizer|alto luxo')
  ) x(produto, regra) where n ~ x.regra;
  if cardinality(r) = 1 then return r[1]; elsif cardinality(r) > 1 then return 'Outros'; end if;
  -- 2) Pela página, se houver uma só. A página da Tâmara também anuncia os apps e os infoprodutos: só vale fora dessas contas.
  return case
    when pg = 'plannerorganiza' then 'Planner Organiza'
    when pg = 'meu studio em dia' then 'Meu Studio em Dia'
    when pg = 'enxoval em dia' then 'Enxoval em Dia'
    when pg = 'dinheiro em ordem' then 'Dinheiro em Ordem'
    when pg = 'conservas de geladeira' then 'Conservas de Geladeira'
    when pg = 'primeiros passos no piano' then 'Primeiros Passos no Piano'
    when pg = 'recheios sem fogo' then 'Recheios sem Fogo'
    when pg = 'casa em ordem' then 'Casa em Ordem'
    when pg like 'frei miguel%' then 'Frei Miguel'
    when pg = 'tamara organiza' and c like 'tamaraorganiza%' then 'Tâmara (serviços e cursos)'
    else 'Outros' end;
end $f$;

alter table public.campanhas_meta add column if not exists produto text;
comment on column public.campanhas_meta.produto is 'Produto anunciado. Preenchido pela regra campanha_produto; um valor corrigido à mão (diferente de Outros) é mantido.';

create or replace function public.campanhas_meta_produto() returns trigger
language plpgsql set search_path to '' as $f$
begin
  if coalesce(new.produto, 'Outros') = 'Outros' then
    new.produto := public.campanha_produto(new.nome, new.pagina, new.conta_nome);
  end if;
  return new;
end $f$;
create or replace trigger campanhas_meta_produto before insert or update on public.campanhas_meta
  for each row execute function public.campanhas_meta_produto();

update public.campanhas_meta set produto = public.campanha_produto(nome, pagina, conta_nome) where produto is null;
alter table public.campanhas_meta alter column produto set not null;

-- campanhas_todas + produto. Etiqueta (UTM) sem campanha na Meta: pelo nome; senão, pelo produto dos eventos, se for um só.
create or replace function public.campanhas_todas_produto(p_dias integer default 30)
returns table(campanha text, variante text, gasto numeric, impressoes bigint, cliques bigint, leads bigint, checkouts bigint, compras bigint, receita numeric,
  campanha_id text, status text, veiculacao text, motivo text, objetivo text, orcamento_diario numeric, orcamento_total numeric, gasto_total numeric,
  inicio timestamptz, fim timestamptz, produto text)
language sql stable set search_path to '' as $f$
  with ev as (
    select lower(trim(utm->>'utm_campaign')) k, min(public.campanha_produto(produto_nome)) produto
    from public.eventos
    where utm->>'utm_campaign' is not null and produto_nome is not null
    group by 1 having count(distinct public.campanha_produto(produto_nome)) = 1
  )
  select t.*, coalesce(m.produto, nullif(public.campanha_produto(t.campanha), 'Outros'), ev.produto, 'Outros')
  from public.campanhas_todas(p_dias) t
  left join public.campanhas_meta m on m.campanha_id = t.campanha_id
  left join ev on ev.k = lower(trim(t.campanha))
$f$;
revoke all on function public.campanha_produto(text, text, text), public.campanhas_meta_produto(), public.campanhas_todas_produto(integer) from public, anon, authenticated;
grant execute on function public.campanha_produto(text, text, text), public.campanhas_todas_produto(integer) to service_role;
