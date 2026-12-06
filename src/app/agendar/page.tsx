import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { diaAberto, gerarSlots, proximosDias, type AgendaCfg } from "@/lib/slots";
import type { Servico } from "@/lib/types";
import { criarAgendamento } from "./actions";
import Turnstile from "@/components/Turnstile";

export const metadata = { title: "Agendar atendimento" };
type SP = { servico?: string; dia?: string; hora?: string; erro?: string };
const ERROS: Record<string, string> = {
  nome: "Informe nome e sobrenome.", cpf: "CPF inválido. Confira os 11 números.", telefone: "Informe DDD e número do WhatsApp.",
  email: "E-mail inválido.", lgpd: "Aceite o uso dos dados para continuar.",
  robo: "Não conseguimos confirmar que você é uma pessoa. Tente de novo.", limite: "Muitas tentativas ou muitos agendamentos em aberto para este telefone. Tente mais tarde ou ligue para o cartório.",
  horario: "Esse horário acabou de ser ocupado. Escolha outro.", servico: "Escolha um serviço.", geral: "Não foi possível agendar. Tente de novo.",
};
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default async function Agendar({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const db = await supabaseServer();
  const { data: lista } = await db.from("servicos").select("id,nome,categoria,duracao_min,valor_texto,documentos,responsavel:equipe(nome)").eq("ativo", true).order("ordem");
  const servicos = (lista ?? []) as unknown as (Servico & { responsavel: { nome: string } | null })[];
  const sv = servicos.find((s) => s.id === sp.servico);
  const erro = sp.erro ? ERROS[sp.erro] : null;

  // Passo 1: escolher o serviço
  if (!sv) {
    return (
      <main className="wrap" style={{ padding: "40px 20px 72px" }}>
        <h2>Qual serviço você precisa?</h2>
        {erro && <p className="err" style={{ marginTop: 12 }}>{erro}</p>}
        <div className="grid g2" style={{ marginTop: 20 }}>
          {servicos.map((s) => (
            <Link key={s.id} href={`/agendar?servico=${s.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <b>{s.nome}</b><div className="small muted">{s.valor_texto} · {s.responsavel?.nome ?? "responsável a definir"}</div>
            </Link>
          ))}
        </div>
      </main>
    );
  }

  const [{ data: ag }, { data: bl }] = await Promise.all([
    db.from("agenda_servico").select("*").eq("servico_id", sv.id).single(),
    db.from("bloqueios").select("data").eq("servico_id", sv.id),
  ]);
  const cfg: AgendaCfg = { abre: ag?.abre ?? "08:00", fecha: ag?.fecha ?? "17:00", dias: ag?.dias ?? [1, 2, 3, 4, 5] };
  const bloqueados = (bl ?? []).map((b) => b.data as string);
  const dias = proximosDias(14);
  const dia = sp.dia ?? (sp.hora ? new Date(new Date(sp.hora).getTime() - 3 * 3_600_000).toISOString().slice(0, 10) : undefined);
  const { data: ocupados } = dia ? await db.rpc("horarios_ocupados", { sid: sv.id, dia }) : { data: [] };
  const slots = dia ? gerarSlots(dia, sv.duracao_min, cfg, ocupados ?? [], new Date(), ag?.antecedencia_horas ?? 2) : [];
  const base = `/agendar?servico=${sv.id}`;

  return (
    <main className="wrap" style={{ padding: "40px 20px 72px", maxWidth: 760 }}>
      <Link href="/agendar">← Trocar serviço</Link>
      <h2 style={{ margin: "12px 0 4px" }}>{sv.nome}</h2>
      <p className="muted small">Agenda de {sv.responsavel?.nome ?? "responsável a definir"} · cada atendimento reserva {sv.duracao_min} minutos.</p>
      {erro && <p className="err" style={{ marginTop: 14 }} role="alert">{erro}</p>}

      <h3 style={{ margin: "26px 0 10px" }}>1. Escolha o dia</h3>
      <div className="days">
        {dias.map((d) => {
          const [y, m, dd] = d.split("-").map(Number);
          const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
          const ok = diaAberto(d, cfg, bloqueados);
          return (
            <Link key={d} href={`${base}&dia=${d}`} className={`day ${ok ? "" : "off"}`} aria-current={dia === d} aria-disabled={!ok}>
              <small>{WD[w]}</small><b>{dd}</b><small>{m}/{String(y).slice(2)}</small>
            </Link>
          );
        })}
      </div>

      {dia && (
        <>
          <h3 style={{ margin: "26px 0 4px" }}>2. Escolha o horário</h3>
          <div className="slots">
            {slots.map((s) => (
              <Link key={s.iso} href={`${base}&dia=${dia}&hora=${encodeURIComponent(s.iso)}`} className={`slot ${s.livre ? "" : "off"}`} aria-current={sp.hora === s.iso}>{s.hora}</Link>
            ))}
          </div>
        </>
      )}

      {sp.hora && (
        <form action={criarAgendamento} style={{ marginTop: 30 }}>
          <h3 style={{ marginBottom: 12 }}>3. Seus dados</h3>
          <input type="hidden" name="servico" value={sv.id} />
          <input type="hidden" name="inicio" value={sp.hora} />
          <input type="hidden" name="t" value={Date.now()} />
          <div aria-hidden="true" style={{ position: "absolute", left: -9999, height: 0, overflow: "hidden" }}>
            <label>Não preencha<input name="site" tabIndex={-1} autoComplete="off" /></label>
          </div>
          <div className="field"><label htmlFor="nome">Nome completo</label><input id="nome" name="nome" autoComplete="name" required /></div>
          <div className="field"><label htmlFor="cpf">CPF</label><input id="cpf" name="cpf" inputMode="numeric" autoComplete="off" required /></div>
          <div className="field"><label htmlFor="telefone">WhatsApp</label><input id="telefone" name="telefone" type="tel" inputMode="numeric" autoComplete="tel" required /></div>
          <div className="field"><label htmlFor="email">E-mail (opcional)</label><input id="email" name="email" type="email" autoComplete="email" /></div>
          {sv.documentos.length > 0 && (
            <div className="field"><label htmlFor="docs">Quantos documentos da lista você já separou?</label>
              <select id="docs" name="docs" defaultValue="0">{Array.from({ length: sv.documentos.length + 1 }, (_, i) => <option key={i} value={i}>{i} de {sv.documentos.length}</option>)}</select></div>
          )}
          <label className="check"><input type="checkbox" name="lgpd" required /><span className="small">Autorizo o uso dos meus dados somente para este atendimento, conforme a <Link href="/privacidade" target="_blank">política de privacidade</Link> (LGPD).</span></label>
          <Turnstile />
          <button className="btn" type="submit" style={{ marginTop: 14 }}>Confirmar agendamento</button>
        </form>
      )}
    </main>
  );
}
