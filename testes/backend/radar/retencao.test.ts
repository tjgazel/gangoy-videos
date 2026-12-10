// descobrir-canais · 8.1 · Retenção de 30 dias dos dados de terceiros do radar. Banco temporário com as
// migrações reais e workspace temporário; sem rede.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { pasta_radar_tema } from '../../../backend/nucleo/caminhos'
import { criar_radar, type DadosCandidato, type Radar } from '../../../backend/radar/radar'
import { agendar_retencao_radar, DIAS_RETENCAO_RADAR, limpar_radar_antigo } from '../../../backend/radar/retencao'

const DIA = 24 * 60 * 60 * 1000
const AGORA = 100 * DIA

let tmp: BancoTemporario
let workspace: string
let radar: Radar
let relogio: number

function dados(canal_yt_id: string): DadosCandidato {
  return {
    canal_yt_id, nome: `Canal ${canal_yt_id}`, url: `https://www.youtube.com/channel/${canal_yt_id}`, idioma: 'pt', pais: 'BR',
    inscritos: 1, views_total: 1, num_videos: 1, criado_no_youtube: '2026-01-01T00:00:00Z', amostra: [], nota: 50,
    componentes: { views_por_inscrito: 1 }, parcial: false,
  }
}

function thumb(tema_id: string, canal: string): string {
  const pasta = path.join(pasta_radar_tema(workspace, tema_id), 'thumbs', canal)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, '1.jpg'), 'x')
  return pasta
}

// Grava a busca e o candidato "dias" dias antes de AGORA e cria a pasta de thumbs do candidato.
function coletar(tema_id: string, canal: string, dias: number): { busca_id: string; candidato_id: string; pasta: string } {
  relogio = AGORA - dias * DIA
  const busca = radar.criar_busca(tema_id, { termos: { pt: ['a'] }, fonte: 'api', custo_estimado: null })
  const c = radar.gravar_candidato(tema_id, busca.id, dados(canal))
  return { busca_id: busca.id, candidato_id: c.id, pasta: thumb(tema_id, canal) }
}

const tema_entrada = (nome: string) => ({ nome, palavras_chave: ['a'], exclusoes: [], idiomas: ['pt' as const] })
const contar = (tabela: string): number => (tmp.banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get() as { n: number }).n

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-retencao-'))
  relogio = AGORA
  let n = 0
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => workspace, agora: () => relogio, gerar_id: () => `id-${++n}` })
})
afterEach(() => {
  tmp.fechar()
  rmSync(workspace, { recursive: true, force: true })
})

describe('retenção de 30 dias do radar', () => {
  it('a constante é 30 dias', () => {
    expect(DIAS_RETENCAO_RADAR).toBe(30)
  })

  it('apaga candidato, busca e thumbs com 31 dias e mantém os de 29 dias; o tema fica', () => {
    const tema = radar.criar_tema(tema_entrada('Tema'))
    const velho = coletar(tema.id, 'UCvelho', 31)
    const novo = coletar(tema.id, 'UCnovo', 29)
    limpar_radar_antigo(tmp.banco, () => workspace, AGORA)
    expect(radar.obter_candidato(velho.candidato_id)).toBeNull()
    expect(existsSync(velho.pasta)).toBe(false)
    expect(tmp.banco.prepare('SELECT id FROM buscas WHERE id = ?').get(velho.busca_id)).toBeUndefined()
    expect(radar.obter_candidato(novo.candidato_id)).not.toBeNull()
    expect(existsSync(novo.pasta)).toBe(true)
    expect(tmp.banco.prepare('SELECT id FROM buscas WHERE id = ?').get(novo.busca_id)).toBeTruthy()
    expect(radar.obter_tema(tema.id)).not.toBeNull()
  })

  it('candidato que virou referência é apagado e a referência continua', () => {
    const tema = radar.criar_tema(tema_entrada('Tema'))
    const c = coletar(tema.id, 'UC1', 40)
    tmp.banco.prepare("INSERT INTO referencias (id, tipo, url, nome, estado, criada_em, atualizada_em) VALUES ('r1', 'canal', 'https://www.youtube.com/@x', 'X', 'estudada', 1, 1)").run()
    tmp.banco.prepare("UPDATE candidatos SET estado = 'referencia', referencia_id = 'r1' WHERE id = ?").run(c.candidato_id)
    limpar_radar_antigo(tmp.banco, () => workspace, AGORA)
    expect(radar.obter_candidato(c.candidato_id)).toBeNull()
    expect(existsSync(c.pasta)).toBe(false)
    expect(tmp.banco.prepare("SELECT id FROM referencias WHERE id = 'r1'").get()).toBeTruthy()
  })

  it('não toca no que é recente nem em pastas de outro tema, e é idempotente', () => {
    const t1 = radar.criar_tema(tema_entrada('Um'))
    const t2 = radar.criar_tema(tema_entrada('Dois'))
    const velho = coletar(t1.id, 'UC1', 45)
    const outro = coletar(t2.id, 'UC1', 2)
    limpar_radar_antigo(tmp.banco, () => workspace, AGORA)
    limpar_radar_antigo(tmp.banco, () => workspace, AGORA)
    expect(existsSync(velho.pasta)).toBe(false)
    expect(existsSync(outro.pasta)).toBe(true)
    expect(radar.obter_candidato(outro.candidato_id)).not.toBeNull()
    expect(contar('candidatos')).toBe(1)
    expect(contar('buscas')).toBe(1)
    expect(contar('temas')).toBe(2)
  })

  it('apagar o tema apaga buscas, candidatos e thumbs na hora', () => {
    const tema = radar.criar_tema(tema_entrada('Tema'))
    const c = coletar(tema.id, 'UC1', 1)
    radar.apagar_tema(tema.id)
    expect(contar('candidatos')).toBe(0)
    expect(contar('buscas')).toBe(0)
    expect(existsSync(c.pasta)).toBe(false)
  })

  it('o agendador roda na hora e a cada 24 h, e parar() cancela', () => {
    vi.useFakeTimers()
    try {
      const tema = radar.criar_tema(tema_entrada('Tema'))
      let t = AGORA
      const a = coletar(tema.id, 'UC1', 29)
      relogio = AGORA
      const parar = agendar_retencao_radar(tmp.banco, () => workspace, () => t)
      expect(radar.obter_candidato(a.candidato_id)).not.toBeNull()
      t = AGORA + 2 * DIA
      vi.advanceTimersByTime(DIA)
      expect(radar.obter_candidato(a.candidato_id)).toBeNull()
      parar()
      const b = coletar(tema.id, 'UC2', 40)
      vi.advanceTimersByTime(3 * DIA)
      expect(radar.obter_candidato(b.candidato_id)).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
