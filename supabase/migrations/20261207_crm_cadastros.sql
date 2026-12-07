-- Cadastros dos apps no CRM: chama a função crm-cadastros a cada 15 minutos.
-- A função não devolve dado pessoal e tem trava de 10 min, então a chamada não leva chave.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'crm-cadastros';
select cron.schedule(
  'crm-cadastros',
  '*/15 * * * *',
  $$ select net.http_post(
       url := 'https://zottntimhhsgwsgtvguz.supabase.co/functions/v1/crm-cadastros',
       headers := '{"content-type": "application/json"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 120000
     ) $$
);
