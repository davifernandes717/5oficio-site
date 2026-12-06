import type { Metadata } from "next";
import { Bricolage_Grotesque, Public_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { supabaseServer } from "@/lib/supabase/server";
import type { Cartorio } from "@/lib/types";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", weight: ["500", "700", "800"] });
const body = Public_Sans({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: "5º Ofício de Notas · Natal/RN", template: "%s · 5º Ofício de Notas" },
  description: "Cartório de Registro Civil e Notas no Alecrim, Natal/RN. Veja valores, documentos e agende seu atendimento online.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const db = await supabaseServer();
  const { data } = await db.from("cartorio").select("*").single<Cartorio>();
  return (
    <html lang="pt-BR" className={`${display.variable} ${body.variable}`}>
      <body>
        <header className="topbar">
          <div className="wrap">
            <Link href="/" className="logo"><i aria-hidden="true">5º</i>5º Ofício de Notas</Link>
            <nav aria-label="Principal">
              <Link href="/#servicos">Serviços</Link>
              <Link href="/#como-funciona">Como funciona</Link>
              <Link href="/#duvidas">Dúvidas</Link>
              <Link href="/#quem-atende">Quem atende</Link>
              <Link href="/#contato">Contato</Link>
            </nav>
            <Link href="/agendar" className="btn">Agendar atendimento</Link>
          </div>
        </header>
        {children}
        <footer className="footer" id="contato">
          <div className="wrap">
            <p>{data?.endereco}</p>
            <p>{data?.horario_texto} · {data?.telefone} · {data?.email}</p>
            <p>© {new Date().getFullYear()} 5º Ofício de Notas · <Link href="/privacidade">Privacidade</Link> · <Link href="/admin">Área da equipe</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
