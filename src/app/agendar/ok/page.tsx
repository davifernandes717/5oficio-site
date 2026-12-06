import Link from "next/link";

export const metadata = { title: "Agendamento confirmado" };

export default async function Ok({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  return (
    <main className="wrap" style={{ padding: "64px 20px", textAlign: "center", maxWidth: 560 }}>
      <h2>Agendamento confirmado</h2>
      <p className="muted" style={{ marginTop: 10 }}>Apresente este código na recepção, com os documentos originais. Se informou e-mail, enviamos a confirmação.</p>
      <p style={{ fontFamily: "var(--display)", fontSize: 40, fontWeight: 800, letterSpacing: ".04em", color: "var(--brand)", margin: "14px 0" }}>{codigo}</p>
      <Link className="btn ghost" href="/">Voltar ao início</Link>
    </main>
  );
}
