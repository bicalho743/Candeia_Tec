-- A Duda (Meu Studio em Dia, Garimpo de Sites no Render) também manda a situação dela (22/12/2026).
alter table public.hub_assistentes drop constraint hub_assistentes_nome_check;
alter table public.hub_assistentes add constraint hub_assistentes_nome_check check (nome in ('livia', 'clara', 'duda'));
