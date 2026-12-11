// vozes-gratis · 2.4 · Provedor VoxCPM2 no catálogo e roteamento da síntese (spec voz-tts —
// 'Catálogo com o VoxCPM2'; spec voz-local-voxcpm — 'Síntese roteada', 'Falha sem trocar de
// provedor'). Motor, ffmpeg e repositório de vozes são falsos: sem Python, sem rede.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import express from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_provedor_voxcpm, type DepsProvedorVoxcpm } from '../../../backend/voz/provedor_voxcpm'
import { definir_provedor_voxcpm, sintetizar, type PedidoSintese } from '../../../backend/voz/servico_tts'
import { registrar_rotas_voz } from '../../../backend/voz/rotas_voz'
import type { ExecutorJobs } from '../../../backend/fila/executor_jobs'
import type { VozLocal } from '../../../backend/voz/vozes_locais'
import type { PedidoMotor } from '../../../backend/voz/motor_voxcpm'
import { criar_manipulador_sintetizar_voz } from '../../../backend/voz/job_sintetizar_voz'
import { executar_como_job } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { canal_semente } from '../../apoio/canal_semente'

let raiz: string
let banco: DatabaseSync

beforeAll(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-voxcpm-sintese-'))
  banco = abrir_banco(path.join(raiz, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(raiz, { recursive: true, force: true })
})
afterEach(() => definir_provedor_voxcpm(null))

function voz(dados: Partial<VozLocal> & { id: string; tipo: VozLocal['tipo'] }): VozLocal {
  return {
    voz_id: `voxcpm/${dados.id}`,
    nome: `Voz ${dados.id}`,
    descricao: null,
    semente: null,
    arquivo_referencia: null,
    transcricao_referencia: null,
    genero: 'feminino',
    faixa_etaria: 'adulto',
    autorizacao_em: null,
    criada_em: 1,
    padrao: false,
    idioma: null,
    fonte: null,
    licenca: null,
    link_fonte: null,
    projeto_id: null,
    medidas: null,
    ...dados,
  }
}

const DESENHADA = voz({ id: 'abc', tipo: 'desenhada', descricao: 'mulher jovem, voz calma', semente: 42 })
const PADRAO_PT = voz({ id: 'padrao-pt1', tipo: 'desenhada', descricao: 'x', semente: 1, padrao: true, idioma: 'pt' })
const PADRAO_EN_CLONADA = voz({
  id: 'padrao-en_clone', tipo: 'clonada', semente: 2, padrao: true, idioma: 'en', arquivo_referencia: '/ws/vozes/padrao-en_clone.wav',
  transcricao_referencia: 'hello there', fonte: 'Kokoro-82M', licenca: 'Apache-2.0', link_fonte: 'https://huggingface.co/hexgrad/Kokoro-82M',
})
const CLONADA = voz({ id: 'cln', tipo: 'clonada', genero: 'masculino', faixa_etaria: 'idoso', semente: 7, arquivo_referencia: '/ws/vozes/cln.wav', transcricao_referencia: 'olá, eu sou o avô' })

interface Falsos {
  deps: DepsProvedorVoxcpm
  pedidos: Array<{ pedido: PedidoMotor; gpu: string }>
  ffmpeg_args: string[][]
}

// Motor falso grava o "WAV bruto"; ffmpeg falso grava o normalizado no último argumento.
function falsos(opcoes: { pronto?: boolean; motor_falha?: boolean } = {}): Falsos {
  const pedidos: Falsos['pedidos'] = []
  const ffmpeg_args: string[][] = []
  const vozes = [DESENHADA, CLONADA, PADRAO_PT, PADRAO_EN_CLONADA]
  const deps: DepsProvedorVoxcpm = {
    vozes: { listar: () => vozes, obter: (id) => vozes.find((v) => v.id === id) ?? null },
    motor: {
      sintetizar: async (pedido, gpu) => {
        pedidos.push({ pedido, gpu })
        if (opcoes.motor_falha) throw new Error('O motor do VoxCPM2 parou de responder.')
        writeFileSync(pedido.saida, 'bruto-48k')
        return { saida: pedido.saida, duracao_s: 1 }
      },
    },
    pronto: () => opcoes.pronto ?? true,
    ffmpeg: async (args) => {
      ffmpeg_args.push(args)
      writeFileSync(args.at(-1)!, 'wav-24k')
    },
  }
  return { deps, pedidos, ffmpeg_args }
}

async function get_vozes(deps: DepsProvedorVoxcpm): Promise<{ vozes: Array<Record<string, unknown>>; avisos: string[] }> {
  const app = express()
  app.use(express.json())
  registrar_rotas_voz(app, {
    banco,
    executor: {} as ExecutorJobs,
    resolver_workspace: () => raiz,
    voxcpm: criar_provedor_voxcpm(deps),
  })
  const server = http.createServer(app)
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  try {
    const porta = (server.address() as AddressInfo).port
    const res = await fetch(`http://127.0.0.1:${porta}/api/vozes`)
    expect(res.status).toBe(200)
    return (await res.json()) as { vozes: Array<Record<string, unknown>>; avisos: string[] }
  } finally {
    await new Promise<void>((r) => server.close(() => r()))
  }
}

describe('vozes-gratis 2.4 — catálogo', () => {
  it('com o motor pronto, traz voxcpm/<id> com o idioma da voz e a origem do tipo', async () => {
    const { vozes } = await get_vozes(falsos().deps)
    const abc = vozes.find((v) => v.id === 'voxcpm/abc')
    // voz do usuário: sem idioma (nulo), sem fonte
    expect(abc).toMatchObject({
      provedor: 'voxcpm', voice_id: 'abc', nome: 'Voz abc', idioma: null, genero: 'feminino',
      faixa_etaria: 'adulto', origem: 'design', padrao: false,
    })
    expect(abc).not.toHaveProperty('fonte')
    expect(vozes.find((v) => v.id === 'voxcpm/cln')).toMatchObject({ origem: 'clonada', genero: 'masculino', faixa_etaria: 'idoso', idioma: null })
    expect(vozes.find((v) => v.id === 'voxcpm/padrao-pt1')).toMatchObject({ idioma: 'pt', origem: 'design', padrao: true })
    // padrão clonada: idioma, fonte, licença e link
    expect(vozes.find((v) => v.id === 'voxcpm/padrao-en_clone')).toMatchObject({
      idioma: 'en', origem: 'clonada', padrao: true,
      fonte: 'Kokoro-82M', licenca: 'Apache-2.0', link_fonte: 'https://huggingface.co/hexgrad/Kokoro-82M',
    })
    expect(vozes.every((v) => v.provedor === 'voxcpm')).toBe(true)
    expect(abc).not.toHaveProperty('custo_creditos_por_caractere')
  })

  // vozes-automaticas · 1.3: o catálogo informa a série dona da voz gerada.
  it('catálogo informa a série dona: a voz gerada traz projeto_id; padrão e do usuário não', async () => {
    const gerada = voz({ id: 'ger', tipo: 'desenhada', descricao: 'x', semente: 5, projeto_id: 'serie-a' })
    const f = falsos()
    const base = f.deps.vozes.listar()
    const deps = { ...f.deps, vozes: { listar: () => [...base, gerada], obter: f.deps.vozes.obter } }
    const { vozes } = await get_vozes(deps)
    expect(vozes.find((v) => v.id === 'voxcpm/ger')).toMatchObject({ projeto_id: 'serie-a' })
    expect(vozes.find((v) => v.id === 'voxcpm/abc')!.projeto_id ?? null).toBeNull()
    expect(vozes.find((v) => v.id === 'voxcpm/padrao-pt1')!.projeto_id ?? null).toBeNull()
  })

  it('sem o motor pronto, devolve vozes [] e um aviso que cita os 8 GB', async () => {
    const { vozes, avisos } = await get_vozes(falsos({ pronto: false }).deps)
    expect(vozes).toEqual([])
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatch(/8 GB/)
  })

  // vozes-padrao · D10 · Sem GPU compatível, o aviso é o motivo da sonda.
  it('sem o motor pronto e com o motivo da sonda, o aviso é o motivo', async () => {
    const motivo = 'Nenhuma GPU NVIDIA encontrada; o VoxCPM2 precisa de uma com pelo menos 8 GB de VRAM.'
    const { vozes, avisos } = await get_vozes({ ...falsos({ pronto: false }).deps, motivo: () => motivo })
    expect(vozes).toEqual([])
    expect(avisos).toEqual([motivo])
  })
})

describe('vozes-gratis 2.4 — síntese', () => {
  it('voz desenhada: manda descrição + semente ao motor e normaliza para WAV mono 24 kHz', async () => {
    const f = falsos()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const pasta = mkdtempSync(path.join(raiz, 'des-'))
    const saida = path.join(pasta, 'audio.wav')
    const r = await sintetizar({ texto: 'Era uma vez.', voz: 'voxcpm/abc', saida, gpu: '1' })
    expect(r).toEqual({ ok: true, caminho: saida, erro: null, sugestao: null })
    expect(f.pedidos).toHaveLength(1)
    expect(f.pedidos[0].gpu).toBe('1')
    expect(f.pedidos[0].pedido).toMatchObject({ texto: 'Era uma vez.', descricao: 'mulher jovem, voz calma', semente: 42 })
    expect(f.pedidos[0].pedido.referencia).toBeUndefined()
    expect(f.pedidos[0].pedido.saida).not.toBe(saida)
    const args = f.ffmpeg_args[0]
    expect(args).toEqual(expect.arrayContaining(['-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le']))
    // vozes-padrao · 4.9 · volume igual entre as falas: loudnorm antes do formato de saída.
    expect(args[args.indexOf('-af') + 1]).toBe('loudnorm=I=-16:TP=-1.5:LRA=11')
    expect(args.indexOf('-af')).toBeLessThan(args.indexOf('-ac'))
    expect(args[args.indexOf('-i') + 1]).toBe(f.pedidos[0].pedido.saida)
    expect(readFileSync(saida, 'utf8')).toBe('wav-24k')
    expect(readdirSync(pasta)).toEqual(['audio.wav'])
  })

  it('voz clonada: manda referência + transcrição + semente ao motor', async () => {
    const f = falsos()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const saida = path.join(mkdtempSync(path.join(raiz, 'cln-')), 'audio.wav')
    const r = await sintetizar({ texto: 'Bom dia.', voz: 'voxcpm/cln', saida })
    expect(r.ok).toBe(true)
    expect(f.pedidos[0].pedido).toMatchObject({ texto: 'Bom dia.', referencia: '/ws/vozes/cln.wav', transcricao_referencia: 'olá, eu sou o avô', semente: 7 })
    expect(f.pedidos[0].pedido.descricao).toBeUndefined()
  })

  // vozes-ampliadas · 2.3 · Voz padrão clonada: o motor recebe o áudio do workspace e a transcrição.
  it('voz padrão clonada: manda a referência do workspace e a transcrição ao motor', async () => {
    const f = falsos()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const saida = path.join(mkdtempSync(path.join(raiz, 'pcl-')), 'audio.wav')
    const r = await sintetizar({ texto: 'Good morning.', voz: 'voxcpm/padrao-en_clone', saida })
    expect(r.ok).toBe(true)
    expect(f.pedidos[0].pedido).toMatchObject({ referencia: '/ws/vozes/padrao-en_clone.wav', transcricao_referencia: 'hello there', semente: 2 })
    expect(f.pedidos[0].pedido.descricao).toBeUndefined()
  })

  it('voz inexistente, motor não pronto ou provedor não ligado viram erro em pt-BR', async () => {
    const saida = path.join(mkdtempSync(path.join(raiz, 'err-')), 'audio.wav')
    const sem_provedor = await sintetizar({ texto: 'x', voz: 'voxcpm/abc', saida })
    expect(sem_provedor.ok).toBe(false)
    expect(sem_provedor.erro).toMatch(/VoxCPM2/)

    definir_provedor_voxcpm(criar_provedor_voxcpm(falsos().deps))
    const inexistente = await sintetizar({ texto: 'x', voz: 'voxcpm/nao-existe', saida })
    expect(inexistente.ok).toBe(false)
    expect(inexistente.erro).toMatch(/voz/i)

    const f = falsos({ pronto: false })
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const nao_pronto = await sintetizar({ texto: 'x', voz: 'voxcpm/abc', saida })
    expect(nao_pronto.ok).toBe(false)
    expect(nao_pronto.erro).toMatch(/VoxCPM2/)
    expect(f.pedidos).toHaveLength(0)
    expect(existsSync(saida)).toBe(false)
  })
})

describe('vozes-gratis 2.4 — job de voz', () => {
  function preparar(): { projeto_id: string; audio: string } {
    const projeto = criar_projeto(banco, {
      canal_id: canal_semente(banco),
      titulo: `VoxCPM ${Math.random().toString(36).slice(2, 8)}`,
      descricao: 'teste', resolucao: '720p',
      duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: 'voxcpm/abc',
    })
    banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`cena-${projeto.id}-1`, projeto.id, 1, 'Abertura', 'Olá, mundo!', 'narrador', 'seed', Date.now())
    const audio = path.join(pasta_cena(raiz, projeto.alias, 1), 'audio.wav')
    return { projeto_id: projeto.id, audio }
  }

  async function rodar(projeto_id: string) {
    const job = criar_job(banco, { nome: 'sintetizar_voz', prioridade: 'batch', projeto_id, gpu: '1', parametros: { projeto_id, ordem: 1, workspace: raiz } })
    return executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal },
      criar_manipulador_sintetizar_voz({ banco }),
    )
  }

  it('a GPU do job chega ao motor', async () => {
    const f = falsos()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const { projeto_id, audio } = preparar()
    const final = await rodar(projeto_id)
    expect(final?.status).toBe('concluido')
    expect(f.pedidos.map((p) => p.gpu)).toEqual(['1'])
    expect(readFileSync(audio, 'utf8')).toBe('wav-24k')
  })

  it('a falha do motor preserva o audio.wav anterior e dá erro em pt-BR', async () => {
    const f = falsos({ motor_falha: true })
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const { projeto_id, audio } = preparar()
    mkdirSync(path.dirname(audio), { recursive: true })
    writeFileSync(audio, 'audio-anterior')
    const final = await rodar(projeto_id)
    expect(final?.status).toBe('erro')
    expect(final?.mensagem).toMatch(/VoxCPM2/)
    expect(readFileSync(audio, 'utf8')).toBe('audio-anterior')
    expect(readdirSync(path.dirname(audio))).toEqual(['audio.wav'])
    expect(f.pedidos).toHaveLength(1)
  })
})
