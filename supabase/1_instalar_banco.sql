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
-- Gerado a partir do site oficial www.5oficionatal.com.br (lido em 2026-12-06).
-- Campos 'pendencias' listam o que o site não informa e o responsável deve preencher no painel.

insert into cartorio (id,nome,endereco,email,telefone,telefone2,horario_texto) values (1,'5º Ofício de Notas','Rua Presidente Bandeira, 364, Alecrim, Natal/RN · CEP 59040-200','contato@5oficionatal.com.br','(84) 3113-0604','(84) 3223-4299','Segunda a sexta, das 8h às 17h') on conflict (id) do nothing;

insert into servicos (id,categoria,nome,descricao,valor_texto,valores,documentos,observacoes,aviso,pendencias,duracao_min,ordem) values
 ('nascimento','Registro Civil','Registro de nascimento','Registro do recém-nascido e emissão da certidão.','Valor não informado no site','[]'::jsonb,'["Declaração de Nascido Vivo (DNV), com data e local do nascimento", "Documento oficial do declarante", "Documento oficial dos pais (e dos avós, se comparecerem)", "Certidão de casamento dos pais, se forem casados", "Após o prazo legal: comprovante de residência atualizado"]'::jsonb,'Registre em até 15 dias do nascimento, no cartório do local do parto ou da residência dos pais. Depois desse prazo, no local de residência. Reconhecimento de paternidade e registro tardio (Provimento 28 do CNJ) têm documentos próprios.',null,array['Valor']::text[],30,1),
 ('obito','Registro Civil','Registro de óbito','Registro de falecimento e natimorto, com certidão de óbito.','Valor não informado no site','[]'::jsonb,'["Declaração de Óbito (DO)", "Documento oficial de quem declara o óbito", "Documentos do falecido: identidade, CPF, certidão de nascimento ou casamento, CTPS, título de eleitor, PIS/PASEP e dados do INSS, quando houver", "Procuração por instrumento público, se o declarante for representado"]'::jsonb,'Prazo de 15 dias para o registro. Depois, só com determinação judicial. Plantão informado no site: (84) 98733-6453 e (84) 98103-6966.',null,array['Valor']::text[],30,2),
 ('segunda','Registro Civil','Segunda via de certidão','Certidão em breve relato, inteiro teor ou averbação.','A partir de R$ 102,05','[["Certidão breve relato", "R$ 102,05"], ["Certidão de inteiro teor digitada", "R$ 178,55"], ["Certidão reprográfica", "R$ 178,55"], ["Averbação em Registro Civil", "R$ 178,56"]]'::jsonb,'[]'::jsonb,'O site atual manda fazer o pedido em registrocivil.org.br ou pelo Fale Conosco.',null,array['Lista de documentos']::text[],30,3),
 ('casamento','Registro Civil','Casamento civil','Habilitação e celebração do casamento civil.','R$ 574,64','[["Ato de casamento", "R$ 557,54"], ["Publicação eletrônica do edital de proclamas", "R$ 17,10"], ["Total", "R$ 574,64"]]'::jsonb,'["Solteiro(a): certidão de nascimento original e legível", "Divorciado(a): certidão de casamento com averbação do divórcio e, se comunhão parcial, sentença com a partilha", "Viúvo(a): certidão de casamento com anotação do óbito, certidão de óbito e, se comunhão parcial, sentença ou escritura do inventário", "Comprovante de residência, em nome das partes ou dos pais", "Identidade e CPF ou CNH originais", "Duas testemunhas maiores de 18 anos, alfabetizadas, com identidade e CPF ou CNH"]'::jsonb,'Noivos e testemunhas comparecem juntos no ato de entrada. Maiores de 16 e menores de 18 precisam dos pais. A partir de 70 anos a separação de bens é obrigatória; a partir de 80, atestado de sanidade mental. Sem a cópia da partilha, o regime é separação de bens. Estrangeiros seguem o art. 82 do Código de Normas do RN.',null,'{}',30,4),
 ('procuracao','Notas','Procuração pública','Procuração pública conforme o Código de Normas do RN.','A partir de R$ 95,51','[["Procuração até 2 outorgantes", "R$ 95,51"], ["Outorgante adicional", "R$ 33,14"], ["Diligência", "R$ 26,12"], ["Certidão ou revogação", "R$ 49,50"], ["Abertura de firma", "R$ 8,84"]]'::jsonb,'["Outorgante: identidade, CPF, comprovante de residência e certidão de estado civil", "Procurador: identidade, CPF, comprovante de residência e certidão de estado civil", "Testemunhas, se a parte não puder assinar", "Atestado de sanidade mental se tiver 70 anos ou mais, ou sem lucidez (vale 30 dias)"]'::jsonb,'Atendimento das 8h às 17h, com agendamento obrigatório e documentação em mãos. Há documentos extras para procurações de inventário, empresa, imóvel, veículo e dados bancários.',null,'{}',30,5),
 ('apostila','Notas','Apostilamento de Haia','Apostila de documentos públicos para uso no exterior.','R$ 97,66','[["Apostilamento", "R$ 97,66"]]'::jsonb,'[]'::jsonb,'Só documentos públicos, ou particulares previamente reconhecidos por notário ou autoridade, conforme o art. 1º da Convenção de Haia.',null,array['Lista de documentos']::text[],30,6),
 ('certidoes','Notas','Certidões de procurações e escrituras','Segunda via de procuração, escritura ou inteiro teor.','A partir de R$ 49,50','[["Certidão de procuração, 2ª via", "R$ 49,50"], ["Certidão de escritura ou inteiro teor, 2ª via", "R$ 481,33"]]'::jsonb,'[]'::jsonb,'',null,array['Lista de documentos']::text[],30,7),
 ('escritura','Notas','Escrituras','Escrituras públicas, atas notariais, união estável e transferência de imóveis.','A partir de R$ 341,32','[["Emancipação, pacto antenupcial ou renúncia", "R$ 494,52"], ["Declaratória ou dissolução de união estável", "R$ 481,06"], ["Autorização de viagem", "R$ 481,06"], ["Ata notarial post mortem ou declaratória", "R$ 341,32"], ["Ata notarial geral, sem conteúdo financeiro", "R$ 341,32"], ["Ata notarial geral, com conteúdo financeiro", "R$ 913,36"], ["Transferência de imóvel", "Conforme a avaliação do bem"]]'::jsonb,'["Documentos pessoais das partes e comprovante de endereço", "Certidão de nascimento ou casamento atualizada até 90 dias", "Imóvel: certidão de ônus e negativas de tributos", "Atestado de sanidade mental, se tiver 70 anos ou mais", "Três testemunhas, se uma das partes não puder assinar"]'::jsonb,'Na transferência de imóvel urbano de pessoa física, o site cita ITIV de 3% e laudêmio de 2,5% (prefeitura), registro de 0,65% sobre a avaliação, mais escrituração e custas. Estrangeiros apresentam passaporte ou RNE/RNM, CPF e certidão de estado civil apostilada e traduzida.',null,'{}',30,8),
 ('divorcio','Notas','Divórcios','Divórcio direto ou conversão de separação, por escritura pública.','R$ 494,52','[["Divórcio ou conversão de separação", "R$ 494,52"], ["Certidão com averbação do divórcio", "R$ 178,56"], ["Cópia autenticada", "R$ 4,42"], ["Abertura de firma", "R$ 8,84"]]'::jsonb,'["Documento de identificação com foto e comprovantes de endereço", "Certidão de casamento (com averbação, se houve separação)", "Pacto antenupcial registrado, se houver", "Certidão de registro dos filhos em comum, se houver", "Pré-acordo assinado com advogado e carteira da OAB", "Certidão de ônus dos imóveis atualizada até 30 dias, IPTU ou ITR e CCIR com valor venal"]'::jsonb,'Divórcio direto: casal sem filhos menores ou incapazes e sem litígio. Havendo bens, o valor segue o valor dos bens. Três testemunhas se uma parte não assinar.',null,'{}',30,9),
 ('inventario','Notas','Inventários','Partilha de bens após um falecimento, por escritura.','Conforme os bens','[["Inventário", "Conforme os bens"], ["Cópia autenticada", "R$ 4,42"], ["Abertura de firma", "R$ 8,84"]]'::jsonb,'["Identificação do falecido, do meeiro, dos herdeiros e dos cônjuges, com comprovantes de endereço", "Certidão de óbito", "Certidões de nascimento ou casamento atualizadas até 90 dias", "Pré-acordo assinado com advogado e carteira da OAB", "Declaração dos herdeiros de inexistência de testamento", "Certidão de ônus dos imóveis (validade de 30 dias), IPTU ou ITR com valor venal", "Documentos de veículos, extratos bancários e certidões negativas, conforme os bens"]'::jsonb,'A página do site lista ainda os documentos para imóveis rurais (CCIR, ITR e IBAMA). Sem assinatura de uma parte, três testemunhas.',null,'{}',30,10),
 ('testamento','Notas','Testamentos','Registro da sua vontade sobre a partilha dos bens.','A partir de R$ 1.107,29','[["Bens até R$ 50 mil", "R$ 1.107,29"], ["De R$ 50 a 100 mil", "R$ 1.804,94"], ["De R$ 100 a 150 mil", "R$ 2.502,56"], ["De R$ 150 a 200 mil", "R$ 3.200,16"], ["Acima de R$ 200 mil", "R$ 3.897,81"]]'::jsonb,'["Identificação com foto e comprovantes de endereço", "Certidão de nascimento ou casamento, conforme o estado civil", "Certidão de ônus atualizada até 30 dias, se houver imóvel descrito", "Atestado de sanidade mental (neurologista, psiquiatra ou geriatra), se tiver 70 anos ou mais", "Quatro testemunhas, das quais duas assinam"]'::jsonb,'Depois da escritura, registre o testamento no Registro de Imóveis (art. 169, §5º do Código de Normas do RN).',null,'{}',30,11),
 ('abertura','Firma','Abertura de firma','Depósito do padrão da sua assinatura (fichamento).','R$ 4,42','[["Abertura de firma", "R$ 4,42"], ["Cópia autenticada", "R$ 4,42"]]'::jsonb,'["RG e CPF ou CNH originais e legíveis", "Cópia autenticada dos documentos"]'::jsonb,'','O site mostra R$ 4,42 nesta página e R$ 8,84 em outras. Confirmar o valor correto no painel.',array['Valor (divergente no site)']::text[],30,12),
 ('reconhecimento','Firma','Reconhecimento de firma','Autenticidade de assinatura em documentos.','A partir de R$ 4,42','[["Por semelhança", "R$ 4,42"], ["Por autenticidade", "R$ 4,42"], ["Termo de comparecimento (autenticidade)", "R$ 8,84"], ["Transferência de veículo, por autenticidade", "R$ 6,96"], ["Comunicado de venda DETRAN/RN", "R$ 29,54"]]'::jsonb,'[]'::jsonb,'Por autenticidade, a pessoa assina o Termo de Comparecimento no cartório.',null,array['Lista de documentos']::text[],30,13),
 ('autent','Firma','Autenticações','Cópias autenticadas e autenticação eletrônica.','A partir de R$ 4,42','[["Cópia autenticada (com originais)", "R$ 4,42"], ["Autenticação eletrônica", "R$ 8,84"]]'::jsonb,'["Documento original e a cópia"]'::jsonb,'A autenticação eletrônica vale para documentos emitidos e conferidos digitalmente.',null,'{}',30,14)
on conflict (id) do nothing;

insert into agenda_servico (servico_id) select id from servicos on conflict do nothing;
