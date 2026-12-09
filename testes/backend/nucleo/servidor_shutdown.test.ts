// corrigir-lora-shutdown · T-2.1 (D-2): em produção o C-10 era código morto —
// `parar()` fechava servidor + banco SEM chamar `ao_fechar_aplicacao`, e o
// bloco CLI não registrava SIGINT/SIGTERM. Este teste verifica o lado do
// `parar()`: ao desligar o servidor, jobs 'executando' viram 'interrompido'.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_job, marcar_executando } from '../../../backend/fila/fila_jobs'

let dir_app: string
let caminho_banco: string
let inst: InstanciaServidor | null = null

beforeAll(async () => {
  // Banco em diretório temporário: o teste não pode poluir o workspace real.
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-shutdown-'))
  caminho_banco = path.join(dir_app, 'gangoy.sqlite')
  const instancia = criar_servidor(caminho_banco, 0)
  await instancia.iniciar()
  inst = instancia
})

afterAll(() => {
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

describe('corrigir-lora-shutdown T-2.1 — parar() interrompe jobs (C-10)', () => {
  it('parar() interrompe jobs executando (C-10): status vira interrompido', async () => {
    const instancia = inst!
    const job = criar_job(instancia.banco, { nome: 'job de teste', gpu: 'gpu0', prioridade: 'batch' })
    marcar_executando(instancia.banco, job.id)
    // O parar() fecha o banco: depois dele o arquivo é reaberto para conferir.
    await instancia.parar()
    const conexao = new DatabaseSync(caminho_banco)
    try {
      const { status } = conexao.prepare('SELECT status FROM jobs WHERE id = ?').get(job.id) as { status: string }
      expect(status).toBe('interrompido')
    } finally {
      conexao.close()
    }
  })
})
