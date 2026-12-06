import Link from "next/link";
import Reveal from "@/components/Reveal";
import { supabaseServer } from "@/lib/supabase/server";
import type { Cartorio, Servico } from "@/lib/types";

export const revalidate = 60;

const EQUIPE = [
  { nome: "Rodrigo Rafael de Souza Picardi", cargo: "Tabelião" },
  { nome: "Marcos Renato Alves de Moura", cargo: "Substituto(a)" },
  { nome: "Nilza Wilka Araújo de Carvalho", cargo: "Substituto(a)" },
];

export default async function Home() {
  const db = await supabaseServer();
  const { data } = await db
    .from("servicos")
    .select("*, responsavel:equipe(nome)")
    .eq("ativo", true)
    .order("ordem");
  const servicos = (data ?? []) as Servico[];
  const { data: cart } = await db.from("cartorio").select("*").single<Cartorio>();
  const mapa = `https://www.google.com/maps?q=${encodeURIComponent(cart?.endereco ?? "Rua Presidente Bandeira, 364, Alecrim, Natal RN")}&output=embed`;

  return (
    <main>
      <section className="hero">
        <div className="blob b1" />
        <div className="blob b2" />
        <div className="wrap">
          <div className="in">
            <span className="kick">Natal · Alecrim · desde o fim da década de 1940</span>
            <h1 style={{ marginTop: 16 }}>
              {["Cartório", "com", "hora", "marcada."].map((w, i) => (
                <span key={w} style={{ ["--i" as string]: i }}>{w}{" "}</span>
              ))}
            </h1>
            <p className="sub">Escolha o serviço, veja o valor e os documentos, e marque direto com o responsável.</p>
            <Link href="/agendar" className="btn">Agendar atendimento</Link>
          </div>
        </div>
      </section>

      <div className="strip" aria-hidden="true">
        <div className="track">
          {[...servicos, ...servicos].map((s, i) => <span key={i}>{s.nome}</span>)}
        </div>
      </div>

      <section className="sec alt" id="servicos">
        <div className="wrap">
          <Reveal>
            <div className="eyebrow">Serviços</div>
            <h2>Cada serviço tem um responsável</h2>
            <p className="muted" style={{ margin: "12px 0 28px", maxWidth: "58ch" }}>
              É ele quem cuida da agenda, dos documentos e do seu atendimento.
            </p>
          </Reveal>
          <div className="grid g3">
            {servicos.map((s, i) => (
              <Reveal key={s.id} delay={i % 3}>
                <article className="lc">
                  <span className="ic" aria-hidden="true">{s.nome.slice(0, 2).toUpperCase()}</span>
                  <div>
                    <span className="tag">{s.categoria}</span>
                    <h3 style={{ marginTop: 6 }}>{s.nome}</h3>
                    <p className="muted small">{s.descricao}</p>
                  </div>
                  <span className="tag ok" style={{ justifySelf: "start" }}>{s.valor_texto}</span>
                  <div className="resp">
                    {s.responsavel?.nome ? `Responsável: ${s.responsavel.nome}` : "Responsável a definir"}
                  </div>
                  <div className="acts">
                    <Link className="btn sm" href={`/agendar?servico=${s.id}`}>Agendar</Link>
                    <Link className="btn sm ghost" href={`/servicos/${s.id}`}>Valores e documentos</Link>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="quem-atende">
        <div className="wrap">
          <Reveal>
            <div className="eyebrow">Quem atende</div>
            <h2>Cartório do Alecrim há mais de cinco décadas</h2>
          </Reveal>
          <div className="grid g3" style={{ marginTop: 24 }}>
            {EQUIPE.map((m, i) => (
              <Reveal key={m.nome} delay={i}>
                <div className="card"><span className="tag">{m.cargo}</span><h3 style={{ marginTop: 10 }}>{m.nome}</h3></div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sec alt" id="como-funciona">
        <div className="wrap">
          <Reveal>
            <div className="eyebrow">Como funciona</div>
            <h2>Do agendamento ao atendimento, em quatro passos</h2>
          </Reveal>
          <ol className="steps">
            {[
              ["Escolha o serviço", "Veja valores e documentos antes de sair de casa."],
              ["Marque dia e hora", "A agenda é do responsável pelo serviço, então o horário é real."],
              ["Informe seus dados", "Nome, CPF e WhatsApp. O CPF fica criptografado."],
              ["Compareça", "Leve os originais e apresente o código na recepção."],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i}>
                <li className="card"><span className="n">{i + 1}</span><h3>{t}</h3><p className="muted small">{d}</p></li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="sec" id="documentos">
        <div className="wrap two">
          <Reveal>
            <div className="eyebrow">Antes de vir</div>
            <h2>O que levar na maioria dos atendimentos</h2>
            <p className="muted" style={{ margin: "12px 0 0", maxWidth: "46ch" }}>
              A lista exata muda por serviço. Abra a ficha do serviço para ver os documentos específicos.
            </p>
          </Reveal>
          <Reveal delay={1}>
            <ul className="checklist">
              {["Documento oficial com foto (original)", "CPF", "Comprovante de residência recente", "Certidões ou documentos do ato, conforme o serviço", "Documentos de todas as partes, quando houver mais de uma pessoa"].map((t) => (
                <li key={t}><label><input type="checkbox" /> <span>{t}</span></label></li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="sec alt" id="duvidas">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <Reveal><div className="eyebrow">Dúvidas</div><h2>Perguntas frequentes</h2></Reveal>
          <Reveal delay={1}>
            <div className="faq">
              {[
                ["Preciso agendar para ser atendido?", "O agendamento reserva o seu horário com o responsável pelo serviço e evita fila. Para saber se o serviço aceita atendimento sem hora marcada, ligue para o cartório."],
                ["Como cancelo ou remarco?", "Ligue para o cartório com o código do agendamento. Em breve, o cancelamento também poderá ser feito pelo site."],
                ["Onde vejo os valores?", "Na ficha de cada serviço. Os valores seguem a tabela de emolumentos e podem ser atualizados pela tabela oficial."],
                ["Meus dados estão seguros?", "O CPF é guardado criptografado e só o responsável do serviço acessa o seu agendamento. Leia a política de privacidade."],
                ["Recebo confirmação?", "Você recebe o código na tela. Se informar o e-mail, enviamos a confirmação e um lembrete no dia anterior."],
              ].map(([q, a]) => (
                <details key={q}><summary>{q}</summary><p className="muted">{a}</p></details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="sec" id="mapa">
        <div className="wrap two">
          <Reveal>
            <div className="eyebrow">Como chegar</div>
            <h2>No Alecrim, em Natal</h2>
            <p style={{ margin: "14px 0 4px" }}>{cart?.endereco}</p>
            <p className="muted">{cart?.horario_texto}</p>
            <p className="muted">{cart?.telefone}{cart?.telefone2 ? ` · ${cart.telefone2}` : ""}</p>
          </Reveal>
          <Reveal delay={1}>
            <iframe className="map" title="Mapa do 5º Ofício de Notas" src={mapa} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </Reveal>
        </div>
      </section>
    </main>
  );
}
