-- Prospecção (piloto de 30/11/2026): negócios achados no Google Maps entram como contato com a tag
-- "prospect" e o produto. Não é lead: ninguém foi contatado e ninguém pediu contato.
-- Se o telefone já existe no CRM, não mexe no contato (só acrescenta as tags).

create or replace function public.importar_prospect(
  p_telefone text, p_nome text, p_produto text, p_campanha text, p_observacoes text
) returns text language plpgsql set search_path = '' as $$
declare
  v_tel text := public.normalizar_telefone(p_telefone);
  v_id uuid;
begin
  if v_tel is null then return 'sem_telefone'; end if;
  select id into v_id from public.contatos where telefone = v_tel;
  if v_id is not null then
    update public.contatos c set tags = (select array_agg(distinct t) from unnest(c.tags || array['prospect', p_produto]) t)
    where c.id = v_id;
    return 'ja_existia';
  end if;
  insert into public.contatos (telefone, nome, marcas, origem, tags, observacoes, utm, ultimo_contato_em)
  values (v_tel, nullif(trim(p_nome), ''), array['candeia'], 'prospeccao:google_maps',
          array['prospect', p_produto], p_observacoes,
          jsonb_build_object('utm_source', 'google_maps', 'utm_medium', 'prospeccao', 'utm_campaign', p_campanha),
          null);
  return 'novo';
end $$;

revoke all on function public.importar_prospect(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.importar_prospect(text, text, text, text, text) to service_role;
