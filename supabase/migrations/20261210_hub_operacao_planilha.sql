-- Saúde da Planilha do time (proposta do BOSS de 09/12/2026).
-- A rotina do PC (OpenBot) envia {"parte": "planilha"} com a última data de cada aba e o espaço do Google.
-- Troca só a chave "planilha" dentro da leitura da operação; o resto fica como está.

create function public.hub_operacao_gravar_planilha(planilha jsonb, gerado_em timestamptz)
returns boolean language plpgsql set search_path = '' as $$
declare
  parte jsonb := jsonb_build_object('planilha', planilha || jsonb_build_object(
    'generated', to_char(gerado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') || '-03:00'));
  mudou integer;
begin
  if jsonb_typeof(planilha) <> 'object' or jsonb_typeof(planilha->'abas') <> 'array' then
    return false;
  end if;

  update public.hub_operacao_leitura as atual
     set dados = atual.dados || parte
   where atual.chave = 'hub-operacao:leitura'
     and coalesce((atual.dados->'planilha'->>'generated')::timestamptz, '-infinity') <= gerado_em;
  get diagnostics mudou = row_count;
  return mudou > 0;
end;
$$;

revoke all on function public.hub_operacao_gravar_planilha(jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.hub_operacao_gravar_planilha(jsonb, timestamptz) to service_role;

-- A leitura completa do PC substitui a leitura inteira: manter a parte "planilha" quando ela não vier junto.
create or replace function public.hub_operacao_gravar(leitura jsonb, gerado_em timestamptz)
returns boolean language sql set search_path to '' as $function$
  with gravação as (
    insert into public.hub_operacao_leitura as atual (chave, dados, atualizado_em)
    values ('hub-operacao:leitura', leitura, gerado_em)
    on conflict (chave) do update
      set dados = case when excluded.dados ? 'planilha' or not (atual.dados ? 'planilha') then excluded.dados
                       else excluded.dados || jsonb_build_object('planilha', atual.dados->'planilha') end,
          atualizado_em = excluded.atualizado_em
      where atual.atualizado_em <= excluded.atualizado_em
    returning 1
  )
  select exists (select 1 from gravação);
$function$;
