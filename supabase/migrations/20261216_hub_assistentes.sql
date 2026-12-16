-- Situação das assistentes de WhatsApp (Lívia e Clara) que rodam no PC do Solano (16/12/2026).
-- Só números de situação; nenhuma conversa, nome ou telefone de cliente.
-- Quem grava: a Lívia, a cada 2 min, pela função hub-assistentes. Quem lê: o Hub (Atendimento).
create table public.hub_assistentes (
  nome text primary key check (nome in ('livia', 'clara')),
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.hub_assistentes enable row level security;
revoke all on table public.hub_assistentes from public, anon, authenticated;
grant select, insert, update on table public.hub_assistentes to service_role;
