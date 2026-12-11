// vozes-gratis · 2.5 · Rotas de vozes próprias (spec voz-local-voxcpm: "Vozes próprias" e
// "Autorização e exclusão", pela API). Motor, ffmpeg e ffprobe falsos: sem Python e sem rede.
//  - GET /api/vozes-locais → { vozes }
//  - POST /api/vozes-locais/desenhada → 201 { voz } | 400 pt-BR
//  - POST /api/vozes-locais/clonada (corpo cru = áudio; campos na query) → 201 | 400 pt-BR;
//    o upload temporário some no sucesso e no erro
//  - POST /api/vozes-locais/previa → 200 { semente, wav_base64 } | 503 sem o motor pronto
//  - DELETE /api/vozes-locais/:id → 204 | 404 | 409 { usos }
// A prévia (e a de /api/vozes/previa para `voxcpm/`) roda na GPU de `escolher_gpu`, não na '0' fixa.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import type { PedidoMotor } from '../../../backend/voz/motor_voxcpm'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type {
  RespostaListaVozesLocais,
  RespostaPreviaVozLocal,
  RespostaVozLocal,
} from '../../../compartilhado/contratos/vozes_locais'
import type { ChecagemVoz } from '../../../compartilhado/contratos'
import { canal_padrao } from '../../apoio/canal_padrao'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'

const WAV_FALSO = Buffer.from('RIFF-wav-falso-do-motor')

// Duas GPUs: a "0" (ComfyUI) com mais VRAM livre; a voz deve ir para a "1" mesmo assim.
const fonte_duas_gpus: FonteRecursos = {
  listar_gpus: () => [
    { nome: 'GPU 0', vram_total_gb: 24, vram_livre_gb: 20 },
    { nome: 'GPU 1', vram_total_gb: 16, vram_livre_gb: 10 },
  ],
  informar_cpu: () => ({ nome: 'CPU falsa', nucleos: 8 }) as never,
  informar_ram: () => ({ total_gb: 32, livre_gb: 16 }) as never,
  informar_driver: () => null,
}

const chamadas_motor: { pedido: PedidoMotor; gpu: string }[] = []
// vozes-padrao · 4.10 · Chat falso do Ollama: traduz a descrição (ou falha, com `chat_falha`).
const pedidos_chat: PedidoChatOllama[] = []
let chat_falha = false
const TRADUCAO = 'young cheerful female voice'
const chat_falso: FuncaoChatOllama = async (pedido) => {
  pedidos_chat.push(pedido)
  if (chat_falha) return { message: { content: '{"ok": false}' } }
  return { message: { content: JSON.stringify({ ok: true, texto: TRADUCAO }) } }
}
let duracao_fake: number | null = 10
let encerrou_motor = 0

const motor_falso = {
  async sintetizar(pedido: PedidoMotor, gpu: string) {
    chamadas_motor.push({ pedido, gpu })
    writeFileSync(pedido.saida, WAV_FALSO)
    return { saida: pedido.saida, duracao_s: 1 }
  },
  encerrar() { encerrou_motor++ },
}
// ffmpeg falso: copia a entrada (`-i <x>`) para a saída (último argumento).
const chamadas_ffmpeg: string[][] = []
const ffmpeg_falso = async (args: string[]): Promise<void> => {
  chamadas_ffmpeg.push(args)
  copyFileSync(args[args.indexOf('-i') + 1], args[args.length - 1])
}

// vozes-automaticas · 4.2 · Transcritor e medidor falsos da checagem (sem Python).
const wavs_checados: { caminho: string; existia: boolean }[] = []
let f0_falso: number | null = 140
const medidor_falso = {
  async medir(wav: string) {
    wavs_checados.push({ caminho: wav, existia: existsSync(wav) })
    return { estado: 'ok' as const, medidas: { f0_mediana_hz: f0_falso, mfcc: Array.from({ length: 38 }, () => 0), duracao_s: 1 } }
  },
}
const transcritor_falso = {
  async transcrever_segmentos(_arquivo: string, _duracao: number) {
    return { estado: 'ok' as const, texto: FRASE_CHECADA, idioma: 'pt', segmentos: [] }
  },
}
const FRASE_CHECADA = 'Hoje o dia amanheceu claro e eu fui andando'
// WAV mínimo válido (cabeçalho de 44 bytes + silêncio) com `extra` bytes de dados.
function wav_valido(extra = 100): Buffer {
  const dados = Buffer.alloc(extra)
  const c = Buffer.alloc(44)
  c.write('RIFF', 0); c.writeUInt32LE(36 + extra, 4); c.write('WAVE', 8); c.write('fmt ', 12)
  c.writeUInt32LE(16, 16); c.writeUInt16LE(1, 20); c.writeUInt16LE(1, 22); c.writeUInt32LE(24000, 24)
  c.writeUInt32LE(48000, 28); c.writeUInt16LE(2, 32); c.writeUInt16LE(16, 34); c.write('data', 36); c.writeUInt32LE(extra, 40)
  return Buffer.concat([c, dados])
}

let dirA: string
let wsA: string
let dirB: string
let wsB: string
let instA: InstanciaServidor | null = null
let instB: InstanciaServidor | null = null
let baseA = ''
let baseB = ''

beforeAll(async () => {
  dirA = mkdtempSync(path.join(tmpdir(), 'gangoy-vl-rotasA-app-'))
  wsA = mkdtempSync(path.join(tmpdir(), 'gangoy-vl-rotasA-ws-'))
  instA = criar_servidor({
    caminho_banco: path.join(dirA, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_duas_gpus,
    deps_voz_local: {
      motor: motor_falso, pronto: () => true, ffprobe: async () => duracao_fake, ffmpeg: ffmpeg_falso, chat: chat_falso,
      checagem: {
        transcritor: transcritor_falso,
        medidor: medidor_falso,
        referencias: async () => ({ vozes: [], estatistica: { media: [], desvio: [] } }),
      },
    },
  })
  definir_modelo_de_teste(instA.banco)
  await instA.iniciar()
  baseA = `http://127.0.0.1:${instA.porta}`

  dirB = mkdtempSync(path.join(tmpdir(), 'gangoy-vl-rotasB-app-'))
  wsB = mkdtempSync(path.join(tmpdir(), 'gangoy-vl-rotasB-ws-'))
  instB = criar_servidor({
    caminho_banco: path.join(dirB, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_duas_gpus,
    deps_voz_local: { motor: motor_falso, pronto: () => false, ffprobe: async () => duracao_fake, ffmpeg: ffmpeg_falso },
  })
  await instB.iniciar()
  baseB = `http://127.0.0.1:${instB.porta}`

  for (const [base, ws] of [[baseA, wsA], [baseB, wsB]] as const) {
    const r = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: ws }),
    })
    expect(r.status, 'confirmar workspace').toBe(200)
  }
})

afterAll(async () => {
  await instA?.parar()
  await instB?.parar()
  for (const d of [dirA, wsA, dirB, wsB]) if (d) rmSync(d, { recursive: true, force: true })
})

const json = (corpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
})

function clonar(base: string, query: Record<string, string>, audio = Buffer.from('audio-enviado')) {
  return fetch(`${base}/api/vozes-locais/clonada?${new URLSearchParams(query)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: audio,
  })
}

const uploads_restantes = (ws: string): string[] => {
  const pasta = path.join(ws, '.tmp', 'vozes')
  return existsSync(pasta) ? readdirSync(pasta) : []
}

describe('rotas de vozes próprias', () => {
  it('POST desenhada: 201 e aparece no GET e no catálogo como voxcpm/<id>', async () => {
    const r = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({
      nome: 'Narradora grave', descricao: 'voz feminina grave e calma', semente: 42, genero: 'feminino', faixa_etaria: 'adulto',
    }))
    expect(r.status).toBe(201)
    const { voz } = (await r.json()) as RespostaVozLocal
    expect(voz.voz_id).toBe(`voxcpm/${voz.id}`)
    expect(voz.tipo).toBe('desenhada')
    expect(voz.semente).toBe(42)
    // vozes-ampliadas · 2.3 · voz do usuário: sem idioma e sem origem
    expect(voz).toMatchObject({ idioma: null, fonte: null, licenca: null, link_fonte: null })

    const lista = (await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais
    expect(lista.vozes.map((v) => v.id)).toContain(voz.id)

    const cat = (await (await fetch(`${baseA}/api/vozes`)).json()) as { vozes: { id: string; origem?: string }[] }
    expect(cat.vozes.find((v) => v.id === `voxcpm/${voz.id}`)?.origem).toBe('design')
  })

  it('POST desenhada sem descrição: 400 em pt-BR', async () => {
    const r = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome: 'Sem descrição', semente: 1 }))
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toBe('Descreva a voz desenhada.')
  })

  it('POST clonada sem autorização: 400 pt-BR, nada salvo e o upload apagado', async () => {
    const antes = ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes.length
    const r = await clonar(baseA, { nome: 'Clone sem ok' })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toContain('Tenho autorização para usar esta voz')
    const depois = ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes.length
    expect(depois).toBe(antes)
    expect(uploads_restantes(wsA)).toEqual([])
  })

  it.each([2, 45])('POST clonada com %i s: 400 dizendo o limite de 5 a 30 segundos', async (s) => {
    duracao_fake = s
    const r = await clonar(baseA, { nome: 'Clone curto', autorizacao: 'true' })
    duracao_fake = 10
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toContain('de 5 a 30 segundos')
    expect(uploads_restantes(wsA)).toEqual([])
  })

  it('POST clonada com autorização: 201, referência no workspace e upload apagado', async () => {
    const r = await clonar(baseA, {
      nome: 'Minha voz', autorizacao: 'true', transcricao: 'Olá, esta é a minha voz.', genero: 'masculino', faixa_etaria: 'adulto', extensao: 'mp3',
    })
    expect(r.status).toBe(201)
    const { voz } = (await r.json()) as RespostaVozLocal
    expect(voz.tipo).toBe('clonada')
    expect(voz.transcricao_referencia).toBe('Olá, esta é a minha voz.')
    expect(existsSync(path.join(wsA, 'vozes', `${voz.id}.wav`))).toBe(true)
    expect(uploads_restantes(wsA)).toEqual([])
  })

  it('POST clonada sem áudio: 400 em pt-BR', async () => {
    const r = await clonar(baseA, { nome: 'Vazia', autorizacao: 'true' }, Buffer.alloc(0))
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/áudio/)
  })

  it('POST prévia: devolve o WAV e a semente, na GPU escolhida (não a "0")', async () => {
    chamadas_motor.length = 0
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'young cheerful voice', semente: 7 }))
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPreviaVozLocal
    expect(corpo.semente).toBe(7)
    expect(Buffer.from(corpo.wav_base64, 'base64').equals(WAV_FALSO)).toBe(true)
    expect(chamadas_motor).toHaveLength(1)
    expect(chamadas_motor[0].gpu).toBe('1')
    expect(chamadas_motor[0].pedido.descricao).toBe('young cheerful voice')
    expect(chamadas_motor[0].pedido.semente).toBe(7)
    expect(uploads_restantes(wsA)).toEqual([])
  })

  // vozes-padrao · 4.9 · A prévia passa pelo mesmo ffmpeg das cenas (loudnorm + WAV mono 24 kHz).
  it('POST prévia: normaliza o WAV bruto com o ffmpeg (loudnorm) e apaga os temporários', async () => {
    chamadas_motor.length = 0
    chamadas_ffmpeg.length = 0
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'calm voice', semente: 9 }))
    expect(r.status).toBe(200)
    expect(chamadas_ffmpeg).toHaveLength(1)
    const args = chamadas_ffmpeg[0]
    expect(args[args.indexOf('-af') + 1]).toBe('loudnorm=I=-16:TP=-1.5:LRA=11')
    expect(args).toEqual(expect.arrayContaining(['-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le']))
    expect(args[args.indexOf('-i') + 1]).toBe(chamadas_motor[0].pedido.saida)
    expect(args[args.length - 1]).not.toBe(chamadas_motor[0].pedido.saida)
    const pasta = path.join(wsA, '.tmp', 'previas')
    expect(existsSync(pasta) ? readdirSync(pasta) : []).toEqual([])
  })

  it('POST prévia sem semente: sorteia um inteiro e o devolve', async () => {
    chamadas_motor.length = 0
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'old voice', texto: 'Era uma vez.' }))
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPreviaVozLocal
    expect(Number.isSafeInteger(corpo.semente)).toBe(true)
    expect(corpo.semente).toBeGreaterThanOrEqual(0)
    expect(chamadas_motor[0].pedido.semente).toBe(corpo.semente)
    expect(chamadas_motor[0].pedido.texto).toBe('Era uma vez.')
  })

  // vozes-padrao · 4.10 · O VoxCPM2 só acerta idade e gênero com a descrição em inglês.
  it('POST prévia com descrição em português: traduz pelo Ollama e sintetiza em inglês', async () => {
    chamadas_motor.length = 0
    pedidos_chat.length = 0
    const descricao = 'voz feminina jovem e animada, com sotaque do sul'
    definir_config(instA!.banco, 'ollama_modelo', 'qwen-teste')
    // modelo-padrao · D11 · O `modelo` do corpo é ignorado: vale o modelo do sistema.
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao, semente: 5, modelo: 'outro-modelo' }))
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPreviaVozLocal
    expect(corpo.descricao_modelo).toBe(TRADUCAO)
    expect(pedidos_chat).toHaveLength(1)
    expect(pedidos_chat[0].model).toBe('qwen-teste')
    expect(JSON.stringify(pedidos_chat[0])).toContain(descricao)
    expect(chamadas_motor[0].pedido.descricao).toBe(TRADUCAO)
  })

  it('POST prévia com descrição em inglês: não chama o Ollama e devolve a mesma descrição', async () => {
    chamadas_motor.length = 0
    pedidos_chat.length = 0
    definir_config(instA!.banco, 'ollama_modelo', '')
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'old man, deep raspy voice', semente: 6 }))
    expect(r.status).toBe(200)
    expect(((await r.json()) as RespostaPreviaVozLocal).descricao_modelo).toBe('old man, deep raspy voice')
    expect(pedidos_chat).toHaveLength(0)
    expect(chamadas_motor[0].pedido.descricao).toBe('old man, deep raspy voice')
  })

  it('POST prévia em português sem modelo do sistema: 422 com a mensagem e a sugestão de D8', async () => {
    chamadas_motor.length = 0
    pedidos_chat.length = 0
    definir_config(instA!.banco, 'ollama_modelo', '')
    // Mesmo com `modelo` no corpo: ele é ignorado.
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'voz grave de um senhor idoso', semente: 4, modelo: 'qwen-teste' }))
    expect(r.status).toBe(422)
    const corpo = (await r.json()) as { erro: string; sugestao: string }
    expect(corpo).toMatchObject({ erro: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(pedidos_chat).toHaveLength(0)
    expect(chamadas_motor).toHaveLength(0)
  })

  it('POST prévia com falha na tradução: erro em pt-BR e o motor não roda', async () => {
    chamadas_motor.length = 0
    chat_falha = true
    definir_config(instA!.banco, 'ollama_modelo', 'qwen-teste')
    try {
      const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'voz de uma criança alegre', semente: 4 }))
      expect(r.status).toBeGreaterThanOrEqual(400)
      const corpo = (await r.json()) as { erro: string; sugestao: string }
      expect(corpo.erro).toMatch(/traduzir/)
      expect(corpo.sugestao).toMatch(/inglês/)
      expect(chamadas_motor).toHaveLength(0)
    } finally {
      chat_falha = false
    }
  })

  it('POST prévia sem descrição: 400 em pt-BR', async () => {
    const r = await fetch(`${baseA}/api/vozes-locais/previa`, json({ semente: 3 }))
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/Descreva a voz/)
  })

  it('POST prévia com o motor não pronto: 503 em pt-BR', async () => {
    const r = await fetch(`${baseB}/api/vozes-locais/previa`, json({ descricao: 'any voice' }))
    expect(r.status).toBe(503)
    expect(((await r.json()) as { erro: string }).erro).toContain('VoxCPM2 não está instalado')
  })

  it('/api/vozes/previa com voz voxcpm/ usa a GPU escolhida (não a "0")', async () => {
    const criada = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome: 'Para prévia', descricao: 'voz suave', semente: 5 }))
    const { voz } = (await criada.json()) as RespostaVozLocal
    chamadas_motor.length = 0
    const r = await fetch(`${baseA}/api/vozes/previa`, json({ voz: voz.voz_id }))
    expect(r.status).toBe(200)
    expect(chamadas_motor).toHaveLength(1)
    expect(chamadas_motor[0].gpu).toBe('1')
  })

  // vozes-gratis · 4.4 · Com a GPU da voz em "0", as duas prévias rodam na GPU 0.
  it('GPU da voz "0": a prévia de desenho e a /api/vozes/previa voxcpm/ rodam na GPU 0', async () => {
    const definir = (gpu: string) => fetch(`${baseA}/api/recursos/gpu-voz`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gpu }),
    })
    expect((await definir('0')).status).toBe(200)
    try {
      const criada = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome: 'GPU zero', descricao: 'deep voice', semente: 11 }))
      const { voz } = (await criada.json()) as RespostaVozLocal
      chamadas_motor.length = 0
      expect((await fetch(`${baseA}/api/vozes-locais/previa`, json({ descricao: 'deep voice', semente: 11 }))).status).toBe(200)
      expect((await fetch(`${baseA}/api/vozes/previa`, json({ voz: voz.voz_id }))).status).toBe(200)
      expect(chamadas_motor.map((c) => c.gpu)).toEqual(['0', '0'])
    } finally {
      expect((await definir('auto')).status).toBe(200)
    }
  })

  it('DELETE: 204 na voz livre e 404 na inexistente', async () => {
    const criada = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome: 'Descartável', descricao: 'voz qualquer', semente: 9 }))
    const { voz } = (await criada.json()) as RespostaVozLocal
    const r = await fetch(`${baseA}/api/vozes-locais/${voz.id}`, { method: 'DELETE' })
    expect(r.status).toBe(204)
    const r2 = await fetch(`${baseA}/api/vozes-locais/${voz.id}`, { method: 'DELETE' })
    expect(r2.status).toBe(404)
    expect(((await r2.json()) as { erro: string }).erro).toBe('Voz não encontrada.')
  })

  it('DELETE de voz em uso: 409 em pt-BR citando canal e série, com os usos {canal, serie, onde}', async () => {
    const criada = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome: 'Em uso', descricao: 'voz do narrador', semente: 11 }))
    const { voz } = (await criada.json()) as RespostaVozLocal
    const p = await fetch(`${baseA}/api/projetos`, json({ titulo: 'Projeto Narrado', num_cenas: 1, duracao_cena_s: 5, canal_id: await canal_padrao(baseA), formato_id: 'pronto:ficcao' }))
    expect(p.status).toBe(201)
    const { projeto } = (await p.json()) as { projeto: { id: string } }
    instA!.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run(voz.voz_id, projeto.id)
    const r = await fetch(`${baseA}/api/vozes-locais/${voz.id}`, { method: 'DELETE' })
    expect(r.status).toBe(409)
    const corpo = (await r.json()) as { erro: string; sugestao: string; usos: { canal: string | null; serie: string; onde: string }[] }
    const canal = (instA!.banco.prepare('SELECT c.nome AS n FROM canais c JOIN projetos p ON p.canal_id = c.id WHERE p.id = ?').get(projeto.id) as { n: string }).n
    expect(corpo.erro).toContain('está em uso')
    expect(corpo.erro).toContain(`${canal} › Projeto Narrado`)
    expect(corpo.sugestao).toContain('Troque a voz')
    expect(corpo.usos).toEqual([{ canal, serie: 'Projeto Narrado', onde: 'narrador' }])
    // a lista traz os usos de cada voz; voz sem uso traz lista vazia
    const lista = ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes
    expect(lista.find((v) => v.id === voz.id)!.usos).toEqual(corpo.usos)
    expect(lista.filter((v) => v.id !== voz.id).every((v) => (v.usos ?? []).length === 0)).toBe(true)
    // trocada a voz no narrador, a exclusão passa (204)
    instA!.banco.prepare('UPDATE projetos SET voz_narrador = NULL WHERE id = ?').run(projeto.id)
    expect((await fetch(`${baseA}/api/vozes-locais/${voz.id}`, { method: 'DELETE' })).status).toBe(204)
  })

  // renomear-voz · 1.2 · PATCH /api/vozes-locais/:id: só o nome muda.
  describe('PATCH renomear', () => {
    const patch = (id: string, corpo: unknown) =>
      fetch(`${baseA}/api/vozes-locais/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    const listar = async () => ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes
    const criar = async (nome: string, semente = 5) => {
      const r = await fetch(`${baseA}/api/vozes-locais/desenhada`, json({ nome, descricao: `voz de ${nome}`, semente }))
      expect(r.status).toBe(201)
      return ((await r.json()) as RespostaVozLocal).voz
    }

    beforeAll(async () => {
      // As vozes padrão (inclusive "Narradora") passam a existir no workspace A.
      expect((await fetch(`${baseA}/api/vozes-locais/padrao/restaurar`, { method: 'POST' })).status).toBe(200)
    })

    it('renomeia voz desenhada usada por personagem: 200, só o nome muda e o personagem segue com voxcpm/<id>', async () => {
      const voz = await criar('Feiticeira', 77)
      const p = await fetch(`${baseA}/api/projetos`, json({ titulo: 'Projeto Bruxa', num_cenas: 1, duracao_cena_s: 5, canal_id: await canal_padrao(baseA), formato_id: 'pronto:ficcao' }))
      const { projeto } = (await p.json()) as { projeto: { id: string } }
      instA!.banco
        .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em, voz) VALUES ('pers-bruxa', ?, 'Bruxa', 'd', 's', 1, ?)")
        .run(projeto.id, voz.voz_id)
      const r = await patch(voz.id, { nome: '  Bruxa da floresta  ', descricao: 'ignorada', semente: 1 })
      expect(r.status).toBe(200)
      const { voz: nova } = (await r.json()) as RespostaVozLocal
      expect(nova).toEqual({ ...voz, nome: 'Bruxa da floresta' })
      const pers = instA!.banco.prepare("SELECT voz FROM personagens WHERE id = 'pers-bruxa'").get() as { voz: string }
      expect(pers.voz).toBe(`voxcpm/${voz.id}`)
    })

    it('nome em branco: 400 em pt-BR e o nome antigo fica', async () => {
      const voz = await criar('Nome firme')
      const r = await patch(voz.id, { nome: '   ' })
      expect(r.status).toBe(400)
      expect(((await r.json()) as { erro: string }).erro).toBe('Informe o nome da voz.')
      expect((await listar()).find((v) => v.id === voz.id)?.nome).toBe('Nome firme')
    })

    it('id inexistente: 404', async () => {
      const r = await patch('nao-existe', { nome: 'Qualquer' })
      expect(r.status).toBe(404)
      expect(((await r.json()) as { erro: string }).erro).toBe('Voz não encontrada.')
    })

    it('voz padrão renomeada continua com o nome após semear e restaurar, sem duplicar', async () => {
      const r = await patch('padrao-adulto_m1', { nome: 'Pastor' })
      expect(r.status).toBe(200)
      const antes = (await listar()).length
      const vozes = criar_vozes_locais({ banco: instA!.banco, workspace: wsA, ffprobe: async () => 10, ffmpeg: ffmpeg_falso })
      vozes.semear_padrao()
      expect((await fetch(`${baseA}/api/vozes-locais/padrao/restaurar`, { method: 'POST' })).status).toBe(200)
      const depois = await listar()
      expect(depois.length).toBe(antes)
      expect(depois.filter((v) => v.id === 'padrao-adulto_m1').map((v) => v.nome)).toEqual(['Pastor'])
      expect(depois.filter((v) => v.nome === 'Homem confiante' || v.nome.startsWith('Homem confiante ('))).toEqual([])
    })

    it('nome de outra voz: 409 e o nome antigo fica; só mudar maiúsculas da própria voz: 200', async () => {
      const lara = await criar('Lara')
      expect((await listar()).some((v) => v.nome === 'Narradora')).toBe(true)
      const r = await patch(lara.id, { nome: 'Narradora' })
      expect(r.status).toBe(409)
      expect(((await r.json()) as { erro: string }).erro).toBe('Já existe uma voz chamada Narradora.')
      expect((await listar()).find((v) => v.id === lara.id)?.nome).toBe('Lara')
      const r2 = await patch(lara.id, { nome: 'LARA' })
      expect(r2.status).toBe(200)
      expect(((await r2.json()) as RespostaVozLocal).voz.nome).toBe('LARA')
    })
  })

  describe('POST /api/vozes-locais/checagem', () => {
    const corpo_checagem = (wav: Buffer, extra: Record<string, unknown> = {}) => json({
      wav_base64: wav.toString('base64'), texto: FRASE_CHECADA, genero: 'masculino', faixa_etaria: 'crianca', projeto_id: 'serie-1', ...extra,
    })
    const pasta_previas = (ws: string): string[] => {
      const pasta = path.join(ws, '.tmp', 'previas')
      return existsSync(pasta) ? readdirSync(pasta) : []
    }

    it('cenário "Checagem da prévia pela API": quatro itens, altura em alerta (140 Hz) e nenhuma voz salva', async () => {
      f0_falso = 140
      const antes = ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes.length
      const r = await fetch(`${baseA}/api/vozes-locais/checagem`, corpo_checagem(wav_valido()))
      expect(r.status).toBe(200)
      const c = (await r.json()) as ChecagemVoz
      expect(Object.keys(c.itens).sort()).toEqual(['altura', 'clareza', 'idioma', 'semelhanca'])
      expect(c.itens.altura.estado).toBe('alerta')
      expect(c.itens.altura.valor).toBe(140)
      expect(c.itens.clareza.estado).toBe('ok')
      expect(c.estado).toBe('alerta')
      const depois = ((await (await fetch(`${baseA}/api/vozes-locais`)).json()) as RespostaListaVozesLocais).vozes.length
      expect(depois).toBe(antes)
    })

    it('mede um arquivo real e apaga o temporário depois', async () => {
      wavs_checados.length = 0
      const r = await fetch(`${baseA}/api/vozes-locais/checagem`, corpo_checagem(wav_valido()))
      expect(r.status).toBe(200)
      expect(wavs_checados).toHaveLength(1)
      expect(wavs_checados[0].existia).toBe(true)
      expect(existsSync(wavs_checados[0].caminho)).toBe(false)
      expect(pasta_previas(wsA).filter((n) => n.startsWith('checagem_'))).toEqual([])
    })

    it('corpo de cerca de 1 MB é aceito (passa do limite padrão de 100 kb)', async () => {
      const r = await fetch(`${baseA}/api/vozes-locais/checagem`, corpo_checagem(wav_valido(750_000)))
      expect(r.status).toBe(200)
    })

    it('WAV inválido: 400 em pt-BR e o medidor não roda', async () => {
      wavs_checados.length = 0
      const r = await fetch(`${baseA}/api/vozes-locais/checagem`, corpo_checagem(Buffer.from('isto não é um wav')))
      expect(r.status).toBe(400)
      const corpo = (await r.json()) as { erro: string; sugestao: string }
      expect(corpo.erro).toBe('O áudio enviado não é um WAV válido.')
      expect(corpo.sugestao).toBeTruthy()
      expect(wavs_checados).toHaveLength(0)
    })

    it('sem áudio, sem texto ou gênero inválido: 400 em pt-BR', async () => {
      const wav = wav_valido()
      for (const corpo of [
        { texto: FRASE_CHECADA },
        { wav_base64: wav.toString('base64') },
        { wav_base64: wav.toString('base64'), texto: FRASE_CHECADA, genero: 'outro' },
        { wav_base64: wav.toString('base64'), texto: FRASE_CHECADA, faixa_etaria: 'bebe' },
      ]) {
        const r = await fetch(`${baseA}/api/vozes-locais/checagem`, json(corpo))
        expect(r.status).toBe(400)
        expect(((await r.json()) as { erro: string }).erro).toMatch(/[áâãéíóúç]|deve|Envie/)
      }
    })

    it('sem medidor instalado: 200 com altura não verificada (a checagem nunca derruba a prévia)', async () => {
      f0_falso = null
      const r = await fetch(`${baseA}/api/vozes-locais/checagem`, corpo_checagem(wav_valido()))
      expect(r.status).toBe(200)
      expect(((await r.json()) as ChecagemVoz).itens.altura.estado).toBe('nao_verificada')
      f0_falso = 140
    })
  })

  it('parar() encerra o motor', async () => {
    const antes = encerrou_motor
    const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vl-rotasC-app-'))
    const inst = criar_servidor({
      caminho_banco: path.join(dir, 'teste.sqlite'),
      porta: 0,
      fonte_recursos: fonte_duas_gpus,
      deps_voz_local: { motor: motor_falso, pronto: () => true, ffprobe: async () => 10, ffmpeg: ffmpeg_falso },
    })
    await inst.iniciar()
    await inst.parar()
    rmSync(dir, { recursive: true, force: true })
    expect(encerrou_motor).toBe(antes + 1)
  })
})
