"use server";
import { redirect } from "next/navigation";
import { supabaseService } from "@/lib/supabase/server";
import { cpfValido } from "@/lib/types";
import { ipHash, limiteExcedido, turnstileOk } from "@/lib/antibot";
import { enviarEmail, esc, quando } from "@/lib/email";
import { diaAberto, gerarSlots, type AgendaCfg } from "@/lib/slots";

/** Cria o agendamento. Toda validação acontece aqui, no servidor. */
export async function criarAgendamento(formData: FormData) {
  const servico = String(formData.get("servico") ?? "");
  const inicio = String(formData.get("inicio") ?? "");
  const nome = String(formData.get("nome") ?? "").trim();
  const cpf = String(formData.get("cpf") ?? "").replace(/\D/g, "");
  const tel = String(formData.get("telefone") ?? "").replace(/\D/g, "");
  const email = String(formData.get("email") ?? "").trim();
  const consent = formData.get("lgpd") === "on";
  const docs = Number(formData.get("docs") ?? 0) || 0;
  const volta = `/agendar?servico=${encodeURIComponent(servico)}&hora=${encodeURIComponent(inicio)}`;

  // Robôs: campo-isca preenchido, formulário enviado rápido demais, captcha e limite por IP.
  const t0 = Number(formData.get("t") ?? 0);
  if (formData.get("site") || !t0 || Date.now() - t0 < 3000) redirect(`${volta}&erro=robo`);
  if (!(await turnstileOk(String(formData.get("cf-turnstile-response") ?? "")))) redirect(`${volta}&erro=robo`);
  if (await limiteExcedido(await ipHash())) redirect(`${volta}&erro=limite`);

  if (nome.split(/\s+/).length < 2) redirect(`${volta}&erro=nome`);
  if (!cpfValido(cpf)) redirect(`${volta}&erro=cpf`);
  if (tel.length < 10 || tel.length > 11) redirect(`${volta}&erro=telefone`);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) redirect(`${volta}&erro=email`);
  if (!consent) redirect(`${volta}&erro=lgpd`);

  const db = supabaseService();
  const [{ data: sv }, { data: ag }, { data: bl }] = await Promise.all([
    db.from("servicos").select("duracao_min").eq("id", servico).eq("ativo", true).maybeSingle(),
    db.from("agenda_servico").select("*").eq("servico_id", servico).maybeSingle(),
    db.from("bloqueios").select("data").eq("servico_id", servico),
  ]);
  if (!sv || !ag) redirect("/agendar?erro=servico");

  // O horário precisa existir na agenda do serviço e estar livre agora.
  const dia = new Date(new Date(inicio).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  const cfg: AgendaCfg = { abre: ag.abre, fecha: ag.fecha, dias: ag.dias };
  if (!diaAberto(dia, cfg, (bl ?? []).map((b) => b.data))) redirect(`${volta}&erro=horario`);
  const { data: ocupados } = await db.rpc("horarios_ocupados", { sid: servico, dia });
  const slot = gerarSlots(dia, sv.duracao_min, cfg, ocupados ?? [], new Date(), ag.antecedencia_horas)
    .find((s) => s.iso === new Date(inicio).toISOString());
  if (!slot?.livre) redirect(`${volta}&erro=horario`);

  // No máximo 3 atendimentos futuros em aberto por telefone.
  const { data: abertos } = await db.from("agendamentos")
    .select("id, clientes!inner(telefone)").eq("clientes.telefone", tel).gte("inicio", new Date().toISOString()).neq("status", "cancelado");
  if ((abertos?.length ?? 0) >= 3) redirect(`${volta}&erro=limite`);

  const { data: codigo, error } = await db.rpc("criar_agendamento", {
    p_servico: servico, p_inicio: new Date(inicio).toISOString(), p_nome: nome, p_cpf: cpf,
    p_telefone: tel, p_email: email, p_docs: docs, p_chave: process.env.CPF_CHAVE!,
  });
  if (error) redirect(`${volta}&erro=${error.message.includes("horario_ocupado") ? "horario" : "geral"}`);
  if (email) {
    const { data: nomeSv } = await db.from("servicos").select("nome").eq("id", servico).single();
    const { data: cart } = await db.from("cartorio").select("endereco,horario_texto").single();
    await enviarEmail(
      email,
      `Agendamento confirmado · ${codigo}`,
      `<p>Olá, ${esc(nome.split(" ")[0])}.</p><p>Seu atendimento de <b>${esc(nomeSv?.nome ?? "")}</b> está marcado para <b>${esc(quando(inicio))}</b>.</p>
       <p>Código: <b>${esc(String(codigo))}</b> — apresente na recepção, com os documentos originais.</p>
       <p>${esc(cart?.endereco ?? "")}</p><p>Para cancelar ou remarcar, ligue para o cartório.</p>`,
    );
  }
  redirect(`/agendar/ok?codigo=${codigo}`);
}
