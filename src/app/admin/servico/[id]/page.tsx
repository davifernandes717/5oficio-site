import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Configurar serviço" };
export const dynamic = "force-dynamic";
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

async function salvar(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const db = await supabaseServer();
  const linhas = (k: string) => String(formData.get(k) ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const dias = DIAS.map((_, i) => i).filter((i) => formData.get(`dia${i}`) === "on");
  const documentos = linhas("documentos");

  // O RLS garante: só admin ou o responsável deste serviço consegue gravar.
  const pend = String(formData.get("pend") ?? "").split("|").filter(Boolean)
    .filter((p) => !(p === "Lista de documentos" && documentos.length) && !(p.startsWith("Valor") && String(formData.get("valor_texto")).trim() !== String(formData.get("valor_antigo"))));
  await db.from("servicos").update({
    valor_texto: String(formData.get("valor_texto") ?? ""),
    documentos, observacoes: String(formData.get("observacoes") ?? ""),
    duracao_min: Number(formData.get("duracao_min")) || 30, pendencias: pend,
  }).eq("id", id);
  await db.from("agenda_servico").update({
    abre: String(formData.get("abre")), fecha: String(formData.get("fecha")), dias,
  }).eq("servico_id", id);
  redirect(`/admin/servico/${id}?salvo=1`);
}
async function bloquear(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const db = await supabaseServer();
  const data = String(formData.get("data") ?? "");
  if (data) await db.from("bloqueios").upsert({ servico_id: id, data, motivo: String(formData.get("motivo") ?? "") || null }, { onConflict: "servico_id,data" });
  redirect(`/admin/servico/${id}`);
}
async function liberar(formData: FormData) {
  "use server";
  const db = await supabaseServer();
  await db.from("bloqueios").delete().eq("id", Number(formData.get("bid")));
  redirect(`/admin/servico/${String(formData.get("id"))}`);
}

export default async function Config({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> }) {
  const { id } = await params;
  const { salvo } = await searchParams;
  const db = await supabaseServer();
  const [{ data: s }, { data: ag }, { data: bl }] = await Promise.all([
    db.from("servicos").select("*").eq("id", id).maybeSingle(),
    db.from("agenda_servico").select("*").eq("servico_id", id).maybeSingle(),
    db.from("bloqueios").select("id,data,motivo").eq("servico_id", id).order("data"),
  ]);
  if (!s || !ag) notFound();

  return (
    <main className="wrap" style={{ padding: "32px 20px 72px", maxWidth: 760 }}>
      <Link href="/admin">← Agenda</Link>
      <h2 style={{ margin: "12px 0 16px" }}>{s.nome}</h2>
      {salvo && <p className="tag ok" role="status">Alterações salvas. O site já mostra a nova versão.</p>}

      <form action={salvar} className="card" style={{ marginTop: 14 }}>
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="pend" value={(s.pendencias as string[]).join("|")} />
        <input type="hidden" name="valor_antigo" value={s.valor_texto ?? ""} />
        <div className="grid g3">
          <div className="field"><label htmlFor="abre">Abre</label><input id="abre" name="abre" type="time" defaultValue={String(ag.abre).slice(0, 5)} /></div>
          <div className="field"><label htmlFor="fecha">Fecha</label><input id="fecha" name="fecha" type="time" defaultValue={String(ag.fecha).slice(0, 5)} /></div>
          <div className="field"><label htmlFor="dur">Duração (min)</label><input id="dur" name="duracao_min" type="number" min={5} max={240} step={5} defaultValue={s.duracao_min} /></div>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
          <legend style={{ fontWeight: 600, fontSize: 14 }}>Dias de atendimento</legend>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 6 }}>
            {DIAS.map((d, i) => <label key={d}><input type="checkbox" name={`dia${i}`} defaultChecked={(ag.dias as number[]).includes(i)} /> {d}</label>)}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="valor">Valor exibido</label><input id="valor" name="valor_texto" defaultValue={s.valor_texto ?? ""} /></div>
        <div className="field"><label htmlFor="docs">Documentos (um por linha)</label><textarea id="docs" name="documentos" rows={6} defaultValue={(s.documentos as string[]).join("\n")} /></div>
        <div className="field"><label htmlFor="obs">Observações para o cidadão</label><textarea id="obs" name="observacoes" rows={4} defaultValue={s.observacoes ?? ""} /></div>
        <button className="btn" type="submit">Salvar</button>
      </form>

      <h3 style={{ margin: "30px 0 10px" }}>Datas bloqueadas</h3>
      <form action={bloquear} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
        <input type="hidden" name="id" value={s.id} />
        <div className="field" style={{ margin: 0 }}><label htmlFor="data">Data</label><input id="data" name="data" type="date" required /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor="motivo">Motivo</label><input id="motivo" name="motivo" /></div>
        <button className="btn sm" type="submit">Bloquear</button>
      </form>
      <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
        {(bl ?? []).map((b) => (
          <form key={b.id} action={liberar} className="check" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <input type="hidden" name="id" value={s.id} /><input type="hidden" name="bid" value={b.id} />
            <span>{String(b.data).split("-").reverse().join("/")} {b.motivo ? `· ${b.motivo}` : ""}</span>
            <button className="btn sm ghost" type="submit">Liberar</button>
          </form>
        ))}
      </div>
    </main>
  );
}
