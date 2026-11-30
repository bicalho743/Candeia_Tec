-- Agenda e histórico do Upload-Post a cada 15 minutos (rotina do PC).
-- Troca só agenda, history, agendaGenerated e historyHours dentro da leitura da operação.
-- Vendas, vídeos, métricas e o resto da leitura ficam como estão.

create function public.hub_operacao_gravar_agenda(agenda jsonb, historico jsonb, horas integer, gerado_em timestamptz)
returns boolean language plpgsql set search_path = '' as $$
declare
  parte jsonb := jsonb_build_object(
    'agenda', agenda,
    'history', historico,
    'historyHours', horas,
    'agendaGenerated', to_char(gerado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') || '-03:00'
  );
  mudou integer;
begin
  if jsonb_typeof(agenda) <> 'array' or jsonb_typeof(historico) <> 'array' then
    return false;
  end if;

  update public.hub_operacao_leitura as atual
     set dados = atual.dados || parte
   where atual.chave = 'hub-operacao:leitura'
     and coalesce((atual.dados->>'agendaGenerated')::timestamptz, '-infinity') <= gerado_em;
  get diagnostics mudou = row_count;
  if mudou > 0 then
    return true;
  end if;

  -- Ainda não existe leitura completa: cria uma mínima, só com a agenda.
  insert into public.hub_operacao_leitura (chave, dados, atualizado_em)
  values ('hub-operacao:leitura',
          jsonb_build_object(
            'generated', to_char(gerado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') || '-03:00',
            'profiles', null, 'videos', '[]'::jsonb, 'metrics', '[]'::jsonb, 'products', '[]'::jsonb,
            'unavailable', '[]'::jsonb, 'sales', '{}'::jsonb, 'campaigns', '{}'::jsonb) || parte,
          gerado_em)
  on conflict (chave) do nothing;
  get diagnostics mudou = row_count;
  return mudou > 0;
end;
$$;

revoke all on function public.hub_operacao_gravar_agenda(jsonb, jsonb, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.hub_operacao_gravar_agenda(jsonb, jsonb, integer, timestamptz) to service_role;
