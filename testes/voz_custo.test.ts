// voz-provedores · 1.8 · Consumo e custo da voz (spec voz-tts — 'Consumo de voz';
// design D6). Testa o ledger `consumo_voz`, o cálculo de previsto/realizado/cota,
// a rota `GET /api/projetos/:id/voz/custo` e o registro feito pelo job ao concluir.
// Sem rede, Kokoro, ElevenLabs, ffmpeg nem Ollama: banco em tmpdir e motor falso.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../backend/banco'
import { carregar_config } from '../backend/config'
import { criar_projeto, obter_projeto } from '../backend/modulos/projetos'
import { criar_personagem } from '../backend/modulos/personagens'
import { criar_manipulador_sintetizar_voz } from '../backend/modulos/job_sintetizar_voz'
import { calcular_custo_voz, registrar_consumo_voz } from '../backend/modulos/consumo_voz'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { rodar_job } from './apoio/rodar_job'
import type { PedidoSintese } from '../backend/modulos/servico_tts'

const CFG = {
  elevenlabs_cota_creditos_mensal: 2000,
  elevenlabs_preco_credito_usd: 0.1,
  elevenlabs_cambio_brl: 5,
}

const TEXTO_NARRADOR = 'Bem-vindos à história.'
const TEXTO_ANA = 'Eu vou contar o segredo.'
const TEXTO_JOB = 'Olá, mundo!'

const reais = (creditos: number, cfg = CFG) =>
  Math.round(creditos * cfg.elevenlabs_preco_credito_usd * cfg.elevenlabs_cambio_brl * 100) / 100

let dir_app: string
let workspace: string
let banco: DatabaseSync

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-custo-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-custo-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

function criar_projeto_teste(opcoes?: { modo_voz?: 'narrado' | 'personagens'; voz_narrador?: string }): string {
  return criar_projeto(banco, {
    titulo: `Projeto custo ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'projeto de teste',
    modelo: 'llama-3.2',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 1,
    modo_voz: opcoes?.modo_voz ?? 'narrado',
    voz_narrador: opcoes?.voz_narrador ?? 'pf_dora',
  }).id
}

function inserir_cena(
  alvo: DatabaseSync,
  projeto_id: string,
  ordem: number,
  descricao: string,
  texto_fala: string | null,
  falante: string | null,
): void {
  alvo
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`cena-${projeto_id}-${ordem}`, projeto_id, ordem, descricao, texto_fala, falante, 'seed-fake', Date.now())
}

function registrar(alvo: DatabaseSync, projeto_id: string, caracteres: number, criado_em: number): void {
  registrar_consumo_voz(alvo, {
    projeto_id,
    ordem: 1,
    provedor: 'eleven',
    modelo: 'eleven_multilingual_v2',
    caracteres,
    creditos: caracteres,
    criado_em,
  })
}

// ── Configuração ─────────────────────────────────────────────────────────────
describe('configuração de custo da voz', () => {
  it('lê cota, preço e câmbio do ambiente e usa os padrões quando ausentes', () => {
    const padrao = carregar_config({}, process.cwd())
    expect(padrao.elevenlabs_cota_creditos_mensal).toBe(10000)
    expect(padrao.elevenlabs_preco_credito_usd).toBe(0)
    expect(padrao.elevenlabs_cambio_brl).toBe(1)

    const proprio = carregar_config({
      ELEVENLABS_COTA_CREDITOS: '2500',
      ELEVENLABS_PRECO_CREDITO_USD: '0.12',
      ELEVENLABS_CAMBIO_BRL: '5.4',
    }, process.cwd())
    expect(proprio.elevenlabs_cota_creditos_mensal).toBe(2500)
    expect(proprio.elevenlabs_preco_credito_usd).toBe(0.12)
    expect(proprio.elevenlabs_cambio_brl).toBe(5.4)
  })
})

// ── Previsto ─────────────────────────────────────────────────────────────────
describe('calcular_custo_voz — previsto', () => {
  it('soma os caracteres por provedor e ignora cena sem fala', () => {
    const projeto_id = criar_projeto_teste({ modo_voz: 'personagens', voz_narrador: 'pf_dora' })
    criar_personagem(banco, projeto_id, { nome: 'Ana', descricao_visual: 'moça de chapéu', voz: 'eleven/abc123' })
    inserir_cena(banco, projeto_id, 1, 'Abertura', TEXTO_NARRADOR, 'narrador')
    inserir_cena(banco, projeto_id, 2, 'Fala da Ana', TEXTO_ANA, 'Ana')
    inserir_cena(banco, projeto_id, 3, '', '', 'narrador')

    const projeto = obter_projeto(banco, projeto_id)
    expect(projeto).toBeTruthy()
    const custo = calcular_custo_voz(banco, projeto!, {
      mes: '2026-05',
      config: CFG,
    })

    expect(custo.mes).toBe('2026-05')
    expect(custo.previsto.caracteres).toBe(TEXTO_NARRADOR.length + TEXTO_ANA.length)
    expect(custo.previsto.por_provedor).toEqual({
      kokoro: TEXTO_NARRADOR.length,
      eleven: TEXTO_ANA.length,
    })
    expect(custo.previsto.creditos).toBe(TEXTO_ANA.length)
    expect(custo.previsto.reais).toBe(reais(TEXTO_ANA.length))
    expect(custo.realizado).toEqual({ caracteres: 0, creditos: 0, reais: 0 })
  })
})

// ── Realizado e cota ─────────────────────────────────────────────────────────
describe('calcular_custo_voz — realizado, cota e alerta', () => {
  it('agrega o mês, ignora outro mês, desconta a cota e calcula reais', () => {
    const projeto_id = criar_projeto_teste()
    const maio = new Date(2026, 4, 10, 12).getTime()
    const maio_depois = new Date(2026, 4, 20, 12).getTime()
    const abril = new Date(2026, 3, 10, 12).getTime()
    registrar(banco, projeto_id, 1000, maio)
    registrar(banco, projeto_id, 500, maio_depois)
    registrar(banco, projeto_id, 700, abril)

    const custo = calcular_custo_voz(banco, obter_projeto(banco, projeto_id)!, { mes: '2026-05', config: CFG })

    expect(custo.previsto.caracteres).toBe(0)
    expect(custo.realizado).toEqual({ caracteres: 1500, creditos: 1500, reais: reais(1500) })
    expect(custo.cota).toEqual({ creditos: 2000, restante: 500, percentual: 75, alerta: false })
  })

  it('alerta quando o realizado chega a 80% da cota', () => {
    const projeto_id = criar_projeto_teste()
    const maio = new Date(2026, 4, 15, 12).getTime()
    registrar(banco, projeto_id, 1500, maio)

    const custo = calcular_custo_voz(banco, obter_projeto(banco, projeto_id)!, {
      mes: '2026-05',
      config: { ...CFG, elevenlabs_cota_creditos_mensal: 1875 },
    })

    expect(custo.cota).toEqual({ creditos: 1875, restante: 375, percentual: 80, alerta: true })
  })
})

// ── Rota ─────────────────────────────────────────────────────────────────────
describe('GET /api/projetos/:id/voz/custo', () => {
  let dir_http: string
  let inst: InstanciaServidor
  let base = ''

  beforeAll(async () => {
    dir_http = mkdtempSync(path.join(tmpdir(), 'gangoy-custo-http-'))
    inst = criar_servidor({
      caminho_banco: path.join(dir_http, 'teste.sqlite'),
      porta: 0,
      config: CFG,
    })
    await inst.iniciar()
    base = `http://127.0.0.1:${inst.porta}`
  })

  afterAll(async () => {
    await inst.parar()
    try { rmSync(dir_http, { recursive: true, force: true }) } catch { /* já removido */ }
  })

  async function novo_projeto(titulo: string): Promise<string> {
    const res = await fetch(`${base}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo, modelo: 'qwen3.8:27b', num_cenas: 2, duracao_cena_s: 5 }),
    })
    expect(res.status).toBe(201)
    return ((await res.json()) as { projeto: { id: string } }).projeto.id
  }

  it('devolve previsto, realizado e cota do mês em 200', async () => {
    const projeto_id = await novo_projeto('Projeto custo rota')
    criar_personagem(inst.banco, projeto_id, { nome: 'Ana', descricao_visual: 'moça de chapéu', voz: 'eleven/abc123' })
    inst.banco.prepare('UPDATE projetos SET modo_voz = ?, voz_narrador = ? WHERE id = ?').run('personagens', 'pf_dora', projeto_id)
    inserir_cena(inst.banco, projeto_id, 1, 'Abertura', TEXTO_NARRADOR, 'narrador')
    inserir_cena(inst.banco, projeto_id, 2, 'Fala da Ana', TEXTO_ANA, 'Ana')
    registrar(inst.banco, projeto_id, 1000, new Date(2026, 4, 10, 12).getTime())
    registrar(inst.banco, projeto_id, 500, new Date(2026, 4, 20, 12).getTime())

    const res = await fetch(`${base}/api/projetos/${projeto_id}/voz/custo?mes=2026-05`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      mes: '2026-05',
      previsto: {
        caracteres: TEXTO_NARRADOR.length + TEXTO_ANA.length,
        por_provedor: { kokoro: TEXTO_NARRADOR.length, eleven: TEXTO_ANA.length },
        creditos: TEXTO_ANA.length,
        reais: reais(TEXTO_ANA.length),
      },
      realizado: { caracteres: 1500, creditos: 1500, reais: reais(1500) },
      cota: { creditos: 2000, restante: 500, percentual: 75, alerta: false },
    })
  })

  it('usa o mês atual quando o parâmetro falta', async () => {
    const projeto_id = await novo_projeto('Projeto custo sem mês')
    const agora = new Date()
    const mes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`

    const res = await fetch(`${base}/api/projetos/${projeto_id}/voz/custo`)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { mes: string }).mes).toBe(mes)
  })

  it('400 em mês inválido com mensagem em pt-BR', async () => {
    const projeto_id = await novo_projeto('Projeto custo mês inválido')

    for (const mes of ['2026-13', '2026-5', 'abc']) {
      const res = await fetch(`${base}/api/projetos/${projeto_id}/voz/custo?mes=${encodeURIComponent(mes)}`)
      expect(res.status, `mês ${mes}`).toBe(400)
      const corpo = (await res.json()) as { erro: string; sugestao: string }
      expect(corpo.erro).toContain('Mês inválido')
      expect(corpo.sugestao).toContain('YYYY-MM')
    }
  })

  it('404 em projeto inexistente', async () => {
    const res = await fetch(`${base}/api/projetos/nao-existe/voz/custo?mes=2026-05`)
    expect(res.status).toBe(404)
    expect(((await res.json()) as { erro: string }).erro).toBe('Projeto não encontrado.')
  })
})

// ── Job ──────────────────────────────────────────────────────────────────────
describe('job sintetizar_voz — ledger', () => {
  let chamadas: PedidoSintese[]
  let comportamento: (pedido: PedidoSintese) => { ok: boolean; erro?: string; sugestao?: string }

  const fake = async (pedido: PedidoSintese) => {
    chamadas.push(pedido)
    return comportamento(pedido)
  }

  function executar(projeto_id: string, ordem: number, signal?: AbortSignal) {
    return rodar_job(
      banco,
      'sintetizar_voz',
      criar_manipulador_sintetizar_voz({ banco, funcao_sintetizar: fake }),
      { projeto_id, ordem, workspace },
      { projeto_id, referencia: `voz:${projeto_id}:cena_${ordem}`, signal },
    )
  }

  function linhas(projeto_id: string) {
    return banco.prepare('SELECT * FROM consumo_voz WHERE projeto_id = ? ORDER BY id').all(projeto_id) as Array<Record<string, unknown>>
  }

  beforeAll(() => {
    chamadas = []
  })

  it('registra provedor, modelo, caracteres e créditos ao concluir', async () => {
    comportamento = (pedido) => {
      writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
      return { ok: true }
    }
    const projeto_id = criar_projeto_teste({ modo_voz: 'narrado', voz_narrador: 'kokoro/pf_dora' })
    inserir_cena(banco, projeto_id, 1, 'Cena', TEXTO_JOB, 'narrador')

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status).toBe('concluido')
    const registradas = linhas(projeto_id)
    expect(registradas).toHaveLength(1)
    expect(registradas[0]).toMatchObject({
      projeto_id,
      ordem: 1,
      provedor: 'kokoro',
      modelo: 'kokoro',
      caracteres: TEXTO_JOB.length,
      creditos: 0,
    })
    expect(typeof registradas[0].criado_em).toBe('number')
  })

  it('não registra quando a síntese falha', async () => {
    comportamento = () => ({ ok: false, erro: 'Falha simulada.', sugestao: 'Tente de novo.' })
    const projeto_id = criar_projeto_teste()
    inserir_cena(banco, projeto_id, 1, 'Cena', TEXTO_JOB, 'narrador')

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status).toBe('erro')
    expect(linhas(projeto_id)).toHaveLength(0)
  })

  it('não registra cena sem fala', async () => {
    comportamento = (pedido) => {
      writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
      return { ok: true }
    }
    const projeto_id = criar_projeto_teste()
    inserir_cena(banco, projeto_id, 1, '', '', 'narrador')
    const antes = chamadas.length

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status).toBe('concluido')
    expect(chamadas.length).toBe(antes)
    expect(linhas(projeto_id)).toHaveLength(0)
  })

  it('não registra quando o job é cancelado', async () => {
    comportamento = (pedido) => {
      writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
      return { ok: true }
    }
    const projeto_id = criar_projeto_teste()
    inserir_cena(banco, projeto_id, 1, 'Cena', TEXTO_JOB, 'narrador')
    const aborto = new AbortController()
    aborto.abort()

    const resultado = await executar(projeto_id, 1, aborto.signal)

    expect(resultado.status).toBe('interrompido')
    expect(linhas(projeto_id)).toHaveLength(0)
  })
})
