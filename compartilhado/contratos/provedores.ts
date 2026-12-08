// configuracao-provedores · 1.3 · Contrato da API de provedores (design D5).
// GET /api/provedores → ProvedorListadoApi[]; PUT /api/provedores/:id (CorpoSalvarProvedor)
// → ProvedorListadoApi do provedor salvo; DELETE /api/provedores/:id/:campo → idem;
// POST /api/provedores/elevenlabs/testar → RespostaTesteConexao.
// Segredos nunca voltam inteiros: só `final` (4 últimos caracteres).
import * as z from 'zod'

export type TipoCampoApi = 'texto' | 'numero' | 'segredo'
export type SecaoProvedorApi = 'voz_ia' | 'publicacao'
export type OrigemValorApi = 'banco' | 'ambiente' | 'padrao' | 'nenhuma'

export interface CampoListadoApi {
  id: string
  rotulo: string
  tipo: TipoCampoApi
  configurado: boolean
  origem: OrigemValorApi
  // Só para segredo: os 4 caracteres finais, quando houver valor.
  final?: string
  // Só para texto e número.
  valor?: string | number | null
  erro?: string
}

export interface ProvedorListadoApi {
  id: string
  nome: string
  secao: SecaoProvedorApi
  testavel: boolean
  campos: CampoListadoApi[]
  // Só no YouTube: estado da conta (a conexão OAuth vem na `publicacao-automatica`).
  conta?: string
}

export const CONTA_NAO_CONECTADA = 'Conta não conectada'

// Corpo do PUT: campo → valor. Segredo vazio, null ou ausente mantém o atual.
export const esquema_salvar_provedor = z.record(z.string(), z.union([z.string(), z.number(), z.null()]))
export type CorpoSalvarProvedor = z.infer<typeof esquema_salvar_provedor>

export interface RespostaTesteConexao {
  ok: boolean
  mensagem: string
  vozes?: number
}

export const MENSAGENS_TESTE_CONEXAO = {
  ok: 'Conexão ok',
  sem_chave: 'Chave não configurada',
  chave_invalida: 'Chave inválida',
  sem_conexao: 'Sem conexão com o ElevenLabs',
} as const
