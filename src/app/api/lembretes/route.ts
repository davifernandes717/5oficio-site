import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { enviarEmail, esc, quando } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Rodada diária (Vercel Cron): lembra por e-mail quem tem atendimento amanhã e limpa tentativas antigas. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const db = supabaseService();
  const agora = Date.now();
  // Amanhã no fuso de Natal (UTC-3): das 00:00 às 24:00 locais.
  const local = new Date(agora - 3 * 3_600_000);
  const amanha = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1));
  const ini = new Date(amanha.getTime() + 3 * 3_600_000).toISOString();
  const fim = new Date(amanha.getTime() + 27 * 3_600_000).toISOString();

  const { data } = await db
    .from("agendamentos")
    .select("id, codigo, inicio, servicos(nome), clientes(nome, email)")
    .gte("inicio", ini).lt("inicio", fim).eq("status", "agendado").is("lembrete_enviado_em", null);
  const { data: cart } = await db.from("cartorio").select("endereco").single();

  let enviados = 0;
  for (const a of (data ?? []) as unknown as { id: string; codigo: string; inicio: string; servicos: { nome: string } | null; clientes: { nome: string; email: string | null } | null }[]) {
    const email = a.clientes?.email;
    if (!email) continue;
    const ok = await enviarEmail(
      email,
      `Lembrete: seu atendimento é amanhã · ${a.codigo}`,
      `<p>Olá, ${esc((a.clientes?.nome ?? "").split(" ")[0])}.</p><p>Lembrete do seu atendimento de <b>${esc(a.servicos?.nome ?? "")}</b>: <b>${esc(quando(a.inicio))}</b>.</p>
       <p>Código: <b>${esc(a.codigo)}</b>. Leve os documentos originais. ${esc(cart?.endereco ?? "")}</p>`,
    );
    if (ok) {
      await db.from("agendamentos").update({ lembrete_enviado_em: new Date().toISOString() }).eq("id", a.id);
      enviados++;
    }
  }
  await db.from("tentativas").delete().lt("criado_em", new Date(agora - 24 * 3_600_000).toISOString());
  return NextResponse.json({ candidatos: data?.length ?? 0, enviados });
}
