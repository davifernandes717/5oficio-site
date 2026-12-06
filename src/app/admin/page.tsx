import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { STATUS_LABEL } from "@/lib/types";

export const metadata = { title: "Painel" };
export const dynamic = "force-dynamic";

const PROXIMO: Record<string, string> = { agendado: "em_atendimento", em_atendimento: "concluido" };

async function avancar(formData: FormData) {
  "use server";
  const db = await supabaseServer();
  const novo = PROXIMO[String(formData.get("status"))];
  if (novo) await db.from("agendamentos").update({ status: novo }).eq("id", String(formData.get("id")));
  redirect("/admin");
}
async function sair() {
  "use server";
  const db = await supabaseServer();
  await db.auth.signOut();
  redirect("/admin/login");
}

type Linha = {
  id: string; codigo: string; inicio: string; status: string; docs_prontos: number;
  servicos: { nome: string } | null; clientes: { nome: string; telefone: string } | null;
};

export default async function Painel() {
  const db = await supabaseServer();
  const { data: u } = await db.auth.getUser();
  if (!u.user) redirect("/admin/login");

  // O RLS já limita: o responsável vê só o próprio serviço, o admin vê tudo.
  const [{ data: eu }, { data: ags }, { data: svs }] = await Promise.all([
    db.from("equipe").select("nome,papel").eq("id", u.user.id).maybeSingle(),
    db.from("agendamentos").select("id,codigo,inicio,status,docs_prontos,servicos(nome),clientes(nome,telefone)")
      .gte("inicio", new Date(Date.now() - 12 * 3_600_000).toISOString()).neq("status", "cancelado").order("inicio").limit(200),
    db.from("servicos").select("id,nome,pendencias,responsavel_id").order("ordem"),
  ]);
  const { data: fatores } = await db.auth.mfa.listFactors();
  const semMfa = (fatores?.totp ?? []).length === 0;
  const linhas = (ags ?? []) as unknown as Linha[];
  const fmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <main className="wrap" style={{ padding: "32px 20px 72px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <h2>Agenda</h2>
          <p className="muted small">{eu?.nome ?? u.user.email} · {eu?.papel === "admin" ? "Tabelião / administração" : "Responsável pelo serviço"}</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>{eu?.papel === "admin" && <Link className="btn sm" href="/admin/equipe">Equipe e cartório</Link>}<Link className="btn ghost sm" href="/admin/seguranca">Segurança</Link><form action={sair}><button className="btn ghost sm" type="submit">Sair</button></form></div>
      </div>

      {semMfa && (
        <p className="card small" style={{ marginTop: 16, borderColor: "var(--accent)" }}>
          Proteja sua conta: <Link href="/admin/seguranca">ative a verificação em duas etapas</Link>.
        </p>
      )}
      <div style={{ overflowX: "auto", marginTop: 20 }}>
        <table>
          <thead><tr><th>Quando</th><th>Cliente</th><th>Serviço</th><th>Docs</th><th>Código</th><th>Status</th></tr></thead>
          <tbody>
            {linhas.length === 0 && <tr><td colSpan={6} className="muted">Nenhum agendamento por enquanto.</td></tr>}
            {linhas.map((a) => (
              <tr key={a.id}>
                <td><b>{fmt.format(new Date(a.inicio))}</b></td>
                <td>{a.clientes?.nome}<div className="small muted">{a.clientes?.telefone}
                  {a.clientes?.telefone && <> · <a href={`https://wa.me/55${a.clientes.telefone.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá, ${a.clientes.nome.split(" ")[0]}! Lembrete do seu atendimento no 5º Ofício de Notas em ${fmt.format(new Date(a.inicio))} (código ${a.codigo}). Traga os documentos originais.`)}`} target="_blank" rel="noreferrer">WhatsApp</a></>}</div></td>
                <td>{a.servicos?.nome}</td>
                <td>{a.docs_prontos}</td>
                <td>{a.codigo}</td>
                <td>
                  {PROXIMO[a.status] ? (
                    <form action={avancar}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={a.status} />
                      <button className="btn sm ghost" type="submit">{STATUS_LABEL[a.status]} →</button></form>
                  ) : <span className="tag ok">{STATUS_LABEL[a.status]}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ margin: "36px 0 10px" }}>Serviços</h3>
      <div className="grid g2">
        {(svs ?? []).map((s) => (
          <Link key={s.id} href={`/admin/servico/${s.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <b>{s.nome}</b>
            <div style={{ marginTop: 6 }}>
              {(s.pendencias as string[]).map((p) => <span key={p} className="tag warn" style={{ marginRight: 4 }}>{p}</span>)}
              {!s.responsavel_id && <span className="tag warn">Responsável</span>}
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
