// F3 · T-3.1 · CRUD com voz (spec projetos "Modo de voz por projeto" +
// spec personagens "Voz na criação" e "Atualização da voz do personagem"):
// defaults de voz na criação, PUT do projeto com modo_voz/voz_narrador,
// rejeição citando o campo (400), voz na criação do personagem (ou nula),
// troca de voz via PUT (200 + GET), e 404 em pt-BR nos casos de inexistência.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'
import { criar_canal, editar_canal } from '../../../backend/canais/canais'
import { criar_projeto as criar_projeto_modulo, obter_projeto } from '../../../backend/projetos/projetos'
import { VOZES_PADRAO, type VozPadrao } from '../../../compartilhado/contratos/vozes_padrao'

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let projeto_id: string
let ana_id: string

// Corpo completo de projeto (todos os campos do contrato) para PUTs.
function corpo_projeto_completo(extra: Record<string, unknown> = {}) {
  return {
    titulo: 'Video com voz',
    descricao: 'Descrição de teste',
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 5,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    ...extra,
  }
}

function json_headers() {
  return { 'Content-Type': 'application/json' }
}

async function criar_projeto(corpo: unknown): Promise<string> {
  const resp = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: json_headers(),
    body: JSON.stringify({ ...(corpo as object), canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(resp.status).toBe(201)
  const dados = (await resp.json()) as { projeto: { id: string } }
  return dados.projeto.id
}

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-voz-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0, fonte_sistema)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
})

describe('F3 T-3.1 — CRUD com voz (HTTP)', () => {
  it('projeto_novo_com_defaults_de_voz: corpo mínimo → 201 com modo_voz/voz_narrador padrão', async () => {
    const id = await criar_projeto({ titulo: 'Minimo de teste' })
    const resp = await fetch(`${base}/api/projetos/${id}`)
    expect(resp.status).toBe(200)
    const { projeto } = (await resp.json()) as { projeto: Record<string, unknown> }
    expect(projeto.modo_voz).toBe('narrado')
    // vozes-padrao · 2.2: o narrador de projeto novo é a narradora padrão do VoxCPM2.
    expect(projeto.voz_narrador).toBe('voxcpm/padrao-narrador_f')
    // vozes-ampliadas · 3.3 · a resposta traz o idioma do canal
    expect(projeto.canal_idioma).toBe('pt')
  })

  it('modo_pessoa_personagens_via_PUT: modo_voz personagens + pm_alex persistem (PUT e GET)', async () => {
    const id = await criar_projeto(corpo_projeto_completo())
    const resp = await fetch(`${base}/api/projetos/${id}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify(corpo_projeto_completo({ modo_voz: 'personagens', voz_narrador: 'pm_alex' })),
    })
    expect(resp.status).toBe(200)
    const { projeto } = (await resp.json()) as { projeto: Record<string, unknown> }
    expect(projeto.modo_voz).toBe('personagens')
    expect(projeto.voz_narrador).toBe('pm_alex')

    const ler = await fetch(`${base}/api/projetos/${id}`)
    expect(ler.status).toBe(200)
    const { projeto: do_banco } = (await ler.json()) as { projeto: Record<string, unknown> }
    expect(do_banco.modo_voz).toBe('personagens')
    expect(do_banco.voz_narrador).toBe('pm_alex')
  })

  it('modo_invalido_rejeitado_citando_campo: modo_voz "xyz" → 400 com problemas no campo', async () => {
    const id = await criar_projeto(corpo_projeto_completo())
    const resp = await fetch(`${base}/api/projetos/${id}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify(corpo_projeto_completo({ modo_voz: 'xyz' })),
    })
    expect(resp.status).toBe(400)
    const corpo = (await resp.json()) as { erro: string; problemas: Array<{ campo: string }> }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.problemas.some((p) => p.campo === 'modo_voz')).toBe(true)
  })

  it('voz_na_criacao com voz já usada no projeto (narrador ou outro personagem) → 409', async () => {
    const pid = await criar_projeto(corpo_projeto_completo())
    const criar = (nome: string, voz: string) => fetch(`${base}/api/projetos/${pid}/personagens`, {
      method: 'POST',
      headers: json_headers(),
      body: JSON.stringify({ nome, descricao_visual: 'x', voz }),
    })
    const do_narrador = await criar('Ana', 'pf_dora')
    expect(do_narrador.status).toBe(409)
    expect(((await do_narrador.json()) as { erro: string }).erro).toContain('narrador')
    expect((await criar('Bia', 'pf_bia')).status).toBe(201)
    const repetida = await criar('Cris', 'pf_bia')
    expect(repetida.status).toBe(409)
    expect(((await repetida.json()) as { erro: string }).erro).toContain('Bia')
  })

  it('voz_na_criacao: personagem com voz → 201 traz a voz; sem campo → voz nula', async () => {
    projeto_id = await criar_projeto(corpo_projeto_completo())
    const ana = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
      method: 'POST',
      headers: json_headers(),
      body: JSON.stringify({ nome: 'Ana', descricao_visual: 'loira', voz: 'pf_ana' }),
    })
    expect(ana.status).toBe(201)
    const ana_dados = (await ana.json()) as { personagem: { id: string; voz: string | null } }
    expect(ana_dados.personagem.voz).toBe('pf_ana')
    ana_id = ana_dados.personagem.id

    const bruno = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
      method: 'POST',
      headers: json_headers(),
      body: JSON.stringify({ nome: 'Bruno', descricao_visual: 'moreno' }),
    })
    expect(bruno.status).toBe(201)
    const bruno_dados = (await bruno.json()) as { personagem: { voz: string | null } }
    expect(bruno_dados.personagem.voz).toBeNull()
  })

  it('trocar_voz: PUT para pm_santa → 200 com a nova voz; GET a devolve', async () => {
    const resp = await fetch(`${base}/api/projetos/${projeto_id}/personagens/${ana_id}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify({ voz: 'pm_santa' }),
    })
    expect(resp.status).toBe(200)
    const { personagem } = (await resp.json()) as { personagem: { voz: string } }
    expect(personagem.voz).toBe('pm_santa')

    const ler = await fetch(`${base}/api/projetos/${projeto_id}/personagens/${ana_id}`)
    expect(ler.status).toBe(200)
    const { personagem: do_banco } = (await ler.json()) as { personagem: { voz: string } }
    expect(do_banco.voz).toBe('pm_santa')
  })

  it('voz_vazia_rejeitada: voz vazia → 400 em pt-BR citando o campo "voz"', async () => {
    const resp = await fetch(`${base}/api/projetos/${projeto_id}/personagens/${ana_id}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify({ voz: '' }),
    })
    expect(resp.status).toBe(400)
    const corpo = (await resp.json()) as { erro: string; problemas: Array<{ campo: string; mensagem: string }> }
    expect(corpo.erro).toBeTruthy()
    const do_campo = corpo.problemas.find((p) => p.campo === 'voz')
    expect(do_campo).toBeTruthy()
    expect(do_campo?.mensagem).toBeTruthy()
  })

  it('projeto_inexistente_404: projeto fake → 404 com erro em pt-BR', async () => {
    const resp = await fetch(`${base}/api/projetos/nao-existe/personagens/xyz`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify({ voz: 'pm_alex' }),
    })
    expect(resp.status).toBe(404)
    const corpo = (await resp.json()) as { erro: string }
    expect(typeof corpo.erro).toBe('string')
    expect(corpo.erro.length).toBeGreaterThan(0)
  })

  it('personagem_inexistente_404: id fake em projeto válido → 404 em pt-BR', async () => {
    const resp = await fetch(`${base}/api/projetos/${projeto_id}/personagens/id-fake`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify({ voz: 'pm_alex' }),
    })
    expect(resp.status).toBe(404)
    const corpo = (await resp.json()) as { erro: string }
    expect(typeof corpo.erro).toBe('string')
    expect(corpo.erro.length).toBeGreaterThan(0)
  })
})

// voz-exclusiva-personagem · 2.1 · Trocar o narrador para a voz de um personagem do projeto é recusado.
describe('voz-exclusiva-personagem 2.1 — troca do narrador', () => {
  it('narrador para a voz de um personagem do projeto → 409 citando o personagem; narrador não muda', async () => {
    const pid = await criar_projeto(corpo_projeto_completo({ voz_narrador: 'voxcpm/narra' }))
    const res_c = await fetch(`${base}/api/projetos/${pid}/personagens`, {
      method: 'POST',
      headers: json_headers(),
      body: JSON.stringify({ nome: 'Caio', descricao_visual: 'x', voz: 'voxcpm/voz-caio' }),
    })
    expect(res_c.status).toBe(201)
    const resp = await fetch(`${base}/api/projetos/${pid}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify(corpo_projeto_completo({ voz_narrador: 'voxcpm/voz-caio' })),
    })
    expect(resp.status).toBe(409)
    expect(((await resp.json()) as { erro: string }).erro).toBe('A voz já é de Caio neste projeto.')
    const ler = (await (await fetch(`${base}/api/projetos/${pid}`)).json()) as { projeto: { voz_narrador: string } }
    expect(ler.projeto.voz_narrador).toBe('voxcpm/narra')
  })

  it('narrador para a voz de um personagem de outro projeto → aceito', async () => {
    const p1 = await criar_projeto(corpo_projeto_completo({ voz_narrador: 'voxcpm/narra' }))
    await fetch(`${base}/api/projetos/${p1}/personagens`, {
      method: 'POST',
      headers: json_headers(),
      body: JSON.stringify({ nome: 'Duda', descricao_visual: 'x', voz: 'voxcpm/voz-duda' }),
    })
    const p2 = await criar_projeto(corpo_projeto_completo({ voz_narrador: 'voxcpm/narra' }))
    const resp = await fetch(`${base}/api/projetos/${p2}`, {
      method: 'PUT',
      headers: json_headers(),
      body: JSON.stringify(corpo_projeto_completo({ voz_narrador: 'voxcpm/voz-duda' })),
    })
    expect(resp.status).toBe(200)
  })
})

// vozes-ampliadas · 3.3 · Narrador padrão pelo idioma do canal (lista injetada: a real ganha as `en` na 5.2).
describe('vozes-ampliadas 3.3 — narrador padrão por idioma do canal', () => {
  const narrador_en: VozPadrao = {
    chave: 'en_narrador_f', nome: 'Narrator', tipo: 'desenhada', idioma: 'en', papel: 'narrador',
    genero: 'feminino', faixa_etaria: 'adulto', semente: 1, descricao: 'A calm American woman, documentary narrator',
  }
  const lista = [...VOZES_PADRAO, narrador_en]
  const dados = { titulo: 'Serie narradora', descricao: '', resolucao: '720p' as const, duracao_cena_s: 5, num_cenas: 5, modo_voz: 'narrado' as const }

  it('canal pt: narradora padrão pt; canal en: narradora padrão en; ambos devolvem canal_idioma', () => {
    const banco = inst!.banco
    const pt = criar_canal(banco, { nome: 'Canal PT 33', idioma: 'pt' })
    const en = criar_canal(banco, { nome: 'Canal EN 33', idioma: 'en' })
    const a = criar_projeto_modulo(banco, { ...dados, canal_id: pt.id }, undefined, lista)
    const b = criar_projeto_modulo(banco, { ...dados, titulo: 'Serie narradora en', canal_id: en.id }, undefined, lista)
    expect(a.voz_narrador).toBe('voxcpm/padrao-narrador_f')
    expect(a.canal_idioma).toBe('pt')
    expect(b.voz_narrador).toBe('voxcpm/padrao-en_narrador_f')
    expect(b.canal_idioma).toBe('en')
  })

  it('voz do narrador informada não é trocada pelo padrão', () => {
    const banco = inst!.banco
    const en = criar_canal(banco, { nome: 'Canal EN 33b', idioma: 'en' })
    const p = criar_projeto_modulo(banco, { ...dados, titulo: 'Serie voz propria', voz_narrador: 'voxcpm/abc', canal_id: en.id }, undefined, lista)
    expect(p.voz_narrador).toBe('voxcpm/abc')
  })

  it('canal trocado de pt para en: narrador e personagens ficam com as mesmas vozes', () => {
    const banco = inst!.banco
    const canal = criar_canal(banco, { nome: 'Canal troca 33', idioma: 'pt' })
    const p = criar_projeto_modulo(banco, { ...dados, titulo: 'Serie troca', canal_id: canal.id }, undefined, lista)
    banco.prepare(`INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, voz, criado_em) VALUES ('p-troca', ?, 'Ana', 'x', 's', 'voxcpm/padrao-adulto_f1', 1)`).run(p.id)
    editar_canal(banco, canal.id, { idioma: 'en' })
    const depois = obter_projeto(banco, p.id)!
    expect(depois.canal_idioma).toBe('en')
    expect(depois.voz_narrador).toBe('voxcpm/padrao-narrador_f')
    const ana = banco.prepare("SELECT voz FROM personagens WHERE id = 'p-troca'").get() as { voz: string }
    expect(ana.voz).toBe('voxcpm/padrao-adulto_f1')
  })
})
