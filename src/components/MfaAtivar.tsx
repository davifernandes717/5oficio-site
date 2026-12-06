"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

/** Ativa o segundo fator (aplicativo autenticador, TOTP). */
export default function MfaAtivar() {
  const db = supabaseBrowser();
  const router = useRouter();
  const [passo, setPasso] = useState<{ id: string; qr: string; segredo: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");

  async function iniciar() {
    setErro("");
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: `app-${Date.now()}` });
    if (error || !data) return setErro("Não foi possível iniciar. Tente de novo.");
    setPasso({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
  }
  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!passo) return;
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: passo.id, code: codigo.trim() });
    if (error) return setErro("Código incorreto. Confira o número no aplicativo.");
    router.refresh();
  }

  if (!passo) return <>{erro && <p className="err">{erro}</p>}<button className="btn" onClick={iniciar}>Ativar verificação em duas etapas</button></>;
  return (
    <form onSubmit={confirmar}>
      <p className="muted small">1. No celular, abra um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Authy) e leia o QR code.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={passo.qr} alt="QR code para o aplicativo autenticador" width={180} height={180} style={{ background: "#fff", padding: 8, borderRadius: 12, margin: "12px 0" }} />
      <p className="small muted">Sem câmera? Digite esta chave no aplicativo: <code>{passo.segredo}</code></p>
      <p className="muted small" style={{ margin: "12px 0 6px" }}>2. Digite o código de 6 números que o aplicativo mostrar.</p>
      {erro && <p className="err" role="alert">{erro}</p>}
      <div className="field"><input value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Código de 6 números" required /></div>
      <button className="btn" type="submit">Confirmar e ativar</button>
    </form>
  );
}
