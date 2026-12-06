import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer, supabaseService } from "@/lib/supabase/server";

export const metadata = { title: "Equipe e cartório" };
export const dynamic = "force-dynamic";

/** Só o administrador entra aqui. Devolve o cliente já autenticado. */
async function exigirAdmin() {
  const db = await supabaseServer();
  const { data: u } = await db.auth.getUser();
  if (!u.user) redirect("/admin/login");
  const { data: eu } = await db.from("equipe").select("papel").eq("id", u.user.id).maybeSingle();
  if (eu?.papel !== "admin") redirect("/admin");
  return db;
}
const volta = (msg: string, tipo: "ok" | "erro" = "ok") => redirect(`/admin/equipe?${tipo}=${encodeURIComponent(msg)}`);

async function salvarCartorio(formData: FormData) {
  "use server";
  const db = await exigirAdmin();
  const campo = (k: string) => String(formData.get(k) ?? "").trim();
  const { error } = await db.from("cartorio").update({
    telefone: campo("telefone"), telefone2: campo("telefone2") || null, email: campo("email"),
    endereco: campo("endereco"), horario_texto: campo("horario_texto"),
  }).eq("id", 1);
  revalidatePath("/", "layout");
  if (error) volta("Não foi possível salvar os dados do cartório.", "erro");
  volta("Dados do cartório salvos.");
}

async function definirResponsavel(formData: FormData) {
  "use server";
  const db = await exigirAdmin();
  const resp = String(formData.get("responsavel") ?? "");
  const { error } = await db.from("servicos").update({ responsavel_id: resp || null }).eq("id", String(formData.get("servico")));
  revalidatePath("/", "layout");
  if (error) volta("Não foi possível definir o responsável.", "erro");
  volta("Responsável atualizado.");
}

async function criarPessoa(formData: FormData) {
  "use server";
  await exigirAdmin();
  const nome = String(formData.get("nome") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const senha = String(formData.get("senha") ?? "");
  const cargo = String(formData.get("cargo") ?? "").trim() || null;
  const papel = formData.get("papel") === "admin" ? "admin" : "responsavel";
  if (nome.split(/\s+/).length < 2) volta("Informe nome e sobrenome.", "erro");
  if (!/^\S+@\S+\.\S+$/.test(email)) volta("E-mail inválido.", "erro");
  if (senha.length < 8) volta("A senha temporária precisa ter pelo menos 8 caracteres.", "erro");

  const svc = supabaseService();
  const { data, error } = await svc.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error || !data.user) volta(error?.message.includes("already") ? "Esse e-mail já tem cadastro." : "Não foi possível criar o usuário.", "erro");
  const { error: e2 } = await svc.from("equipe").insert({ id: data.user!.id, nome, cargo, papel });
  if (e2) {
    await svc.auth.admin.deleteUser(data.user!.id); // não deixa usuário sem perfil
    volta("Não foi possível cadastrar a pessoa na equipe.", "erro");
  }
  revalidatePath("/admin/equipe");
  volta(`${nome} foi cadastrado(a). Passe o e-mail e a senha temporária e peça para trocar no primeiro acesso.`);
}

type Pessoa = { id: string; nome: string; cargo: string | null; papel: string };

export default async function EquipePage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const db = await exigirAdmin();
  const sp = await searchParams;
  const [{ data: cart }, { data: pessoas }, { data: svs }] = await Promise.all([
    db.from("cartorio").select("*").eq("id", 1).single(),
    db.from("equipe").select("id,nome,cargo,papel").order("nome"),
    db.from("servicos").select("id,nome,categoria,responsavel_id,pendencias").order("ordem"),
  ]);
  const equipe = (pessoas ?? []) as Pessoa[];

  return (
    <main className="wrap" style={{ padding: "32px 20px 72px", maxWidth: 860 }}>
      <Link href="/admin">← Agenda</Link>
      <h2 style={{ margin: "12px 0 16px" }}>Equipe e cartório</h2>
      {sp.ok && <p className="tag ok" role="status" style={{ marginBottom: 12 }}>{sp.ok}</p>}
      {sp.erro && <p className="err" role="alert">{sp.erro}</p>}

      <section className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 4 }}>Responsável por serviço</h3>
        <p className="muted small" style={{ marginBottom: 12 }}>Quem for escolhido passa a comandar a agenda do serviço e só vê os agendamentos dele.</p>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Serviço</th><th>Responsável</th></tr></thead>
            <tbody>
              {(svs ?? []).map((s) => (
                <tr key={s.id}>
                  <td><b>{s.nome}</b><div className="small muted">{s.categoria}</div></td>
                  <td>
                    <form action={definirResponsavel} style={{ display: "flex", gap: 8 }}>
                      <input type="hidden" name="servico" value={s.id} />
                      <select className="input" name="responsavel" defaultValue={s.responsavel_id ?? ""} aria-label={`Responsável por ${s.nome}`} style={{ minWidth: 180 }}>
                        <option value="">A definir</option>
                        {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                      </select>
                      <button className="btn sm" type="submit">Salvar</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 10 }}>Pessoas com acesso</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          {equipe.map((p) => <span key={p.id} className={`tag ${p.papel === "admin" ? "warn" : ""}`}>{p.nome} · {p.papel === "admin" ? "Administração" : p.cargo || "Responsável"}</span>)}
        </div>
        <h3 style={{ fontSize: 16, marginBottom: 8 }}>Cadastrar nova pessoa</h3>
        <form action={criarPessoa}>
          <div className="grid g2">
            <div className="field"><label htmlFor="n">Nome completo</label><input id="n" name="nome" required /></div>
            <div className="field"><label htmlFor="c">Cargo (opcional)</label><input id="c" name="cargo" placeholder="Ex.: Escrevente" /></div>
            <div className="field"><label htmlFor="e">E-mail</label><input id="e" name="email" type="email" autoComplete="off" required /></div>
            <div className="field"><label htmlFor="s">Senha temporária (8 ou mais caracteres)</label><input id="s" name="senha" type="text" autoComplete="off" minLength={8} required /></div>
          </div>
          <div className="field" style={{ maxWidth: 320 }}><label htmlFor="p">Perfil</label>
            <select id="p" name="papel" defaultValue="responsavel"><option value="responsavel">Responsável por serviço</option><option value="admin">Administração (vê tudo)</option></select></div>
          <button className="btn" type="submit">Cadastrar</button>
        </form>
      </section>

      <section className="card">
        <h3 style={{ marginBottom: 10 }}>Dados do cartório</h3>
        <form action={salvarCartorio}>
          <div className="grid g2">
            <div className="field"><label htmlFor="t1">Telefone principal</label><input id="t1" name="telefone" defaultValue={cart?.telefone ?? ""} /></div>
            <div className="field"><label htmlFor="t2">Outro telefone</label><input id="t2" name="telefone2" defaultValue={cart?.telefone2 ?? ""} /></div>
            <div className="field"><label htmlFor="em">E-mail</label><input id="em" name="email" type="email" defaultValue={cart?.email ?? ""} /></div>
            <div className="field"><label htmlFor="h">Horário de funcionamento</label><input id="h" name="horario_texto" defaultValue={cart?.horario_texto ?? ""} /></div>
          </div>
          <div className="field"><label htmlFor="en">Endereço</label><input id="en" name="endereco" defaultValue={cart?.endereco ?? ""} /></div>
          <button className="btn" type="submit">Salvar dados</button>
        </form>
      </section>
    </main>
  );
}
