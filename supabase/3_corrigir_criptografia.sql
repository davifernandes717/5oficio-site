-- Correção: no Supabase a criptografia (pgcrypto) fica no esquema 'extensions'.
-- Rode uma vez no SQL Editor.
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
