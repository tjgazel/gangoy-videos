// modelo-padrao · D1, D5, D6 · O modelo de IA do sistema: um só, gravado na tabela `config`. Todo job de IA
// o lê na entrada (`modelo_do_sistema`); a lista de Sistema é montada por `montar_lista_modelos` (pura).
import type { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../nucleo/banco'
import { ErroOperacional } from '../nucleo/erros'
import {
  MSG_SEM_MODELO_IA,
  SUGESTAO_SEM_MODELO_IA,
  type ListaModelosIa,
} from '../../compartilhado/contratos/modelo_ia'

export const CHAVE_MODELO_OLLAMA = 'ollama_modelo'
// Folga por cima dos pesos para o contexto (KV cache); estimativa, só vira aviso (D6).
export const FOLGA_CONTEXTO_GB = 1.5
const BYTES_POR_GB = 1024 ** 3

export function ler_modelo_do_sistema(banco: DatabaseSync): string | null {
  const valor = obter_config(banco, CHAVE_MODELO_OLLAMA)
  return valor && valor.trim() !== '' ? valor : null
}

export function gravar_modelo_do_sistema(banco: DatabaseSync, nome: string): void {
  definir_config(banco, CHAVE_MODELO_OLLAMA, nome)
}

// Síncrona: sem modelo gravado, lança o erro da spec antes de qualquer pedido ao Ollama.
export function modelo_do_sistema(banco: DatabaseSync): string {
  const nome = ler_modelo_do_sistema(banco)
  if (nome === null) throw new ErroOperacional(MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA, 422)
  return nome
}

export interface ModeloInstalado {
  nome: string
  tamanho_bytes: number | null
  visao: boolean
}

// `cabe` = tamanho + folga <= VRAM total da maior placa (a total, não a livre). Sem tamanho ou sem placa: null.
export function montar_lista_modelos(
  instalados: ModeloInstalado[],
  vram_total_gb: number | null,
  escolhido: string | null,
): ListaModelosIa {
  const modelos = instalados
    .filter((m) => m.visao)
    .map((m) => ({
      nome: m.nome,
      tamanho_bytes: m.tamanho_bytes,
      cabe_na_vram:
        m.tamanho_bytes === null || vram_total_gb === null
          ? null
          : m.tamanho_bytes / BYTES_POR_GB + FOLGA_CONTEXTO_GB <= vram_total_gb,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
  const candidatos = modelos
    .filter((m) => m.cabe_na_vram !== false)
    .sort((a, b) => (a.tamanho_bytes ?? Infinity) - (b.tamanho_bytes ?? Infinity))
  return {
    modelos,
    escolhido,
    escolhido_instalado: escolhido !== null && modelos.some((m) => m.nome === escolhido),
    sugerido: candidatos[0]?.nome ?? null,
    vram_total_gb,
  }
}
