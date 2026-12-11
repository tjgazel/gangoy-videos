// episodios-e-documento · 2.1 · Total de cenas e preservação do documento no PUT (a duração agora é do formato: projetos_formato.test.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

type ProjetoJson = {
  id: string
  documento_nome: string | null
  documento_caracteres: number
  [campo: string]: unknown
}

let dir: string
let caminho_banco: string
let inst: InstanciaServidor | null = null
let base: string

const corpo = { titulo: 'Projeto EP', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }
  return fetch(`${base}${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
}

async function criar(extra: object = {}): Promise<ProjetoJson> {
  const res = await enviar('POST', '/api/projetos', { ...corpo, ...extra })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: ProjetoJson }).projeto
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ep-'))
  caminho_banco = path.join(dir, 'gangoy.sqlite')
  inst = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  inst = null
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('total de cenas do projeto (rotas)', () => {
  it('num_cenas aceita 0 e totais acima de 120', async () => {
    expect((await criar({ num_cenas: 0 })).num_cenas).toBe(0)
    expect((await criar({ num_cenas: 200 })).num_cenas).toBe(200)
  })
})

describe('documento do projeto', () => {
  it('PUT completo preserva documento_nome e o texto; a leitura traz nome e caracteres, sem o texto', async () => {
    const criado = await criar()
    const banco = new DatabaseSync(caminho_banco)
    banco.prepare('UPDATE projetos SET documento_historia = ?, documento_nome = ? WHERE id = ?')
      .run('Era uma vez', 'historia.txt', criado.id)

    const res = await enviar('PUT', `/api/projetos/${criado.id}`, { ...corpo, titulo: 'Outro título' })
    expect(res.status).toBe(200)
    const { projeto } = (await res.json()) as { projeto: ProjetoJson }
    expect(projeto.documento_nome).toBe('historia.txt')
    expect(projeto.documento_caracteres).toBe(11)
    expect(projeto).not.toHaveProperty('documento_historia')

    const linha = banco.prepare('SELECT documento_historia, documento_nome FROM projetos WHERE id = ?')
      .get(criado.id) as { documento_historia: string; documento_nome: string }
    banco.close()
    expect(linha.documento_historia).toBe('Era uma vez')
    expect(linha.documento_nome).toBe('historia.txt')

    const lista = (await (await fetch(`${base}/api/projetos`)).json()) as { projetos: ProjetoJson[] }
    expect(lista.projetos[0]?.documento_caracteres).toBe(11)
    expect(lista.projetos[0]).not.toHaveProperty('documento_historia')
  })

  it('projeto sem documento: nome null e 0 caracteres; PUT rejeita documento_historia', async () => {
    const criado = await criar()
    expect(criado.documento_nome).toBeNull()
    expect(criado.documento_caracteres).toBe(0)
    const res = await enviar('PUT', `/api/projetos/${criado.id}`, { ...corpo, documento_historia: 'x' })
    expect(res.status).toBe(400)
  })
})
