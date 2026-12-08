// voz-provedores · 1.9 · Elenco e gate de custo respeitam o provedor do projeto:
//  A1 local (padrão) + lista mista → só vozes Kokoro no cast (Lia='pf_dora', Rui='pm_alex')
//  A2 local + lista só ElevenLabs → personagens novos ficam sem voz (null)
//  A3 nuvem + lista só ElevenLabs → vozes qualificadas 'eleven/...' com rodízio
//  B1 POST /api/voz/:id em projeto nuvem c/ personagem ElevenLabs → 422 { erro, resumo } e NENHUM job
//  B2 idem com { confirmar_custo: true } → 202 com job por cena
//  B3 só Kokoro → 202 sem confirmação
//  B5 projeto 'local' com personagem ElevenLabs → 422 (o gate vale para qualquer voz paga, 2.5)
//  B4 cena avulsa POST /api/voz/:id/cena/1 → 202 sem gate, mesmo no projeto nuvem
// Padrão de teste: banco temporário + chat fake (auxiliar_enredo) para A; instância de servidor
// com deps_voz/config injetados para B (padrão rotas_voz.test.ts). Sem rede, sem Ollama real.
import { afterAll, beforeAll, afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { gerar_enredo } from '../backend/modulos/enredo'
import { criar_personagem, listar_personagens } from '../backend/modulos/personagens'
import { criar_projeto } from '../backend/modulos/projetos'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { fonte_sistema } from '../backend/modulos/perfil_recursos'
import { mes_atual, type CustoVoz } from '../backend/modulos/consumo_voz'
import { listar_jobs } from '../backend/modulos/fila_jobs'
import type { PedidoSintese } from '../backend/modulos/servico_tts'
import { banco_temporario, chat_fake, projeto_de_teste, type BancoTemporario } from './auxiliar_enredo'
import { type RespostaJobs } from './apoio/aguardar_jobs'

// ── A · gerar_enredo + cast por provedor ────────────────────────────────────────────────────────

const vozes_mistas = [
  { id: 'pf_dora', nome: 'Dora' },
  { id: 'pm_alex', nome: 'Alex' },
  { id: 'eleven/voz-onze-1', nome: 'Onze 1' },
  { id: 'eleven/voz-onze-2', nome: 'Onze 2' },
]
const vozes_so_onze = [
  { id: 'eleven/voz-onze-1', nome: 'Onze 1' },
  { id: 'eleven/voz-onze-2', nome: 'Onze 2' },
]

const elenco = [
  { nome: 'Lia', descricao_visual: 'mulher ruiva', genero: 'feminino' as const },
  { nome: 'Rui', descricao_visual: 'homem de barba', genero: 'masculino' as const },
]

describe('enredo_voz_provedor · A · o cast segue o provedor_elenco do projeto', () => {
  let tmp: BancoTemporario
  afterEach(() => tmp?.fechar())

  function voz_de(projeto_id: string, nome: string): string | null | undefined {
    return listar_personagens(tmp.banco, projeto_id).find((p) => p.nome === nome)?.voz
  }

  it('A1 · local (padrão) + lista mista: só vozes Kokoro entram no cast', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{ falante: 'Lia' }], elenco), async () => vozes_mistas)
    expect(voz_de(id, 'Lia')).toBe('pf_dora')
    expect(voz_de(id, 'Rui')).toBe('pm_alex')
  })

  it('A2 · local + lista só ElevenLabs: personagens novos ficam sem voz', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{ falante: 'Lia' }], elenco), async () => vozes_so_onze)
    expect(voz_de(id, 'Lia')).toBeNull()
    expect(voz_de(id, 'Rui')).toBeNull()
  })

  it('A3 · nuvem + lista só ElevenLabs: vozes qualificadas com rodízio', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET provedor_elenco = ? WHERE id = ?').run('nuvem', id)
    await gerar_enredo(tmp.banco, id, chat_fake([{ falante: 'Lia' }], elenco), async () => vozes_so_onze)
    expect(voz_de(id, 'Lia')).toBe('eleven/voz-onze-1')
    expect(voz_de(id, 'Rui')).toBe('eleven/voz-onze-2')
  })
})

// ── B · gate de custo em POST /api/voz/:id ──────────────────────────────────────────────────────

const FALA = 'Olá, mundo!'

describe('enredo_voz_provedor · B · gate de custo da rota de voz', () => {
  let dir = ''
  let ws = ''
  let inst: InstanciaServidor | null = null
  let base = ''

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vozprov-app-'))
    ws = mkdtempSync(path.join(tmpdir(), 'gangoy-vozprov-ws-'))
    inst = criar_servidor({
      caminho_banco: path.join(dir, 'teste.sqlite'),
      porta: 0,
      fonte_recursos: fonte_sistema,
      url_ollama: 'http://127.0.0.1:1', // nada de enredo nos testes B
      url_comfyui: 'http://127.0.0.1:1',
      ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
      deps_voz: {
        listar_vozes: async () => [],
        sintetizar: async (pedido: PedidoSintese) => {
          writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
          return { ok: true }
        },
      },
      config: {
        elevenlabs_cota_creditos_mensal: 1000,
        elevenlabs_preco_credito_usd: 0.01,
        elevenlabs_cambio_brl: 5,
      },
    })
    await inst.iniciar()
    base = `http://127.0.0.1:${inst.porta}`
    const res_ws = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: ws }),
    })
    expect(res_ws.status, 'confirmar workspace').toBe(200)
  })

  afterAll(async () => {
    await inst?.parar()
    for (const d of [dir, ws]) {
      try { rmSync(d, { recursive: true, force: true }) } catch { /* já removido */ }
    }
  })

  function projeto(provedor_elenco: 'local' | 'nuvem', modo_voz: 'narrado' | 'personagens'): string {
    return criar_projeto(inst!.banco, {
      titulo: `Projeto ${provedor_elenco} ${randomUUID().slice(0, 8)}`,
      descricao: 'projeto de teste do gate de custo',
      modelo: 'modelo-fake',
      estilo: null,
      resolucao: '720p',
      duracao_cena_s: 5,
      num_cenas: 2,
      modo_voz,
      voz_narrador: 'pf_dora',
      provedor_elenco,
    }).id
  }

  function inserir_cena(projeto_id: string, ordem: number, texto_fala: string, falante: string): void {
    inst!.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), projeto_id, ordem, 'Descrição da cena de teste.', texto_fala, falante, 's', Date.now())
  }

  function personagem_eleven_lia(projeto_id: string): void {
    criar_personagem(inst!.banco, projeto_id, {
      nome: 'Lia',
      descricao_visual: 'mulher ruiva',
      voz: 'eleven/voz-onze-1',
      genero: 'feminino',
    })
  }

  it('B1 · projeto nuvem com personagem ElevenLabs: 422 com resumo de custo e nenhum job', async () => {
    const id = projeto('nuvem', 'personagens')
    personagem_eleven_lia(id)
    inserir_cena(id, 1, FALA, 'Lia')
    const res = await fetch(`${base}/api/voz/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(res.status, 'gate de custo sem confirmação').toBe(422)
    const corpo = (await res.json()) as { erro: string; resumo: CustoVoz }
    expect(corpo.erro).toBe('Custo de síntese em lote. Confirme para continuar.')
    expect(corpo.resumo).toMatchObject({
      mes: mes_atual(),
      previsto: {
        caracteres: FALA.length,
        por_provedor: { kokoro: 0, eleven: FALA.length },
        creditos: FALA.length,
      },
      realizado: { creditos: 0 },
      cota: { creditos: 1000, restante: 1000, percentual: 0, alerta: false },
    })
    expect(listar_jobs(inst!.banco).filter((j) => j.referencia?.startsWith(`voz:${id}`))).toHaveLength(0)
  })

  it('B2 · confirmar_custo:true enfileira um job por cena (202)', async () => {
    const id = projeto('nuvem', 'personagens')
    personagem_eleven_lia(id)
    inserir_cena(id, 1, FALA, 'Lia')
    inserir_cena(id, 2, FALA, 'Lia')
    const res = await fetch(`${base}/api/voz/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmar_custo: true }),
    })
    const texto = await res.text()
    expect(res.status, `gate com confirmação deve passar (corpo: ${texto.slice(0, 160)})`).toBe(202)
    const corpo = JSON.parse(texto) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${id}:cena_1`, `voz:${id}:cena_2`])
    // Só o enfileiramento é contrato da 1.9; a conclusão do job ElevenLabs exige o backend real
    // (ELEVENLABS_API_KEY + ffmpeg), verificada no teste real da tarefa 3.1.
    expect(listar_jobs(inst!.banco).filter((j) => j.referencia?.startsWith(`voz:${id}`))).toHaveLength(2)
  })

  it('B3 · só Kokoro: 202 sem confirmação', async () => {
    const id = projeto('local', 'narrado')
    inserir_cena(id, 1, FALA, 'narrador')
    const res = await fetch(`${base}/api/voz/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    const texto = await res.text()
    expect(res.status, `só Kokoro não passa pelo gate (corpo: ${texto.slice(0, 160)})`).toBe(202)
  })

  it('B5 · projeto local com personagem ElevenLabs: 422 e nenhum job (voz-provedores 2.5)', async () => {
    const id = projeto('local', 'personagens')
    personagem_eleven_lia(id)
    inserir_cena(id, 1, FALA, 'Lia')
    const res = await fetch(`${base}/api/voz/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(res.status, 'gate de custo vale fora de nuvem').toBe(422)
    const corpo = (await res.json()) as { erro: string; resumo: CustoVoz }
    expect(corpo.resumo.previsto.por_provedor.eleven).toBe(FALA.length)
    expect(listar_jobs(inst!.banco).filter((j) => j.referencia?.startsWith(`voz:${id}`))).toHaveLength(0)
  })

  it('B4 · cena avulsa em projeto nuvem com ElevenLabs: 202 sem gate', async () => {
    const id = projeto('nuvem', 'personagens')
    personagem_eleven_lia(id)
    inserir_cena(id, 1, FALA, 'Lia')
    const res = await fetch(`${base}/api/voz/${id}/cena/1`, { method: 'POST' })
    const texto = await res.text()
    expect(res.status, `cena avulsa não passa pelo gate (corpo: ${texto.slice(0, 160)})`).toBe(202)
    const corpo = JSON.parse(texto) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${id}:cena_1`])
  })
})