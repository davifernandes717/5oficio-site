import Link from "next/link";
import { redirect } from "next/navigation";
import MfaAtivar from "@/components/MfaAtivar";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Segurança da conta" };
export const dynamic = "force-dynamic";

async function desativar() {
  "use server";
  const db = await supabaseServer();
  const { data } = await db.auth.mfa.listFactors();
  for (const f of data?.totp ?? []) await db.auth.mfa.unenroll({ factorId: f.id });
  redirect("/admin/seguranca");
}

export default async function Seguranca() {
  const db = await supabaseServer();
  const { data: u } = await db.auth.getUser();
  if (!u.user) redirect("/admin/login");
  const { data } = await db.auth.mfa.listFactors();
  const ativo = (data?.totp ?? []).length > 0;
  return (
    <main className="wrap" style={{ padding: "32px 20px 72px", maxWidth: 560 }}>
      <Link href="/admin">← Painel</Link>
      <h2 style={{ margin: "12px 0 6px" }}>Segurança da conta</h2>
      <p className="muted small" style={{ marginBottom: 20 }}>{u.user.email}</p>
      <div className="card">
        <h3>Verificação em duas etapas</h3>
        {ativo ? (
          <>
            <p style={{ margin: "10px 0 14px" }}><span className="tag ok">Ativada</span> Ao entrar, o sistema pede o código do aplicativo.</p>
            <form action={desativar}><button className="btn ghost sm" type="submit">Desativar</button></form>
          </>
        ) : (
          <>
            <p className="muted small" style={{ margin: "8px 0 16px" }}>Além da senha, o login passa a pedir um código do celular. Recomendado para todos da equipe, principalmente para o tabelião.</p>
            <MfaAtivar />
          </>
        )}
      </div>
    </main>
  );
}
