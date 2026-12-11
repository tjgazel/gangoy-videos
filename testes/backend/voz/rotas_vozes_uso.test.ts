// episodio-editavel · 2.3 · GET /api/projetos/:id/vozes/uso (vozes por dono e episódios com áudio).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { definir_config } from '../../../backend/nucleo/banco'
import { CHAVE_CAMINHO } from '../../../backend/sistema/workspace'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let dir: string
let ws: string
let inst: InstanciaServidor
let base: string
let id: string
let alias: string
let lia_id: string

interface ItemVoz {
  dono: string
  nome: string
  voz: string
  episodios_com_audio: number[]
  vozes_do_audio: string[]
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vozuso-'))
  ws = path.join(dir, 'workspace')
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  definir_config(inst.banco, CHAVE_CAMINHO, ws)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Vozes', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  const projeto = ((await res.json()) as { projeto: { id: string; alias: string } }).projeto
  id = projeto.id
  alias = projeto.alias
  inst.banco.prepare("UPDATE projetos SET modo_voz = 'personagens', voz_narrador = 'pf_dora' WHERE id = ?").run(id)

  lia_id = randomUUID()
  inst.banco
    .prepare('INSERT INTO personagens (id, projeto_id, nome, descricao_visual, voz, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(lia_id, id, 'Lia', 'v', 'pf_bella', 's', 1)
  inst.banco
    .prepare('INSERT INTO personagens (id, projeto_id, nome, descricao_visual, voz, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), id, 'Bruno', 'v', 'pm_alex', 's', 2)

  cena(1, 1, 'Lia', 'Oi')
  cena(2, 2, 'Lia', 'Tchau')
  cena(3, 1, 'narrador', 'Era uma vez')
  cena(4, 2, 'Fulano', 'Sem personagem')
  audio(1)
  audio(3)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function cena(ordem: number, episodio: number, falante: string, texto: string): void {
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), id, ordem, `Cena ${ordem}`, 'visual', texto, falante, 4, 1, 1, episodio)
}

function audio(ordem: number): void {
  const pasta = pasta_cena(ws, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'audio.wav'), 'x')
}

function listar_vozes(proj = id): Promise<Response> {
  return fetch(`${base}/api/projetos/${proj}/vozes/uso`, { headers: { 'X-Gangoy-Token': TOKEN } })
}

describe('episodio-editavel 2.3 — GET /vozes/uso', () => {
  it('modo personagens: narrador e personagem que fala, com episódios que têm áudio', async () => {
    const res = await listar_vozes()
    expect(res.status).toBe(200)
    const { vozes } = (await res.json()) as { vozes: ItemVoz[] }
    expect(vozes).toEqual([
      { dono: 'narrador', nome: 'Narrador', voz: 'pf_dora', episodios_com_audio: [1], vozes_do_audio: [] },
      { dono: lia_id, nome: 'Lia', voz: 'pf_bella', episodios_com_audio: [1], vozes_do_audio: [] },
    ])
  })

  it('modo narrado: só o narrador, com todos os episódios que têm áudio', async () => {
    inst.banco.prepare("UPDATE projetos SET modo_voz = 'narrado' WHERE id = ?").run(id)
    audio(2)
    audio(4)
    const { vozes } = (await (await listar_vozes()).json()) as { vozes: ItemVoz[] }
    expect(vozes).toEqual([{ dono: 'narrador', nome: 'Narrador', voz: 'pf_dora', episodios_com_audio: [1, 2], vozes_do_audio: [] }])
  })

  it('personagem sem fala em cena nenhuma não aparece na lista', async () => {
    const { vozes } = (await (await listar_vozes()).json()) as { vozes: ItemVoz[] }
    expect(vozes.some((v) => v.nome === 'Bruno')).toBe(false)
  })

  it('vozes_do_audio: vozes distintas gravadas nas cenas do dono que têm audio.wav', async () => {
    const gravar = (ordem: number, voz: string): void => {
      inst.banco.prepare('UPDATE cenas SET voz_audio = ? WHERE projeto_id = ? AND ordem = ?').run(voz, id, ordem)
    }
    gravar(1, 'pf_bella')
    gravar(2, 'pf_sara') // sem audio.wav: ignorada
    gravar(3, 'pf_dora')
    const { vozes } = (await (await listar_vozes()).json()) as { vozes: ItemVoz[] }
    expect(vozes.find((v) => v.dono === 'narrador')?.vozes_do_audio).toEqual(['pf_dora'])
    expect(vozes.find((v) => v.dono === lia_id)?.vozes_do_audio).toEqual(['pf_bella'])
  })

  it('projeto inexistente: 404', async () => {
    expect((await listar_vozes('nao-existe')).status).toBe(404)
  })
})
