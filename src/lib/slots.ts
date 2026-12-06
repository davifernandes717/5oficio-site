// Natal/RN fica em America/Fortaleza (UTC-3, sem horário de verão).
const OFFSET = "-03:00";

export type AgendaCfg = { abre: string; fecha: string; dias: number[] };
export type Ocupado = { inicio: string; fim: string };
export type Slot = { hora: string; iso: string; livre: boolean };

const toMin = (t: string) => {
  const [h, m] = t.split(":");
  return Number(h) * 60 + Number(m);
};
const pad = (n: number) => String(n).padStart(2, "0");

export function diaAberto(data: string, cfg: AgendaCfg, bloqueados: string[]) {
  const [y, m, d] = data.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return cfg.dias.includes(dow) && !bloqueados.includes(data);
}

/** Horários de um dia, de acordo com a agenda do serviço e o que já está ocupado. */
export function gerarSlots(
  data: string,
  duracaoMin: number,
  cfg: AgendaCfg,
  ocupados: Ocupado[],
  agora = new Date(),
  antecedenciaHoras = 2,
): Slot[] {
  const out: Slot[] = [];
  const limite = agora.getTime() + antecedenciaHoras * 3_600_000;
  for (let m = toMin(cfg.abre); m + duracaoMin <= toMin(cfg.fecha); m += duracaoMin) {
    const hora = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    const ini = new Date(`${data}T${hora}:00${OFFSET}`);
    const fim = new Date(ini.getTime() + duracaoMin * 60_000);
    const choca = ocupados.some((o) => ini < new Date(o.fim) && fim > new Date(o.inicio));
    out.push({ hora, iso: ini.toISOString(), livre: !choca && ini.getTime() >= limite });
  }
  return out;
}

export function proximosDias(qtd: number, agora = new Date()) {
  const base = new Date(agora.getTime() - 3 * 3_600_000); // data local de Natal
  return Array.from({ length: qtd }, (_, i) => {
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i + 1));
    return d.toISOString().slice(0, 10);
  });
}
