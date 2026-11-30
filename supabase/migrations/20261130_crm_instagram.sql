-- Comentários e respostas de story do Instagram (automação "comente PLANNER") entram no CRM.
-- Quem comenta só tem o @ do Instagram: o contato passa a aceitar instagram_id como identificador.

alter table public.contatos add column if not exists instagram text;
alter table public.contatos add column if not exists instagram_id text;
create unique index if not exists contatos_instagram_id_uk on public.contatos (instagram_id) where instagram_id is not null;

alter table public.contatos drop constraint if exists contato_tem_identificador;
alter table public.contatos add constraint contato_tem_identificador
  check (telefone is not null or email is not null or instagram_id is not null);

-- Chave do webhook do Upload-Post: só o hash fica aqui; a chave vai na URL da assinatura.
create table if not exists public.webhook_chaves (
  nome text primary key,
  hash text not null,
  criado_em timestamptz not null default now()
);
alter table public.webhook_chaves enable row level security;
revoke all on table public.webhook_chaves from public, anon, authenticated;
grant select on table public.webhook_chaves to service_role;

create or replace function public.registrar_instagram(
  p_ig_id text, p_username text, p_marca text, p_perfil text, p_origem text,
  p_texto text, p_palavra text, p_ocorreu_em timestamptz, p_dados jsonb, p_utm jsonb, p_chave_evento text
) returns bigint language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_evento bigint;
  v_user text := nullif(lower(trim(both '@' from coalesce(p_username, ''))), '');
begin
  if nullif(trim(coalesce(p_ig_id, '')), '') is null then raise exception 'evento sem id do Instagram'; end if;
  -- mesmo evento entregue de novo (retentativa do Upload-Post): não duplica
  if p_chave_evento is not null and exists (
    select 1 from public.eventos e where e.fonte = 'upload-post' and e.pedido_id = p_chave_evento) then
    return null;
  end if;

  select id into v_id from public.contatos where instagram_id = p_ig_id;
  if v_id is null then
    insert into public.contatos (instagram_id, instagram, nome, marcas, origem, utm, ultimo_contato_em)
    values (p_ig_id, v_user, case when v_user is not null then '@' || v_user end,
            case when p_marca is null then '{}' else array[p_marca] end,
            'instagram:' || coalesce(p_perfil, ''), coalesce(p_utm, '{}'::jsonb), p_ocorreu_em)
    returning id into v_id;
  else
    update public.contatos c set
      instagram = coalesce(v_user, c.instagram),
      nome = coalesce(c.nome, case when v_user is not null then '@' || v_user end)
    where c.id = v_id;
  end if;

  insert into public.eventos (contato_id, marca_id, tipo, fonte, pedido_id, dados, ocorreu_em, utm)
  values (v_id, p_marca, 'comentario_instagram', 'upload-post', p_chave_evento,
          coalesce(p_dados, '{}'::jsonb) || jsonb_build_object(
            'perfil', p_perfil, 'origem', p_origem, 'texto', left(coalesce(p_texto, ''), 500), 'palavra', p_palavra),
          coalesce(p_ocorreu_em, now()), p_utm)
  returning id into v_evento;
  return v_evento;
end $$;

revoke all on function public.registrar_instagram(text, text, text, text, text, text, text, timestamptz, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.registrar_instagram(text, text, text, text, text, text, text, timestamptz, jsonb, jsonb, text)
  to service_role;
