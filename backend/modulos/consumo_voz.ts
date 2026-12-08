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
import { resolver_voz, separar_provedor, type CenaVoz, type ProvedorIdVoz } from './voz'

// Modelo gravado no ledger por provedor (o ElevenLabs usa o modelo fixo do adaptador).
export const MODELO_POR_PROVEDOR: Record<ProvedorIdVoz, string> = {
  kokoro: 'kokoro',
  eleven: 'eleven_multilingual_v2',
  voxcpm: 'voxcpm2',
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
  por_provedor: Record<ProvedorIdVoz, number>
  creditos: number
  reais: number
}

export interface CustoRealizadoVoz {
  caracteres: number
  creditos: number
  reais: number
}

// Cota da conta ElevenLabs: `usados` soma o mês de TODOS os projetos e as prévias.
export interface CotaVoz {
  creditos: number
  usados: number
  restante: number
  percentual: number
  alerta: boolean
}

// Contrato consumido pelo frontend (tarefa 2.1); mantenha os nomes exatos.
export interface CustoVoz {
  mes: string
  previsto: CustoPrevistoVoz
  realizado: CustoRealizadoVoz
  // Prévias (teste de vozes) do mês, sem projeto; mesmo formato do realizado.
  previas: CustoRealizadoVoz
  cota: CotaVoz
}

export interface LinhaConsumoPrevia {
  provedor: ProvedorIdVoz
  modelo: string
  caracteres: number
  creditos: number
  criado_em?: number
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

// Prévia de voz concluída (migration 034); a rota só chama para o ElevenLabs.
export function registrar_consumo_previa(banco: DatabaseSync, linha: LinhaConsumoPrevia): void {
  banco
    .prepare('INSERT INTO consumo_voz_previa (provedor, modelo, caracteres, creditos, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(linha.provedor, linha.modelo, linha.caracteres, linha.creditos, linha.criado_em ?? Date.now())
}

// Previsto: soma de `texto_falado` das cenas com fala, pelo provedor da voz resolvida.
// Créditos = caracteres ElevenLabs × 1 + Kokoro e VoxCPM2 (locais) × 0.
function calcular_previsto(banco: DatabaseSync, projeto: Projeto): CustoPrevistoVoz {
  const personagens = listar_personagens(banco, projeto.id).map((p) => ({ nome: p.nome, voz: p.voz }))
  const previsto: CustoPrevistoVoz = {
    caracteres: 0,
    por_provedor: { kokoro: 0, eleven: 0, voxcpm: 0 },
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

// Soma de caracteres e créditos do mês numa tabela de consumo, com filtro opcional de projeto.
function somar_mes(banco: DatabaseSync, tabela: 'consumo_voz' | 'consumo_voz_previa', mes: string): CustoRealizadoVoz {
  const { inicio, fim } = intervalo_do_mes(mes)
  const linha = banco
    .prepare(`
      SELECT COALESCE(SUM(caracteres), 0) AS caracteres, COALESCE(SUM(creditos), 0) AS creditos
      FROM ${tabela}
      WHERE criado_em >= ? AND criado_em < ?
    `)
    .get(inicio, fim) as { caracteres: number; creditos: number } | undefined
  return { caracteres: linha?.caracteres ?? 0, creditos: linha?.creditos ?? 0, reais: 0 }
}

export function calcular_custo_voz(banco: DatabaseSync, projeto: Projeto, opcoes: OpcoesCustoVoz): CustoVoz {
  const cfg = opcoes.config ?? config_padrao()
  const previsto = calcular_previsto(banco, projeto)
  const realizado = calcular_realizado(banco, projeto.id, opcoes.mes)
  previsto.reais = reais_de_creditos(previsto.creditos, cfg)
  realizado.reais = reais_de_creditos(realizado.creditos, cfg)
  const previas = somar_mes(banco, 'consumo_voz_previa', opcoes.mes)
  previas.reais = reais_de_creditos(previas.creditos, cfg)

  // A cota do ElevenLabs é da conta: todos os projetos do mês + as prévias.
  const usados = somar_mes(banco, 'consumo_voz', opcoes.mes).creditos + previas.creditos
  const cota_creditos = cfg.elevenlabs_cota_creditos_mensal
  const percentual = cota_creditos > 0
    ? Math.min(100, Math.max(0, Math.round((usados / cota_creditos) * 100)))
    : 0
  return {
    mes: opcoes.mes,
    previsto,
    realizado,
    previas,
    cota: {
      creditos: cota_creditos,
      usados,
      restante: Math.max(0, cota_creditos - usados),
      percentual,
      alerta: cota_creditos > 0 && usados >= cota_creditos * 0.8,
    },
  }
}

// voz-provedores · 2.5 · Trava de custo dos lotes (spec voz-tts — 'Consumo de voz'; design D6),
// comum a `POST /api/voz/:id` e ao lote do episódio. Vale para qualquer provedor_elenco: basta uma
// cena a sintetizar cuja voz resolvida seja ElevenLabs. Devolve o corpo do 422 (erro + resumo de
// custo) quando falta `confirmar_custo: true`; `null` libera o lote. Cena avulsa não passa aqui.
export interface TravaCustoVoz {
  erro: string
  resumo: CustoVoz
}

export function trava_custo_voz(
  banco: DatabaseSync,
  projeto: Projeto,
  cenas_a_sintetizar: CenaVoz[],
  confirmar_custo: boolean | undefined,
  config?: OpcoesCustoVoz['config'],
): TravaCustoVoz | null {
  if (confirmar_custo === true || cenas_a_sintetizar.length === 0) return null
  const personagens = listar_personagens(banco, projeto.id)
  const paga = cenas_a_sintetizar.some(
    (c) => separar_provedor(resolver_voz(projeto, personagens, c)).provedor === 'eleven',
  )
  if (!paga) return null
  return {
    erro: 'Custo de síntese em lote. Confirme para continuar.',
    resumo: calcular_custo_voz(banco, projeto, { mes: mes_atual(), config }),
  }
}
