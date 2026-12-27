-- Hub → Dinheiro → Painel Financeiro: gasto de cada mês, lido do Financeiro (que já recebe faturas e avisos do cartão).
--
-- O Financeiro é pessoal. Daqui só sai a categoria "Investimento Candeia Tec", somada por mês e serviço:
-- nunca a descrição da compra, o cartão, a conta ou qualquer outra categoria. Serviço que não está na lista vira "Outros".
-- Os anúncios da Meta já estão nela, como compra no cartão: não somar gastos_campanha por cima.

create function public.painel_gastos()
returns jsonb language sql stable set search_path = '' as $$
  with livro as (
    -- Uma linha só, a mais completa: se um dia houver duas cópias, o mesmo gasto não conta duas vezes.
    select atualizado_em, valor->'lancamentos' as lancamentos from public.fin_livro_caixa
     where chave like 'financeiro-%:v1' and jsonb_typeof(valor->'lancamentos') = 'array'
     order by jsonb_array_length(valor->'lancamentos') desc limit 1
  ), itens as (
    select x.item->>'data' as data, -(x.item->>'valor')::numeric as valor, coalesce(x.item->>'hist', '') as h
      from livro, jsonb_array_elements(livro.lancamentos) as x(item)
     where x.item->>'categoria' like '%Investimento Candeia Tec'
       and coalesce(x.item->>'ignorado', '') <> 'true'
       and x.item->>'data' ~ '^\d{4}-\d{2}-\d{2}'
  ), serv as (
    select left(data, 7) as mes, data, valor, case
      when h ~* '^iof' then 'IOF'
      when h ~* 'facebk|facebook|meta ads' then 'Meta Ads'
      when h ~* 'anthropic|claude' then 'Anthropic / Claude'
      when h ~* 'openai|chatgpt' then 'OpenAI'
      when h ~* '^fal[ .]' then 'Fal.ai'
      when h ~* 'replit' then 'Replit'
      when h ~* 'render\.com' then 'Render'
      when h ~* 'railway' then 'Railway'
      when h ~* 'supabase' then 'Supabase'
      when h ~* 'locaweb' then 'Locaweb'
      when h ~* 'heygen' then 'HeyGen'
      when h ~* 'kling' then 'Kling AI'
      when h ~* 'elevenlabs' then 'ElevenLabs'
      when h ~* 'midjourney' then 'Midjourney'
      when h ~* 'kairogen' then 'Kairogen'
      when h ~* 'masko' then 'Masko'
      when h ~* 'upload-?post' then 'Upload Post'
      when h ~* 'manychat' then 'Manychat'
      when h ~* 'z-?api' then 'Z-API'
      when h ~* '650 industries|expo\.dev' then 'Expo'
      when h ~* '^x (corp|developer|premium)' then 'X (Twitter)'
      when h ~* 'apple' then 'Apple'
      when h ~* 'kiwify' then 'Compras na Kiwify'
      when h ~* 'google' then 'Google'
      else 'Outros' end as servico
    from itens
  ), soma as (
    select mes, servico, sum(valor) as valor, count(*) as itens from serv group by 1, 2
  )
  select jsonb_build_object(
    'gastos', coalesce((select jsonb_agg(to_jsonb(s) order by s.mes, s.valor desc, s.servico) from soma s), '[]'::jsonb),
    'ultima_compra', (select max(data) from serv),
    'lido_em', (select atualizado_em from livro))
$$;

revoke all on function public.painel_gastos() from public, anon, authenticated;
grant execute on function public.painel_gastos() to service_role;
