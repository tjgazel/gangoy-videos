// video-ken-burns · 1.1 · Migration 011_modo_video (spec projetos — Modo de vídeo por projeto):
//  - projeto gravado antes da 011 lê `ken_burns`; a migração é idempotente
//  - PUT com `modo_video: 'movimento'` volta no GET
//  - valor inválido → 400 com o campo `modo_video` nos problemas
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_projeto, obter_projeto } from '../../../backend/projetos/projetos'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { esquema_projeto_resposta } from '../../../compartilhado/contratos/projeto'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir: string
let inst: InstanciaServidor | null
let base: string

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig011-'))
  inst = criar_servidor(path.join(dir, 'http.sqlite'), 0, fonte_sistema)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const entrada = { titulo: 'Teste', descricao: '', modelo: 'm', resolucao: '720p' as const, duracao_cena_s: 5, num_cenas: 2, modo_voz: 'narrado' as const, voz_narrador: 'pf_dora', modo_video: 'ken_burns' as const }
const json_headers = { 'Content-Type': 'application/json' }

describe('migration 011_modo_video', () => {
  it('migration_011_default_ken_burns: projeto de antes da 011 lê ken_burns e a migração é idempotente', () => {
    const arquivo = path.join(dir, 'antigo.sqlite')
    const banco = abrir_banco(arquivo)
    const id = criar_projeto(banco, entrada).id
    // Simula um banco anterior à 011: remove a coluna e o registro da migration.
    banco.exec('ALTER TABLE projetos DROP COLUMN modo_video')
    banco.prepare("DELETE FROM migrations WHERE nome LIKE '011%'").run()
    banco.close()

    const reaberto = abrir_banco(arquivo)
    const projeto = obter_projeto(reaberto, id)
    expect(projeto).not.toBeNull()
    expect(projeto!.modo_video).toBe('ken_burns')
    expect(esquema_projeto_resposta.safeParse(projeto).success).toBe(true)
    reaberto.close()

    // Segunda abertura: não reaplica nem falha.
    const de_novo = abrir_banco(arquivo)
    expect(obter_projeto(de_novo, id)!.modo_video).toBe('ken_burns')
    de_novo.close()
  })

  it('modo_video_persiste: PUT com movimento volta no GET', async () => {
    const criado = await fetch(`${base}/api/projetos`, { method: 'POST', headers: json_headers, body: JSON.stringify({ ...entrada, canal_id: await canal_padrao(base) }) })
    expect(criado.status).toBe(201)
    const { projeto: novo } = (await criado.json()) as { projeto: { id: string; modo_video: string } }
    expect(novo.modo_video).toBe('ken_burns')

    const put = await fetch(`${base}/api/projetos/${novo.id}`, { method: 'PUT', headers: json_headers, body: JSON.stringify({ ...entrada, modo_video: 'movimento' }) })
    expect(put.status).toBe(200)
    const lido = await fetch(`${base}/api/projetos/${novo.id}`)
    const { projeto } = (await lido.json()) as { projeto: { modo_video: string } }
    expect(projeto.modo_video).toBe('movimento')
  })

  it('modo_video_invalido_400: valor fora do enum cita o campo modo_video', async () => {
    const resp = await fetch(`${base}/api/projetos`, { method: 'POST', headers: json_headers, body: JSON.stringify({ ...entrada, modo_video: 'xyz', canal_id: await canal_padrao(base) }) })
    expect(resp.status).toBe(400)
    const corpo = (await resp.json()) as { problemas: Array<{ campo: string }> }
    expect(corpo.problemas.some((p) => p.campo === 'modo_video')).toBe(true)
  })
})
