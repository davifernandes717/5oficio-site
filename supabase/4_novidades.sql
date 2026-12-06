-- Novidades: lembretes e limite de tentativas no agendamento. Rode uma vez no SQL Editor.
alter table agendamentos add column if not exists lembrete_enviado_em timestamptz;

create table if not exists tentativas (
  id bigserial primary key,
  chave text not null,          -- hash do IP, nunca o IP em claro
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_chave_idx on tentativas (chave, criado_em);
alter table tentativas enable row level security;  -- sem políticas: só o servidor (service_role) acessa
