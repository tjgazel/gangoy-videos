// F3 · T-3.3 · Job sintetizar_voz (spec voz-tts — 'Síntese de voz por cena'):
//  - sintese_bem_sucedida: WAV chega em projetos/<alias>/cena_<ordem>/audio.wav
//    no workspace + job 'concluido' (prioridade 'batch'); texto = texto_fala
//  - cena_sem_texto_fala_usa_descricao: linha pré-F3 (texto_fala NULL) usa descricao
//  - motor_ausente: job 'erro' com mensagem + sugestao em pt-BR, sem arquivo
//  - resolucao_de_voz_no_job: modo 'personagens' → voz do personagem (falante
//    'Ana'); falante 'narrador' → voz do narrador
//  - cena_inexistente: job 'erro' com mensagem em pt-BR
// Motor fake injetado via deps.sintetizar_voz (padrão F0: nunca o VoxCPM2 real
// em teste; o fake grava o "WAV" para validar o caminho do workspace).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_sintetizar_voz } from '../../../backend/voz/job_sintetizar_voz'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { rodar_job } from '../../apoio/rodar_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_job, listar_jobs } from '../../../backend/fila/fila_jobs'
import { assinatura_voz_atual } from '../../../backend/midia/assinatura_cena'
import { obter_projeto } from '../../../backend/projetos/projetos'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'
import { canal_semente } from '../../apoio/canal_semente'

let dir_app: string
let workspace: string
let banco: DatabaseSync

// Fake do motor: registra o pedido recebido e grava um "WAV" na saída.
let pedidos: PedidoSintese[]
let comportamento: (pedido: PedidoSintese) => { ok: boolean; erro?: string; sugestao?: string }

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-sv-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-sv-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
  pedidos = []
  comportamento = (pedido) => {
    writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
    return { ok: true }
  }
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

const fake = async (pedido: PedidoSintese) => {
  pedidos.push(pedido)
  return comportamento(pedido)
}

// Roda o manipulador pelo ciclo único (mesmos parâmetros que a rota grava no job).
function executar(projeto_id: string, ordem: number): Promise<Job> {
  return rodar_job(
    banco,
    'sintetizar_voz',
    criar_manipulador_sintetizar_voz({ banco, sintetizar_voz: fake }),
    { projeto_id, ordem, workspace },
    { projeto_id, referencia: `voz:${projeto_id}:cena_${ordem}` },
  )
}

function criar_projeto_teste(opcoes?: { modo_voz?: 'narrado' | 'personagens'; voz_narrador?: string }): string {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Projeto F3 ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'projeto de teste',
    modelo: 'llama-3.2',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 1,
    modo_voz: opcoes?.modo_voz ?? 'narrado',
    voz_narrador: opcoes?.voz_narrador ?? 'voxcpm/padrao-narrador_f',
  })
  return projeto.id
}

function inserir_cena(projeto_id: string, ordem: number, descricao: string, texto_fala: string | null, falante: string | null): void {
  banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`cena-${projeto_id}-${ordem}`, projeto_id, ordem, descricao, texto_fala, falante, 'seed-fake', Date.now())
}

const ultimo_job = () => listar_jobs(banco).filter((j) => j.nome === 'sintetizar_voz').at(-1)

describe('F3 T-3.3 — job sintetizar_voz', () => {
  it('sintese_bem_sucedida: WAV em projetos/<alias>/cena_1/audio.wav + job concluido (prioridade batch)', async () => {
    const projeto_id = criar_projeto_teste({ modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f' })
    inserir_cena(projeto_id, 1, 'Cena de abertura', 'Olá, mundo!', 'narrador')
    const alias = banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(projeto_id) as { alias: string }

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status, 'job deve concluir').toBe('concluido')
    const caminho_esperado = path.join(workspace, 'projetos', alias.alias, 'cena_1', 'audio.wav')
    expect(existsSync(caminho_esperado), 'audio.wav deve existir no workspace').toBe(true)

    // O motor recebeu o texto_fala da cena e a voz do narrador (modo 'narrado').
    expect(pedidos.length).toBe(1)
    expect(pedidos[0].texto).toBe('Olá, mundo!')
    expect(pedidos[0].voz).toBe('voxcpm/padrao-narrador_f')
    // permissao-na-origem D1: o motor grava audio.tmp.wav na pasta da cena (dentro do workspace) e o Node renomeia.
    expect(pedidos[0].saida.startsWith(workspace)).toBe(true)
    expect(pedidos[0].saida).toBe(path.join(path.dirname(caminho_esperado), 'audio.tmp.wav'))
    expect(readdirSync(path.dirname(caminho_esperado)).filter((n) => n.includes('.tmp'))).toEqual([])

    const job = ultimo_job()
    expect(job, 'deve haver job "sintetizar_voz" na fila').toBeTruthy()
    expect(job!.status).toBe('concluido')
    expect(job!.prioridade).toBe('batch')
  })

  it('cena_sem_texto_fala_usa_descricao: texto_fala NULL → sintetiza a descricao', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Descrição da cena pré-F3', null, null)

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status, 'job deve concluir').toBe('concluido')
    expect(pedidos.at(-1)?.texto, 'texto deve ser a descricao da cena').toBe('Descrição da cena pré-F3')
  })

  it('rubrica_removida: texto_fala "— É a mesma música — disse ela." chega ao TTS como "É a mesma música."', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena de diálogo', '— É a mesma música — disse ela.', 'narrador')

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status, 'job deve concluir').toBe('concluido')
    expect(pedidos.at(-1)?.texto).toBe('É a mesma música.')
  })

  it('cena_sem_fala: texto_fala vazio → job conclui (100) sem chamar o TTS e sem audio.wav', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena só visual com descrição', '', 'narrador')
    const alias = banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(projeto_id) as { alias: string }
    const antes = pedidos.length

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status, 'não é erro').toBe('concluido')
    expect(resultado.progresso).toBe(100)
    expect(pedidos.length, 'TTS não deve ser chamado').toBe(antes)
    expect(existsSync(path.join(workspace, 'projetos', alias.alias, 'cena_1', 'audio.wav'))).toBe(false)
  })

  it('motor_ausente: job "erro" com mensagem + sugestao pt-BR, sem arquivo', async () => {
    comportamento = () => ({
      ok: false,
      erro: 'O VoxCPM2 não está instalado nesta máquina.',
      sugestao: 'Instale o VoxCPM2 no painel Ferramentas e tente de novo.',
    })
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena 1', 'Fala da cena', 'narrador')

    const resultado = await executar(projeto_id, 1)

    expect(resultado.status, 'job deve falhar').toBe('erro')
    expect(resultado.mensagem).toBe('O VoxCPM2 não está instalado nesta máquina.')
    expect(resultado.sugestao).toBe('Instale o VoxCPM2 no painel Ferramentas e tente de novo.')
    const wav = path.join(workspace, 'projetos', (banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(projeto_id) as { alias: string }).alias, 'cena_1', 'audio.wav')
    expect(existsSync(wav), 'audio.wav não deve existir').toBe(false)

    const job = ultimo_job()
    expect(job, 'deve haver job "sintetizar_voz" na fila').toBeTruthy()
    expect(job!.status).toBe('erro')
    expect(job!.mensagem).toBe('O VoxCPM2 não está instalado nesta máquina.')
    expect(job!.sugestao).toBe('Instale o VoxCPM2 no painel Ferramentas e tente de novo.')
    // restaura o comportamento padrão de sucesso para os próximos testes
    comportamento = (pedido) => { writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav')); return { ok: true } }
  })

  // vozes-padrao · Prefixo recusado: voz antiga falha em pt-BR sem chamar o motor e sem arquivo.
  it('voz_sem_prefixo_voxcpm: pf_dora e eleven/abc123 falham sem chamar o motor', async () => {
    for (const voz of ['pf_dora', 'eleven/abc123']) {
      const antes = pedidos.length
      const projeto_id = criar_projeto_teste({ voz_narrador: voz })
      inserir_cena(projeto_id, 1, 'Cena 1', 'Fala da cena', 'narrador')
      const resultado = await executar(projeto_id, 1)
      expect(resultado.status).toBe('erro')
      expect(resultado.mensagem).toMatch(/voxcpm\/|Provedor de voz desconhecido/)
      expect(resultado.sugestao).toBeTruthy()
      expect(pedidos.length).toBe(antes)
    }
  })

  it('permission_error_vira_erro_com_sugestao_icacls', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena', 'Fala da cena', 'narrador')
    comportamento = () => ({ ok: false, erro: "PermissionError: [Errno 13] Permission denied: 'audio.tmp.wav'" })

    const resultado = await executar(projeto_id, 1)

    comportamento = (pedido) => { writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav')); return { ok: true } }
    expect(resultado.status).toBe('erro')
    expect(resultado.mensagem).toMatch(/integridade baixa/)
    expect(resultado.sugestao).toContain('/setintegritylevel "(OI)(CI)M"')
  })

  it('resolucao_de_voz_no_job: modo personagens → voz do personagem; falante narrador → voz do narrador', async () => {
    const projeto_id = criar_projeto_teste({ modo_voz: 'personagens', voz_narrador: 'voxcpm/padrao-narrador_f' })
    criar_personagem(banco, projeto_id, { nome: 'Ana', descricao_visual: 'moça de chapéu', voz: 'voxcpm/padrao-adulto_m1' })
    inserir_cena(projeto_id, 1, 'Cena da Ana', 'Oi, eu sou a Ana!', 'Ana')
    inserir_cena(projeto_id, 2, 'Cena narrada', 'Narração da cena 2.', 'narrador')

    const r1 = await executar(projeto_id, 1)
    expect(r1.status).toBe('concluido')
    expect(pedidos.at(-1)?.voz, 'falante "Ana" → voz do personagem').toBe('voxcpm/padrao-adulto_m1')

    const r2 = await executar(projeto_id, 2)
    expect(r2.status).toBe('concluido')
    expect(pedidos.at(-1)?.voz, 'falante "narrador" → voz do narrador').toBe('voxcpm/padrao-narrador_f')
  })

  it('cena_inexistente: ordem sem cena → job "erro" com mensagem pt-BR', async () => {
    const projeto_id = criar_projeto_teste()
    // nenhuma cena inserida neste projeto

    const resultado = await executar(projeto_id, 99)

    expect(resultado.status, 'job deve falhar').toBe('erro')
    expect(resultado.mensagem, 'mensagem em pt-BR').toBeTruthy()
    expect(resultado.sugestao, 'sugestão preenchida').toBeTruthy()

    const job = ultimo_job()
    expect(job, 'deve haver job "sintetizar_voz" na fila').toBeTruthy()
    expect(job!.status).toBe('erro')
    expect(job!.mensagem, 'mensagem no registro da fila').toBeTruthy()
    expect(job!.sugestao, 'sugestão no registro da fila').toBeTruthy()
  })
})

// executor-jobs · 3.5 · Manipulador `sintetizar_voz` rodando por `executar_como_job`.
describe('executor-jobs — manipulador sintetizar_voz', () => {
  function enfileirar(projeto_id: string, ordem: number) {
    return criar_job(banco, {
      nome: 'sintetizar_voz',
      projeto_id,
      referencia: `voz:${projeto_id}:cena_${ordem}`,
      parametros: { projeto_id, ordem, workspace },
    })
  }

  it('etapas "Sintetizando fala" e "Gravando áudio" com progresso 10 e 90; conclui 100', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena', 'Fala da cena', 'narrador')
    const job = enfileirar(projeto_id, 1)
    const manipulador = criar_manipulador_sintetizar_voz({ banco, sintetizar_voz: fake })
    const chamadas: Array<{ progresso: number; etapa: string | null | undefined }> = []

    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal },
      (apoio: ApoioJob) =>
        manipulador({
          ...apoio,
          reportar: (progresso, etapa) => {
            chamadas.push({ progresso, etapa })
            apoio.reportar(progresso, etapa)
          },
        }),
    )

    expect(chamadas).toEqual([
      { progresso: 10, etapa: 'Sintetizando fala' },
      { progresso: 90, etapa: 'Gravando áudio' },
    ])
    expect(final!.status).toBe('concluido')
    expect(final!.progresso).toBe(100)
  })

  it('abort chega à síntese falsa e o job fica interrompido', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena', 'Fala da cena', 'narrador')
    const job = enfileirar(projeto_id, 1)

    // Síntese falsa que nunca termina sozinha: só o abort a encerra (como o motor cancelado).
    const cancelou = vi.fn()
    let iniciou = false
    const funcao = (_pedido: PedidoSintese, signal?: AbortSignal) => {
      iniciou = true
      return new Promise<{ ok: boolean; erro: string; sugestao: string }>((resolve) => {
        signal?.addEventListener('abort', () => {
          cancelou()
          resolve({ ok: false, erro: 'A síntese da voz foi cancelada.', sugestao: 'Sintetize a voz de novo quando quiser.' })
        }, { once: true })
      })
    }
    const manipulador = criar_manipulador_sintetizar_voz({ banco, sintetizar_voz: funcao })
    const ctl = new AbortController()
    const execucao = executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: ctl.signal }, manipulador)

    await vi.waitFor(() => expect(iniciou).toBe(true))
    ctl.abort()
    const final = await execucao

    expect(cancelou).toHaveBeenCalledTimes(1)
    expect(final!.status).toBe('interrompido')
  })
})

// episodio-editavel � 1.3 � O job grava `assinatura_voz` da cena s� ao concluir.
describe('episodio-editavel � assinatura_voz gravada pelo job', () => {
  const ler = (projeto_id: string) =>
    (banco.prepare('SELECT assinatura_voz AS a FROM cenas WHERE projeto_id = ? AND ordem = 1').get(projeto_id) as { a: string | null }).a

  it('ao concluir, a assinatura � igual � atual', async () => {
    const projeto_id = criar_projeto_teste({ modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f' })
    inserir_cena(projeto_id, 1, 'Cena', 'Ol�, mundo!', 'narrador')
    expect(ler(projeto_id)).toBeNull()
    const resultado = await executar(projeto_id, 1)
    expect(resultado.status).toBe('concluido')
    expect(ler(projeto_id)).toBe(assinatura_voz_atual(banco, obter_projeto(banco, projeto_id)!, 1))
    expect(ler(projeto_id)).toMatch(/^[0-9a-f]{64}$/)
    expect((banco.prepare('SELECT voz_audio AS v FROM cenas WHERE projeto_id = ? AND ordem = 1').get(projeto_id) as { v: string | null }).v).toBe('voxcpm/padrao-narrador_f')
  })

  it('em erro, a assinatura continua nula', async () => {
    const projeto_id = criar_projeto_teste()
    inserir_cena(projeto_id, 1, 'Cena', 'Falha', 'narrador')
    const antes = comportamento
    comportamento = () => ({ ok: false, erro: 'falhou', sugestao: 'tente' })
    try {
      const resultado = await executar(projeto_id, 1)
      expect(resultado.status).toBe('erro')
    } finally {
      comportamento = antes
    }
    expect(ler(projeto_id)).toBeNull()
  })
})
