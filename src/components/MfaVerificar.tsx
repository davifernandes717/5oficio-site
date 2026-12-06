"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

/** Segunda etapa do login: pede o código do aplicativo autenticador. */
export default function MfaVerificar() {
  const db = supabaseBrowser();
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const { data: f } = await db.auth.mfa.listFactors();
    const fator = f?.totp?.[0];
    if (!fator) return setErro("Nenhum aplicativo cadastrado para esta conta.");
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo.trim() });
    if (error) return setErro("Código incorreto ou vencido. Use o número atual do aplicativo.");
    router.replace("/admin");
    router.refresh();
  }
  return (
    <form onSubmit={enviar}>
      {erro && <p className="err" role="alert">{erro}</p>}
      <div className="field"><label htmlFor="c">Código do aplicativo</label>
        <input id="c" value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus /></div>
      <button className="btn" type="submit">Verificar</button>
    </form>
  );
}
