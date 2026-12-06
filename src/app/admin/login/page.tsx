import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Área da equipe" };

async function entrar(formData: FormData) {
  "use server";
  const db = await supabaseServer();
  const { error } = await db.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("senha") ?? ""),
  });
  if (error) redirect("/admin/login?erro=1");
  redirect("/admin"); // o middleware leva a /admin/verificar se houver segundo fator
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <main className="wrap" style={{ padding: "64px 20px", maxWidth: 420 }}>
      <h2>Área da equipe</h2>
      <p className="muted" style={{ margin: "8px 0 20px" }}>Entre com seu e-mail institucional.</p>
      {erro && <p className="err" role="alert">E-mail ou senha incorretos.</p>}
      <form action={entrar}>
        <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
        <div className="field"><label htmlFor="senha">Senha</label><input id="senha" name="senha" type="password" autoComplete="current-password" required /></div>
        <button className="btn" type="submit">Entrar</button>
      </form>
    </main>
  );
}
