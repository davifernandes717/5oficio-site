import Link from "next/link";
import Reveal from "@/components/Reveal";
import { supabaseServer } from "@/lib/supabase/server";
import type { Servico } from "@/lib/types";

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
    </main>
  );
}
