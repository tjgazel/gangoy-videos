// episodio-editavel · 1.2 · PATCH /api/projetos/:id/cenas/:ordem (editar fala, falante, visual, duração).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let base: string
let id: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-cenaed-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Cena', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
  for (let i = 1; i <= 2; i++) {
    inst.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, i, `Cena ${i}`, 'visual', 'fala antiga', 'narrador', 4, 1, 1, 1)
  }
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function editar(corpo: unknown, ordem: number | string = 1, proj = id): Promise<Response> {
  return fetch(`${base}/api/projetos/${proj}/cenas/${ordem}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify(corpo),
  })
}

async function listagem(): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(`${base}/api/projetos/${id}/cenas`, { headers: { 'X-Gangoy-Token': TOKEN } })
  return ((await res.json()) as { cenas: Array<Record<string, unknown>> }).cenas
}

describe('episodio-editavel 1.2 — PATCH /cenas/:ordem', () => {
  it('corrige a fala: resposta e listagem trazem o texto novo e a mídia fica intacta', async () => {
    const pasta = path.join(dir, 'cena-1')
    mkdirSync(pasta)
    const audio = path.join(pasta, 'audio.wav')
    writeFileSync(audio, 'x')
    const res = await editar({ texto_fala: 'fala nova' })
    expect(res.status).toBe(200)
    const { cena } = (await res.json()) as { cena: Record<string, unknown> }
    expect(cena.texto_fala).toBe('fala nova')
    expect(cena.ordem).toBe(1)
    const l = await listagem()
    expect(l[0]).toEqual(cena)
    expect(l[1].texto_fala).toBe('fala antiga')
    expect(existsSync(audio)).toBe(true)
  })

  it('falante inexistente: 400 citando falante e cena inalterada', async () => {
    const antes = await listagem()
    const res = await editar({ falante: 'Fulano' })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('falante')
    expect(await listagem()).toEqual(antes)
  })

  it('falante de personagem existente (sem diferenciar caixa) e narrador funcionam', async () => {
    inst.banco
      .prepare('INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, 'Lia', 'v', 's', 1)
    const res = await editar({ falante: ' lia ' })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { cena: { falante: string } }).cena.falante).toBe('Lia')
    const res2 = await editar({ falante: 'narrador' })
    expect(res2.status).toBe(200)
    expect(((await res2.json()) as { cena: { falante: string } }).cena.falante).toBe('narrador')
  })

  it('chave desconhecida: 400', async () => {
    const res = await editar({ foo: 1 })
    expect(res.status).toBe(400)
  })

  it('corpo vazio: 400', async () => {
    expect((await editar({})).status).toBe(400)
  })

  it('duracao_s 13: 400 citando o campo', async () => {
    const res = await editar({ duracao_s: 13 })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('duracao_s')
  })

  it('duracao_s 10 em projeto movimento: 400 citando 3 e 6', async () => {
    inst.banco.prepare("UPDATE projetos SET modo_video = 'movimento' WHERE id = ?").run(id)
    const res = await editar({ duracao_s: 10 })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('entre 3 e 6')
  })

  it('duracao_s 10 em projeto ken_burns: aceito e gravado', async () => {
    const res = await editar({ duracao_s: 10 })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { cena: { duracao_s: number } }).cena.duracao_s).toBe(10)
  })

  it('GET do projeto devolve a faixa de duração', async () => {
    const r = await fetch(`${base}/api/projetos/${id}`, { headers: { 'X-Gangoy-Token': TOKEN } })
    const corpo = (await r.json()) as { duracao_min: number; duracao_max: number }
    expect([corpo.duracao_min, corpo.duracao_max]).toEqual([3, 12])
  })

  it('texto_fala com 601 caracteres: 400 citando o campo', async () => {
    const res = await editar({ texto_fala: 'a'.repeat(601) })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('texto_fala')
  })

  it('texto vazio ou só espaços vira null (e prompt_visual também)', async () => {
    const res = await editar({ texto_fala: '   ', prompt_visual: '' })
    expect(res.status).toBe(200)
    const { cena } = (await res.json()) as { cena: { texto_fala: unknown; prompt_visual: unknown } }
    expect(cena.texto_fala).toBeNull()
    expect(cena.prompt_visual).toBeNull()
  })

  it('atualiza descricao e duracao_s', async () => {
    const res = await editar({ descricao: 'Nova', duracao_s: 6 })
    expect(res.status).toBe(200)
    const { cena } = (await res.json()) as { cena: { descricao: string; duracao_s: number } }
    expect(cena.descricao).toBe('Nova')
    expect(cena.duracao_s).toBe(6)
  })

  it('projeto inexistente: 404', async () => {
    const res = await editar({ texto_fala: 'x' }, 1, 'nao-existe')
    expect(res.status).toBe(404)
  })

  it('cena inexistente: 404', async () => {
    expect((await editar({ texto_fala: 'x' }, 99)).status).toBe(404)
    expect((await editar({ texto_fala: 'x' }, 'abc')).status).toBe(404)
  })

  it('Prompt de movimento editado: grava prompt_movimento_pt e deixa prompt_movimento como estava', async () => {
    inst.banco.prepare('UPDATE cenas SET prompt_movimento = ? WHERE projeto_id = ? AND ordem = 2').run('slow zoom in', id)
    const res = await editar({ prompt_movimento_pt: 'a câmera se aproxima devagar' }, 2)
    expect(res.status).toBe(200)
    const { cena } = (await res.json()) as { cena: Record<string, unknown> }
    expect(cena.prompt_movimento_pt).toBe('a câmera se aproxima devagar')
    expect(cena.prompt_movimento).toBe('slow zoom in')
    const l = await listagem()
    expect(l[1].prompt_movimento_pt).toBe('a câmera se aproxima devagar')
    expect(l[1].prompt_movimento).toBe('slow zoom in')
  })

  it('prompt_visual_pt é gravado e devolvido; editar só um lado deixa o par desatualizado', async () => {
    const res = await editar({ prompt_visual_pt: 'um gato na janela', prompt_visual: 'a cat at the window' })
    expect(res.status).toBe(200)
    const { cena } = (await res.json()) as { cena: { prompt_visual_pt: string; traducao_desatualizada: { visual: boolean } } }
    expect(cena.prompt_visual_pt).toBe('um gato na janela')
    // Marca o par como sincronizado e edita só um lado.
    const { hash_par } = await import('../../../backend/traducao/pares_traducao')
    inst.banco.prepare('UPDATE cenas SET sinc_visual = ? WHERE projeto_id = ? AND ordem = 1').run(hash_par('um gato na janela', 'a cat at the window'), id)
    expect(((await listagem())[0].traducao_desatualizada as { visual: boolean }).visual).toBe(false)
    const res2 = await editar({ prompt_visual_pt: 'um gato grande na janela' })
    const { cena: c2 } = (await res2.json()) as { cena: { traducao_desatualizada: { visual: boolean } } }
    expect(c2.traducao_desatualizada.visual).toBe(true)
  })

  it('prompt_movimento_pt vazio vira null e acima de 200 caracteres dá 400', async () => {
    const res = await editar({ prompt_movimento_pt: '  ', prompt_movimento: '' })
    const { cena } = (await res.json()) as { cena: Record<string, unknown> }
    expect(cena.prompt_movimento_pt).toBeNull()
    expect(cena.prompt_movimento).toBeNull()
    expect((await editar({ prompt_movimento: 'a'.repeat(201) })).status).toBe(400)
    expect((await editar({ prompt_visual_pt: 'a'.repeat(401) })).status).toBe(400)
  })
})
