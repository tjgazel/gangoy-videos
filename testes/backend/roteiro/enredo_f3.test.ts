// F3 · T-3.2 · Enredo com fala (spec enredo-cenas):
//  - montar_prompt_f3: prompt pede "texto_fala" + "falante"; com personagens
//    lista os nomes como opções; sem personagens instrui usar "narrador"
//  - cena_com_fala (spec "Cena com fala"): projeto COM personagens + Ollama fake
//    com texto_fala/falante válidos → GET /cenas traz os dois campos
//  - falante_inexistente (spec "Falante inexistente", projetos-e-cast): falante "Zé"
//    fora do cast → o job conclui e cria o personagem com origem 'modelo'
//  - sem_personagens_somente_narrador: projeto SEM personagens + falantes só
//    "narrador" → sucesso
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { montar_prompt } from '../../../backend/roteiro/enredo'
import type { Personagem } from '../../../backend/personagens/personagens'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { definir_config } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
// episodios-e-documento · 4.4 · espera a cadeia do enredo (plano + episódios).
import { gerar_enredo_e_aguardar_cadeia as gerar_enredo_e_aguardar, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

// ── Ollama fake ─────────────────────────────────────────────────────────────
// modelo-ze    → falante "Zé" (nem "narrador" nem personagem) → rejeitado
// modelo-narrado → todas as falas do "narrador" (válido sem personagens)
// demais       → falantes válidos: "Ana" (personagem) + "narrador"
function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404)
        res.end()
        return
      }
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        let modelo = ''
        try { modelo = (JSON.parse(body).model as string) ?? '' } catch { /* ignora parse fail */ }

        const resposta =
          modelo === 'modelo-ze'
            ? {
                ok: true,
                enredo: 'Enredo com falante inexistente.',
                cenas: [
                  { ordem: 1, descricao: 'Cena com falante que não existe', texto_fala: 'Alô, quem fala?', falante: 'Zé', prompt_visual: 'a quiet scene', duracao_s: 5 },
                  { ordem: 2, descricao: 'Segunda cena do enredo', texto_fala: 'Vamos continuar.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
                ],
              }
            : modelo === 'modelo-narrado'
              ? {
                  ok: true,
                  enredo: 'Enredo narrado sem personagens.',
                  cenas: [
                    { ordem: 1, descricao: 'Cena narrada 1', texto_fala: 'Era uma vez...', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
                    { ordem: 2, descricao: 'Cena narrada 2', texto_fala: 'E viveram felizes.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
                  ],
              }
              : {
                  ok: true,
                  enredo: 'Enredo F3: Ana encontra o mapa e parte em aventura.',
                  cenas: [
                    { ordem: 1, descricao: 'Ana encontra o mapa no jardim', texto_fala: 'Encontrei o mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
                    { ordem: 2, descricao: 'Ana parte em direção ao castelo', texto_fala: 'É hora de partir.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
                  ],
                }

        res.writeHead(200, { 'Content-Type': 'application/json' })
        // episodios-e-documento · 4.4 · enredo em cadeia: plano (1 episódio) e depois as cenas.
        res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, resposta)) } }))
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let ollama_fake: { server: Server; url: string } | null

beforeAll(async () => {
  ollama_fake = await criar_ollama_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-enredo-'))
  inst = criar_servidor(
    path.join(dir_app, 'gangoy.sqlite'),
    0,
    fonte_sistema,
    ollama_fake.url,
    undefined,
    undefined,
    {}, // sem VoxCPM2 real nos testes
  )
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  void inst?.parar()
  ollama_fake?.server.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
})

// ── Helpers ──────────────────────────────────────────────────────────────────
async function criar_projeto(modelo: string, titulo = 'Projeto F3'): Promise<string> {
  // modelo-padrao · o modelo do sistema (e não o do projeto) é o que o Ollama fake recebe.
  definir_config(inst!.banco, 'ollama_modelo', modelo)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, num_cenas: 2, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status, `criar_projeto → ${res.status}`).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string } }
  return projeto.id
}

async function criar_personagem(projeto_id: string, nome: string): Promise<void> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, descricao_visual: 'personagem de teste F3' }),
  })
  expect(res.status, `criar_personagem "${nome}" → ${res.status}`).toBe(201)
}

// ── Funções puras (sem HTTP, sem banco) ─────────────────────────────────────

describe('F3 T-3.2 — montar_prompt pede fala (spec enredo-cenas)', () => {
  const projeto = {
    titulo: 'Meu Filme F3',
    descricao: 'Uma aventura mágica',
    num_cenas: 2,
  }
  const personagens: Personagem[] = [
    { id: '1', projeto_id: 'p1', nome: 'Ana', descricao_visual: 'Garota ruiva de óculos', seed: 'x'.repeat(64), voz: null, genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem: 'usuario', criado_em: 0, descricao_visual_en: null, traducao_desatualizada: false, referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false } },
    { id: '2', projeto_id: 'p1', nome: 'Bruno', descricao_visual: 'Menino com mochila', seed: 'y'.repeat(64), voz: null, genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem: 'usuario', criado_em: 0, descricao_visual_en: null, traducao_desatualizada: false, referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false } },
  ]

  it('com_personagens: prompt pede "texto_fala" + "falante" e lista os nomes como opções', () => {
    const prompt = montar_prompt(projeto, personagens)
    expect(prompt).toContain('"texto_fala"')
    expect(prompt).toContain('"falante"')
    // "narrador" ou nome exato de um personagem do projeto
    expect(prompt).toContain('"narrador" ou um dos personagens do projeto (Ana, Bruno)')
  })

  it('sem_personagens: prompt pede "texto_fala" + "falante" e instrui usar "narrador"', () => {
    const prompt = montar_prompt(projeto, [])
    expect(prompt).toContain('"texto_fala"')
    expect(prompt).toContain('"falante"')
    expect(prompt).toContain('"narrador" ou um personagem novo')
  })
})

// ── Fluxo via API + Ollama fake ──────────────────────────────────────────────

describe('F3 T-3.2 — spec enredo-cenas (via API + Ollama fake)', () => {
  it('cena_com_fala: projeto COM personagens + falantes válidos → GET /cenas traz texto_fala e falante', async () => {
    const projeto_id = await criar_projeto('modelo-fala-ok')
    await criar_personagem(projeto_id, 'Ana')

    // projetos-e-cast · D-7 · A rota enfileira (202); o helper espera o job e lê o banco.
    const gerado = await gerar_enredo_e_aguardar(inst!, projeto_id)
    expect(gerado.job.status).toBe('concluido')
    const corpo = gerado as {
      enredo: string
      cenas: Array<{ ordem: number; texto_fala: string | null; falante: string | null }>
    }
    expect(corpo.enredo.length).toBeGreaterThan(0)
    expect(corpo.cenas).toHaveLength(2)
    // happy path com a mistura "narrador" + personagem existente (regra F3 coberta)
    expect(corpo.cenas[0].falante).toBe('Ana')
    expect(corpo.cenas[1].falante).toBe('narrador')
    for (const cena of corpo.cenas) {
      expect(cena.texto_fala, 'texto_fala deve ser string não vazia').toBeTruthy()
      expect(cena.falante, 'falante deve ser string não vazia').toBeTruthy()
    }

    // Spec "Cena com fala": GET /cenas traz os dois campos
    const res_cenas = await fetch(`${base}/api/projetos/${projeto_id}/cenas`)
    expect(res_cenas.status).toBe(200)
    const corpo_cenas = (await res_cenas.json()) as {
      cenas: Array<{ ordem: number; texto_fala: string | null; falante: string | null }>
    }
    expect(corpo_cenas.cenas).toHaveLength(2)
    expect(corpo_cenas.cenas.map((c) => c.ordem)).toEqual([1, 2])
    expect(corpo_cenas.cenas[0].texto_fala).toBe('Encontrei o mapa!')
    expect(corpo_cenas.cenas[0].falante).toBe('Ana')
    expect(corpo_cenas.cenas[1].falante).toBe('narrador')
  })

  it('falante_inexistente: fake com falante "Zé" → job conclui e cria o personagem "Zé" com origem modelo (antes: erro)', async () => {
    const projeto_id = await criar_projeto('modelo-ze')
    await criar_personagem(projeto_id, 'Ana')

    // projetos-e-cast · D-7 · A rota enfileira (202); espera o job concluir.
    expect((await gerar_enredo_e_aguardar(inst!, projeto_id)).job.status, 'falante fora do cast → concluido').toBe('concluido')

    const res_pers = await fetch(`${base}/api/projetos/${projeto_id}/personagens`)
    const { personagens } = (await res_pers.json()) as {
      personagens: Array<{ nome: string; origem: string; descricao_visual: string }>
    }
    const ze = personagens.find((p) => p.nome === 'Zé')
    expect(ze, 'personagem "Zé" criado').toBeTruthy()
    expect(ze!.origem).toBe('modelo')
    expect(ze!.descricao_visual).toBe('')

    const res_cenas = await fetch(`${base}/api/projetos/${projeto_id}/cenas`)
    const { cenas } = (await res_cenas.json()) as { cenas: Array<{ falante: string | null }> }
    expect(cenas[0].falante).toBe('Zé')
  })

  it('sem_personagens_somente_narrador: projeto SEM personagens + falantes só "narrador" → sucesso', async () => {
    const projeto_id = await criar_projeto('modelo-narrado')

    // projetos-e-cast · D-7 · A rota enfileira (202); o helper espera o job e lê o banco.
    const gerado = await gerar_enredo_e_aguardar(inst!, projeto_id)
    expect(gerado.job.status).toBe('concluido')
    const corpo = gerado as {
      cenas: Array<{ texto_fala: string | null; falante: string | null }>
    }
    expect(corpo.cenas).toHaveLength(2)
    for (const cena of corpo.cenas) {
      expect(cena.falante).toBe('narrador')
      expect(cena.texto_fala).toBeTruthy()
    }
  })
})
