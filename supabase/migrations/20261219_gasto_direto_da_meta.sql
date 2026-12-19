-- O gasto das telas passa a contar só as linhas lidas direto da Meta (campanha_id = número da campanha).
-- As linhas do fluxo n8n "Gasto das campanhas (aba Métricas)" usam o nome como campanha_id e perdiam a vírgula
-- (69,82 virava 6982). Elas continuam na tabela, mas não entram na soma.
do $mig$
declare f regprocedure; d text; n text;
begin
  -- campanhas_resumo
  f := 'public.campanhas_resumo(integer)'::regprocedure; d := pg_get_functiondef(f);
  n := replace(d, 'and campanha is not null', 'and campanha is not null and campanha_id ~ ''^[0-9]+$''');
  if n = d then raise exception 'campanhas_resumo: trecho não encontrado'; end if; execute n;
  -- campanhas_todas
  f := 'public.campanhas_todas(integer)'::regprocedure; d := pg_get_functiondef(f);
  n := replace(d, 'from public.gastos_campanha group by 1', 'from public.gastos_campanha where campanha_id ~ ''^[0-9]+$'' group by 1');
  if n = d then raise exception 'campanhas_todas: trecho não encontrado'; end if; execute n;
  -- vendas_resumo
  f := 'public.vendas_resumo(integer)'::regprocedure; d := pg_get_functiondef(f);
  n := replace(d, 'from public.gastos_campanha where dia >=', 'from public.gastos_campanha where campanha_id ~ ''^[0-9]+$'' and dia >=');
  if n = d then raise exception 'vendas_resumo: trecho não encontrado'; end if; execute n;
end $mig$;
comment on column public.gastos_campanha.campanha_id is 'Número da campanha na Meta. Linhas com o nome no lugar do número vêm do fluxo antigo do n8n (aba Métricas) e não entram nas somas.';
