/** Envia e-mail pelo Resend. Sem RESEND_API_KEY, não faz nada (o site continua funcionando). */
export async function enviarEmail(para: string, assunto: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!key || !from || !para) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [para], subject: assunto, html }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const quando = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "full", timeStyle: "short" }).format(new Date(iso));
