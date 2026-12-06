import { createHash } from "crypto";
import { headers } from "next/headers";
import { supabaseService } from "@/lib/supabase/server";

export async function ipHash() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "desconhecido";
  return createHash("sha256").update(ip + (process.env.CPF_CHAVE ?? "")).digest("hex").slice(0, 32);
}

/** Máximo de tentativas por IP em uma janela. Registra a tentativa atual. */
export async function limiteExcedido(chave: string, max = 8, minutos = 15) {
  const db = supabaseService();
  const desde = new Date(Date.now() - minutos * 60_000).toISOString();
  const { count } = await db.from("tentativas").select("id", { count: "exact", head: true }).eq("chave", chave).gte("criado_em", desde);
  await db.from("tentativas").insert({ chave });
  return (count ?? 0) >= max;
}

/** Cloudflare Turnstile. Só exige se as duas chaves estiverem configuradas. */
export async function turnstileOk(token: string) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret || !process.env.NEXT_PUBLIC_TURNSTILE_SITEKEY) return true;
  if (!token) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
    });
    const j = (await r.json()) as { success?: boolean };
    return !!j.success;
  } catch {
    return false;
  }
}
