import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import type { Servico } from "@/lib/types";

export default async function ServicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseServer();
  const { data } = await db.from("servicos").select("*, responsavel:equipe(nome)").eq("id", id).maybeSingle();
  const s = data as Servico | null;
  if (!s) notFound();

  return (
    <main className="wrap" style={{ padding: "40px 20px 72px" }}>
      <Link href="/#servicos">← Todos os serviços</Link>
      <div style={{ marginTop: 16 }}>
        <span className="tag">{s.categoria}</span>
        <h2 style={{ margin: "8px 0 6px" }}>{s.nome}</h2>
        <p className="muted">{s.descricao}</p>
      </div>
      <div className="grid g3" style={{ margin: "20px 0" }}>
        <div className="card"><div className="small muted">Valor</div><b>{s.valor_texto}</b></div>
        <div className="card"><div className="small muted">Responsável pela agenda</div><b>{s.responsavel?.nome ?? "A definir"}</b></div>
        <div className="card"><div className="small muted">Duração do atendimento</div><b>{s.duracao_min} minutos</b></div>
      </div>

      {s.valores.length > 0 && (
        <>
          <h3 style={{ margin: "22px 0 8px" }}>Valores</h3>
          <div className="card" style={{ padding: "6px 18px" }}>
            {s.valores.map(([rotulo, valor]) => (
              <div key={rotulo} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                <span>{rotulo}</span><b style={{ whiteSpace: "nowrap" }}>{valor}</b>
              </div>
            ))}
          </div>
        </>
      )}
      {s.aviso && <p className="err" style={{ marginTop: 12 }}>{s.aviso}</p>}

      {s.documentos.length > 0 && (
        <>
          <h3 style={{ margin: "22px 0 10px" }}>Leve estes documentos</h3>
          {s.documentos.map((d) => <div className="check" key={d}><span aria-hidden="true">✓</span><span>{d}</span></div>)}
        </>
      )}
      {s.observacoes && (<><h3 style={{ margin: "22px 0 8px" }}>Bom saber</h3><p className="muted">{s.observacoes}</p></>)}
      {s.pendencias.length > 0 && (
        <p className="small muted" style={{ marginTop: 18 }}>Ainda não publicado: {s.pendencias.join(", ")}. O responsável completa no painel.</p>
      )}
      <div style={{ marginTop: 24 }}><Link className="btn" href={`/agendar?servico=${s.id}`}>Agendar este serviço</Link></div>
    </main>
  );
}
