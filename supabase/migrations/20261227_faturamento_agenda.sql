-- PENDENTE: aplicar só depois que o Solano salvar a chave REVENUECAT_API_KEY nos Secrets do CRM (27/12/2026).
-- De hora em hora, no minuto 12: a função relê a RevenueCat. Sem a chave salva, ela responde sem fazer nada.
select cron.schedule('hub-faturamento', '12 * * * *', $$
  select net.http_post(
    url := 'https://zottntimhhsgwsgtvguz.supabase.co/functions/v1/hub-faturamento',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  )
$$);
