// episodios-e-documento · 2.1 · `max_min_episodio` no projeto e preservação do documento no PUT.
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
  max_min_episodio: number
  documento_nome: string | null
  documento_caracteres: number
  [campo: string]: unknown
}

let dir: string
let caminho_banco: string
let inst: InstanciaServidor | null = null
let base: string

const corpo = { titulo: 'Projeto EP', modelo: 'm', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base) }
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

describe('max_min_episodio do projeto (rotas)', () => {
  it('nasce com 5, o PUT muda para 7 e um PUT sem o campo mantém 7', async () => {
    const criado = await criar()
    expect(criado.max_min_episodio).toBe(5)
    const url = `/api/projetos/${criado.id}`
    const r1 = await enviar('PUT', url, { ...corpo, max_min_episodio: 7 })
    expect(r1.status).toBe(200)
    expect(((await r1.json()) as { projeto: ProjetoJson }).projeto.max_min_episodio).toBe(7)
    const r2 = await enviar('PUT', url, corpo)
    expect(((await r2.json()) as { projeto: ProjetoJson }).projeto.max_min_episodio).toBe(7)
  })

  it('aceita max_min_episodio na criação', async () => {
    expect((await criar({ max_min_episodio: 9 })).max_min_episodio).toBe(9)
  })

  it('PUT com 2 ou 11 responde 400 no formato de erro padrão', async () => {
    const criado = await criar()
    for (const valor of [2, 11]) {
      const res = await enviar('PUT', `/api/projetos/${criado.id}`, { ...corpo, max_min_episodio: valor })
      expect(res.status).toBe(400)
      const erro = (await res.json()) as { erro?: string; problemas?: { campo: string }[] }
      expect(typeof erro.erro).toBe('string')
      expect(erro.problemas?.[0]?.campo).toBe('max_min_episodio')
    }
  })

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
