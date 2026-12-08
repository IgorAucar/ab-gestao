// Quem pode fazer o quê. Regra central do sistema: preço final e lucro
// só aparecem para o ADMIN.
import { ErroPermissao } from "@/lib/erros";

export type Papel = "ADMIN" | "OPERACIONAL" | "ORCAMENTO" | "RH";

export const NOMES_PAPEIS: Record<Papel, string> = {
  ADMIN: "Administrador",
  OPERACIONAL: "Operacional (serviços e obra)",
  ORCAMENTO: "Orçamento",
  RH: "RH",
};

export type Ator = { id: string; papel: Papel };

const REGRAS = {
  "usuarios.gerenciar": ["ADMIN"],
  "contratos.criar": ["ADMIN"],
  "contratos.ver": ["ADMIN", "OPERACIONAL", "ORCAMENTO"],
  "servicos.ver": ["ADMIN", "OPERACIONAL", "ORCAMENTO"],
  "servicos.registrar": ["ADMIN", "OPERACIONAL"],
  "servicos.custos": ["ADMIN", "OPERACIONAL"],
  "servicos.orcamento": ["ADMIN", "ORCAMENTO"],
  "servicos.aprovar": ["ADMIN"],
  "servicos.autorizacaoFiscal": ["ADMIN", "OPERACIONAL"],
  "servicos.anexar": ["ADMIN", "OPERACIONAL", "ORCAMENTO"],
  "servicos.cancelar": ["ADMIN"],
  "financeiro.verPrecoFinal": ["ADMIN"],
  "medicoes.gerenciar": ["ADMIN"],
  // Etapa 2
  "financeiro.gerenciar": ["ADMIN"],
  "equipe.ver": ["ADMIN", "RH"],
  "equipe.gerenciar": ["ADMIN"],
} as const satisfies Record<string, readonly Papel[]>;

export type Acao = keyof typeof REGRAS;

export function pode(papel: Papel, acao: Acao): boolean {
  return (REGRAS[acao] as readonly Papel[]).includes(papel);
}

export function exigir(ator: Ator, acao: Acao): void {
  if (!pode(ator.papel, acao)) throw new ErroPermissao();
}
