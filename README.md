# 5º Ofício Digital

Site e agendamento do 5º Ofício de Notas (Natal/RN). Next.js 15 + Supabase (PostgreSQL, login, RLS).
Cada serviço tem a própria agenda, gerida pelo seu responsável.

## Como rodar

1. Instale o Node.js 20 ou superior (https://nodejs.org).
2. `npm install`
3. Crie um projeto no Supabase (região São Paulo). No SQL Editor, rode nesta ordem:
   `supabase/migrations/0001_schema.sql` e depois `supabase/seed.sql`.
4. Copie `.env.example` para `.env.local` e preencha as chaves do projeto. `CPF_CHAVE` deve ser longa e aleatória.
5. Em Authentication > Users, crie o primeiro usuário e rode no SQL Editor:
   `insert into equipe (id, nome, cargo, papel) values ('<id do usuário>', 'Nome', 'Tabelião', 'admin');`
6. `npm run dev` e abra http://localhost:3000

## Estrutura

- `supabase/migrations/0001_schema.sql`: tabelas, regra anti-duplicidade de horário, RLS e auditoria.
- `supabase/seed.sql`: 14 serviços com dados do site oficial (campo `pendencias` mostra o que falta).
- `src/app`: site público (`/`, `/servicos/[id]`, `/agendar`) e área da equipe (`/admin`).
- `src/lib/slots.ts`: geração de horários por serviço (fuso America/Fortaleza).

## Segurança

- O público só lê conteúdo. Todo agendamento passa por ação de servidor com validação e `service_role`.
- O CPF é criptografado no banco (pgcrypto). Responsáveis só leem o próprio serviço (RLS).
- Antes de ir ao ar: política de privacidade, canal do titular (LGPD) e revisão das normas do CNJ.

## Pendente (próximas etapas)

- Atribuir o responsável de cada serviço (`servicos.responsavel_id`) e cadastrar a equipe.
- Lembretes por WhatsApp e e-mail, 2º fator para a equipe, captcha e limite de tentativas.
- Demais seções da landing do protótipo (marquee, passos animados, checklist, mapa, FAQ).
- Telas do tabelião: cadastro de equipe, dados do cartório e responsáveis por serviço.
