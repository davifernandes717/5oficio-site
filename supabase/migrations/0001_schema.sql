-- 5º Ofício Digital · esquema inicial
-- Princípios: cada serviço tem a própria agenda; o responsável só enxerga e altera o seu serviço (RLS);
-- o público lê só conteúdo; toda escrita pública passa pelo servidor com a chave de serviço.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

create type papel as enum ('admin', 'responsavel');
create type status_agendamento as enum ('agendado', 'em_atendimento', 'concluido', 'cancelado', 'faltou');

-- Dados do cartório (linha única)
create table cartorio (
  id int primary key default 1 check (id = 1),
  nome text not null,
  endereco text,
  email text,
  telefone text,
  telefone2 text,
  horario_texto text
);

-- Equipe: ligada ao login (auth.users)
create table equipe (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  cargo text,
  papel papel not null default 'responsavel'
);

create table servicos (
  id text primary key,
  categoria text not null check (categoria in ('Registro Civil', 'Notas', 'Firma')),
  nome text not null,
  descricao text,
  valor_texto text,
  valores jsonb not null default '[]',      -- [[rótulo, valor], ...]
  documentos jsonb not null default '[]',   -- ["doc 1", ...]
  observacoes text,
  aviso text,
  pendencias text[] not null default '{}',  -- o que o site oficial não informava
  responsavel_id uuid references equipe (id) on delete set null,
  duracao_min int not null default 30 check (duracao_min between 5 and 240),
  ativo boolean not null default true,
  ordem int not null default 0
);

-- Agenda de cada serviço, gerida pelo responsável
create table agenda_servico (
  servico_id text primary key references servicos (id) on delete cascade,
  abre time not null default '08:00',
  fecha time not null default '17:00',
  dias int[] not null default '{1,2,3,4,5}',      -- 0 = domingo
  antecedencia_horas int not null default 2,
  janela_dias int not null default 30,
  check (abre < fecha)
);

create table bloqueios (
  id bigserial primary key,
  servico_id text not null references servicos (id) on delete cascade,
  data date not null,
  motivo text,
  unique (servico_id, data)
);

create table clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cpf_cripto bytea not null,
  cpf_final text not null,                 -- 2 últimos dígitos, só para conferência
  telefone text not null,
  email text,
  consentimento_em timestamptz not null,
  criado_em timestamptz not null default now()
);

create table agendamentos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  servico_id text not null references servicos (id),
  cliente_id uuid not null references clientes (id),
  inicio timestamptz not null,
  fim timestamptz not null,
  status status_agendamento not null default 'agendado',
  docs_prontos int not null default 0,
  criado_em timestamptz not null default now(),
  check (fim > inicio),
  -- impede dois clientes no mesmo horário do mesmo serviço, mesmo com cliques simultâneos
  constraint sem_conflito exclude using gist (
    servico_id with =,
    tstzrange(inicio, fim) with &&
  ) where (status <> 'cancelado')
);
create index on agendamentos (servico_id, inicio);

create table auditoria (
  id bigserial primary key,
  usuario_id uuid,
  acao text not null,
  tabela text not null,
  registro text,
  antes jsonb,
  depois jsonb,
  criado_em timestamptz not null default now()
);

-- ---------- funções de apoio ----------
create or replace function eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe where id = auth.uid() and papel = 'admin');
$$;

create or replace function cuida_do_servico(sid text) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_admin() or exists (select 1 from servicos where id = sid and responsavel_id = auth.uid());
$$;

-- Horários já ocupados de um serviço em um dia (só horas, sem dados pessoais). Aberta ao público.
create or replace function horarios_ocupados(sid text, dia date)
returns table (inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = public as $$
  select a.inicio, a.fim from agendamentos a
  where a.servico_id = sid and a.status <> 'cancelado'
    and (a.inicio at time zone 'America/Fortaleza')::date = dia;
$$;
grant execute on function horarios_ocupados(text, date) to anon, authenticated;

-- Cria cliente + agendamento de uma vez. Só o servidor (service_role) chama.
create or replace function criar_agendamento(
  p_servico text, p_inicio timestamptz, p_nome text, p_cpf text, p_telefone text,
  p_email text, p_docs int, p_chave text
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_dur int; v_cliente uuid; v_codigo text;
begin
  select duracao_min into v_dur from servicos where id = p_servico and ativo;
  if v_dur is null then raise exception 'servico_invalido'; end if;

  insert into clientes (nome, cpf_cripto, cpf_final, telefone, email, consentimento_em)
  values (p_nome, pgp_sym_encrypt(p_cpf, p_chave), right(p_cpf, 2), p_telefone, nullif(p_email, ''), now())
  returning id into v_cliente;

  v_codigo := '5O-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 4)) || '-' || lpad((floor(random() * 90 + 10))::int::text, 2, '0');

  insert into agendamentos (codigo, servico_id, cliente_id, inicio, fim, docs_prontos)
  values (v_codigo, p_servico, v_cliente, p_inicio, p_inicio + make_interval(mins => v_dur), p_docs);

  return v_codigo;
exception when exclusion_violation then
  raise exception 'horario_ocupado';
end $$;
revoke all on function criar_agendamento(text, timestamptz, text, text, text, text, int, text) from public, anon, authenticated;
grant execute on function criar_agendamento(text, timestamptz, text, text, text, text, int, text) to service_role;

-- Auditoria automática
create or replace function auditar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into auditoria (usuario_id, acao, tabela, registro, antes, depois)
  values (auth.uid(), tg_op, tg_table_name,
          coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'), (to_jsonb(new) ->> 'servico_id')),
          case when tg_op = 'INSERT' then null else to_jsonb(old) end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger aud_agendamentos after update or delete on agendamentos for each row execute function auditar();
create trigger aud_servicos after update on servicos for each row execute function auditar();
create trigger aud_agenda after update on agenda_servico for each row execute function auditar();

-- ---------- RLS ----------
alter table cartorio enable row level security;
alter table equipe enable row level security;
alter table servicos enable row level security;
alter table agenda_servico enable row level security;
alter table bloqueios enable row level security;
alter table clientes enable row level security;
alter table agendamentos enable row level security;
alter table auditoria enable row level security;

-- Conteúdo público
create policy cartorio_leitura on cartorio for select using (true);
create policy servicos_leitura on servicos for select using (ativo or cuida_do_servico(id));
create policy agenda_leitura on agenda_servico for select using (true);
create policy bloqueios_leitura on bloqueios for select using (true);
create policy equipe_publica on equipe for select using (true);

-- Edição: administração ou o responsável do próprio serviço
create policy cartorio_edita on cartorio for update using (eh_admin());
create policy equipe_admin on equipe for all using (eh_admin()) with check (eh_admin());
create policy servicos_edita on servicos for update using (cuida_do_servico(id)) with check (cuida_do_servico(id));
create policy agenda_edita on agenda_servico for update using (cuida_do_servico(servico_id)) with check (cuida_do_servico(servico_id));
create policy bloqueios_edita on bloqueios for all using (cuida_do_servico(servico_id)) with check (cuida_do_servico(servico_id));

-- Agendamentos e clientes: só quem cuida do serviço
create policy agend_leitura on agendamentos for select using (cuida_do_servico(servico_id));
create policy agend_edita on agendamentos for update using (cuida_do_servico(servico_id)) with check (cuida_do_servico(servico_id));
create policy clientes_leitura on clientes for select using (
  exists (select 1 from agendamentos a where a.cliente_id = clientes.id and cuida_do_servico(a.servico_id))
);
create policy auditoria_admin on auditoria for select using (eh_admin());
