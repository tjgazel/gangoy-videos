// voz-provedores · 1.8 · Consumo e custo da voz (spec voz-tts — 'Consumo de voz';
// design D6). O ledger `consumo_voz` (migration 032) é a fonte do REALIZADO: uma linha
// por síntese concluída, com Kokoro entrando a 0 crédito para os caracteres aparecerem.
// O PREVISTO vem do roteiro atual (cenas com fala), agrupado pelo provedor da voz
// resolvida. Cota, preço e câmbio vêm de `Config` (ELEVENLABS_*), nunca fixos aqui.
import type { DatabaseSync } from 'node:sqlite'
import { config_padrao, type Config } from '../config'
import { texto_falado } from './assinatura_cena'
import { listar_cenas } from './enredo'
import { audio_exigido } from './montagem'
import { listar_personagens } from './personagens'
import type { Projeto } from './projetos'
import { resolver_voz, separar_provedor, type ProvedorIdVoz } from './voz'

// Modelo gravado no ledger por provedor (o ElevenLabs usa o modelo fixo do adaptador).
export const MODELO_POR_PROVEDOR: Record<ProvedorIdVoz, string> = {
  kokoro: 'kokoro',
  eleven: 'eleven_multilingual_v2',
}

export interface LinhaConsumoVoz {
  projeto_id: string
  ordem: number
  provedor: ProvedorIdVoz
  modelo: string
  caracteres: number
  creditos: number
  criado_em?: number
}

export interface CustoPrevistoVoz {
  caracteres: number
  por_provedor: { kokoro: number; eleven: number }
  creditos: number
  reais: number
}

export interface CustoRealizadoVoz {
  caracteres: number
  creditos: number
  reais: number
}

export interface CotaVoz {
  creditos: number
  restante: number
  percentual: number
  alerta: boolean
}

// Contrato consumido pelo frontend (tarefa 2.1); mantenha os nomes exatos.
export interface CustoVoz {
  mes: string
  previsto: CustoPrevistoVoz
  realizado: CustoRealizadoVoz
  cota: CotaVoz
}

export interface OpcoesCustoVoz {
  mes: string
  config?: Pick<Config, 'elevenlabs_cota_creditos_mensal' | 'elevenlabs_preco_credito_usd' | 'elevenlabs_cambio_brl'>
}

// Formato do mês usado na rota e no intervalo local abaixo.
const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/

export function mes_valido(mes: string): boolean {
  return FORMATO_MES.test(mes)
}

export function mes_atual(agora: Date = new Date()): string {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`
}

// Intervalo local [início do mês, início do mês seguinte); só chame com mês válido.
function intervalo_do_mes(mes: string): { inicio: number; fim: number } {
  const [ano, mes_numero] = mes.split('-').map(Number)
  return {
    inicio: new Date(ano, mes_numero - 1, 1).getTime(),
    fim: new Date(ano, mes_numero, 1).getTime(),
  }
}

function reais_de_creditos(creditos: number, cfg: OpcoesCustoVoz['config'] = config_padrao()): number {
  const valor = creditos * cfg.elevenlabs_preco_credito_usd * cfg.elevenlabs_cambio_brl
  // Valor monetário exibido no cartão: duas casas decimais.
  return Math.round(valor * 100) / 100
}

// Uma linha por síntese concluída; sem UNIQUE (regerar a cena cria outra linha).
export function registrar_consumo_voz(banco: DatabaseSync, linha: LinhaConsumoVoz): void {
  banco
    .prepare('INSERT INTO consumo_voz (projeto_id, ordem, provedor, modelo, caracteres, creditos, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(
      linha.projeto_id,
      linha.ordem,
      linha.provedor,
      linha.modelo,
      linha.caracteres,
      linha.creditos,
      linha.criado_em ?? Date.now(),
    )
}

// Previsto: soma de `texto_falado` das cenas com fala, pelo provedor da voz resolvida.
// Créditos = caracteres ElevenLabs × 1 + Kokoro × 0.
function calcular_previsto(banco: DatabaseSync, projeto: Projeto): CustoPrevistoVoz {
  const personagens = listar_personagens(banco, projeto.id).map((p) => ({ nome: p.nome, voz: p.voz }))
  const previsto: CustoPrevistoVoz = {
    caracteres: 0,
    por_provedor: { kokoro: 0, eleven: 0 },
    creditos: 0,
    reais: 0,
  }
  for (const cena of listar_cenas(banco, projeto.id)) {
    if (!audio_exigido(cena)) continue
    const caracteres = texto_falado(cena).length
    const voz = resolver_voz(
      { modo_voz: projeto.modo_voz, voz_narrador: projeto.voz_narrador },
      personagens,
      { falante: cena.falante },
    )
    const { provedor } = separar_provedor(voz)
    previsto.caracteres += caracteres
    previsto.por_provedor[provedor] += caracteres
    if (provedor === 'eleven') previsto.creditos += caracteres
  }
  return previsto
}

// Realizado: linhas do projeto cujo `criado_em` cai no mês (intervalo local).
function calcular_realizado(banco: DatabaseSync, projeto_id: string, mes: string): CustoRealizadoVoz {
  const { inicio, fim } = intervalo_do_mes(mes)
  const linha = banco
    .prepare(`
      SELECT COALESCE(SUM(caracteres), 0) AS caracteres, COALESCE(SUM(creditos), 0) AS creditos
      FROM consumo_voz
      WHERE projeto_id = ? AND criado_em >= ? AND criado_em < ?
    `)
    .get(projeto_id, inicio, fim) as { caracteres: number; creditos: number } | undefined
  return {
    caracteres: linha?.caracteres ?? 0,
    creditos: linha?.creditos ?? 0,
    reais: 0,
  }
}

export function calcular_custo_voz(banco: DatabaseSync, projeto: Projeto, opcoes: OpcoesCustoVoz): CustoVoz {
  const cfg = opcoes.config ?? config_padrao()
  const previsto = calcular_previsto(banco, projeto)
  const realizado = calcular_realizado(banco, projeto.id, opcoes.mes)
  previsto.reais = reais_de_creditos(previsto.creditos, cfg)
  realizado.reais = reais_de_creditos(realizado.creditos, cfg)

  const cota_creditos = cfg.elevenlabs_cota_creditos_mensal
  const percentual = cota_creditos > 0
    ? Math.min(100, Math.max(0, Math.round((realizado.creditos / cota_creditos) * 100)))
    : 0
  return {
    mes: opcoes.mes,
    previsto,
    realizado,
    cota: {
      creditos: cota_creditos,
      restante: Math.max(0, cota_creditos - realizado.creditos),
      percentual,
      alerta: cota_creditos > 0 && realizado.creditos >= cota_creditos * 0.8,
    },
  }
}
