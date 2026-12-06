import MfaVerificar from "@/components/MfaVerificar";

export const metadata = { title: "Verificação em duas etapas" };

export default function Verificar() {
  return (
    <main className="wrap" style={{ padding: "64px 20px", maxWidth: 420 }}>
      <h2>Verificação em duas etapas</h2>
      <p className="muted" style={{ margin: "8px 0 20px" }}>Digite o código de 6 números do seu aplicativo autenticador.</p>
      <MfaVerificar />
    </main>
  );
}
