import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Política de privacidade" };
export const revalidate = 300;

export default async function Privacidade() {
  const db = await supabaseServer();
  const { data: c } = await db.from("cartorio").select("email,telefone,endereco").single();
  return (
    <main className="wrap prose" style={{ padding: "48px 20px 80px", maxWidth: 760 }}>
      <div className="eyebrow">LGPD · Lei nº 13.709/2018</div>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)" }}>Política de privacidade</h1>
      <p className="muted small" style={{ margin: "10px 0 28px" }}>
        Texto-base para o agendamento online. Deve ser revisado pelo tabelião e pelo encarregado de dados antes da divulgação.
      </p>

      <h2>Quem trata seus dados</h2>
      <p>O <b>5º Ofício de Notas</b> ({c?.endereco}) é o controlador dos dados coletados neste site.</p>

      <h2>Quais dados coletamos e para quê</h2>
      <ul>
        <li><b>Nome, CPF e telefone (WhatsApp)</b>: identificar você e confirmar ou remarcar o atendimento.</li>
        <li><b>E-mail (opcional)</b>: enviar a confirmação e o lembrete do agendamento.</li>
        <li><b>Serviço, data e horário escolhidos</b> e quantos documentos você já separou: organizar a agenda do responsável pelo serviço.</li>
      </ul>
      <p>Não usamos esses dados para publicidade e não os vendemos.</p>

      <h2>Base legal</h2>
      <p>Seu consentimento, marcado no formulário, e a execução do atendimento que você pediu (art. 7º, I e V, da LGPD). Os atos do cartório seguem a legislação notarial e registral, que pode exigir a guarda de informações por prazos próprios.</p>

      <h2>Como protegemos</h2>
      <ul>
        <li>O CPF é guardado <b>criptografado</b>. A equipe vê apenas os dois últimos dígitos.</li>
        <li>Cada responsável acessa somente os agendamentos do próprio serviço.</li>
        <li>Alterações importantes ficam registradas em trilha de auditoria.</li>
        <li>A conexão com o site é protegida (HTTPS).</li>
      </ul>

      <h2>Com quem compartilhamos</h2>
      <p>Com os prestadores que mantêm o site no ar (hospedagem e banco de dados) e, se você informar e-mail, com o serviço que envia a mensagem. Eles tratam os dados apenas para nos prestar o serviço. Também podemos compartilhar quando a lei ou uma ordem judicial exigir.</p>

      <h2>Por quanto tempo guardamos</h2>
      <p>Os dados do agendamento são mantidos pelo tempo necessário ao atendimento e às obrigações legais do cartório. <i>Prazo exato: a definir pelo cartório.</i></p>

      <h2>Seus direitos</h2>
      <p>Você pode pedir confirmação do tratamento, acesso, correção, anonimização ou eliminação dos dados, informação sobre compartilhamento e a revogação do consentimento (art. 18 da LGPD). Para isso, escreva para <a href={`mailto:${c?.email}`}>{c?.email}</a> ou ligue para {c?.telefone}.</p>

      <h2>Cookies</h2>
      <p>O site público não usa cookies de publicidade nem de rastreamento. A área da equipe usa um cookie de sessão necessário para o login.</p>
    </main>
  );
}
