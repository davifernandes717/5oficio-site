export type Servico = {
  id: string;
  categoria: "Registro Civil" | "Notas" | "Firma";
  nome: string;
  descricao: string | null;
  valor_texto: string | null;
  valores: [string, string][];
  documentos: string[];
  observacoes: string | null;
  aviso: string | null;
  pendencias: string[];
  responsavel_id: string | null;
  duracao_min: number;
  ativo: boolean;
  ordem: number;
  responsavel?: { nome: string } | null;
};

export type Cartorio = {
  nome: string;
  endereco: string;
  email: string;
  telefone: string;
  telefone2: string | null;
  horario_texto: string;
};

export const STATUS_LABEL: Record<string, string> = {
  agendado: "Aguardando",
  em_atendimento: "Em atendimento",
  concluido: "Concluído",
  cancelado: "Cancelado",
  faltou: "Faltou",
};

export const cpfValido = (c: string) => {
  c = c.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
};
