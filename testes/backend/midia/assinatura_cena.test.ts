// episodio-editavel · 1.3 · Assinaturas de voz/imagem/vídeo (funções puras e leituras do banco).
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { criar_personagem } from '../../../backend/personagens/personagens'
import {
  assinatura_imagem,
  assinatura_imagem_atual,
  assinatura_video,
  assinatura_video_atual,
  gravar_assinatura_video,
  assinatura_voz,
  assinatura_voz_atual,
} from '../../../backend/midia/assinatura_cena'
import { canal_semente } from '../../apoio/canal_semente'

let dir: string
let banco: DatabaseSync

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-assin-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
})

describe('assinaturas puras', () => {
  it('voz: estável, 64 hex e muda com qualquer entrada', () => {
    const a = assinatura_voz('Olá', 'pf_dora')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(assinatura_voz('Olá', 'pf_dora')).toBe(a)
    expect(assinatura_voz('Oi', 'pf_dora')).not.toBe(a)
    expect(assinatura_voz('Olá', 'pm_alex')).not.toBe(a)
  })

  it('imagem: estável e muda com qualquer entrada', () => {
    const base = { positivo: 'p', negativo: 'n', seed: 1 }
    const a = assinatura_imagem(base)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(assinatura_imagem({ ...base })).toBe(a)
    expect(assinatura_imagem({ ...base, positivo: 'q' })).not.toBe(a)
    expect(assinatura_imagem({ ...base, negativo: 'm' })).not.toBe(a)
    expect(assinatura_imagem({ ...base, seed: 2 })).not.toBe(a)
  })

  // referencias-visuais · 4.2 (D9) · motor e referências entram na assinatura da imagem.
  it('imagem: a regra anterior (só prompt e seed) dá outra assinatura; referências e a ordem delas entram', () => {
    const base = { positivo: 'p', negativo: 'n', seed: 1 }
    const anterior = createHash('sha256').update(JSON.stringify(['p', 'n', '1'])).digest('hex')
    expect(assinatura_imagem(base)).not.toBe(anterior)
    const a = { assinatura: 'sa', aprovada_em: 1 }
    const b = { assinatura: 'sb', aprovada_em: 2 }
    expect(assinatura_imagem({ ...base, referencias: [] })).toBe(assinatura_imagem(base))
    const com_a = assinatura_imagem({ ...base, referencias: [a] })
    expect(com_a).not.toBe(assinatura_imagem(base))
    expect(assinatura_imagem({ ...base, referencias: [a, b] })).not.toBe(assinatura_imagem({ ...base, referencias: [b, a] }))
    expect(assinatura_imagem({ ...base, referencias: [{ ...a, aprovada_em: 9 }] })).not.toBe(com_a)
    expect(assinatura_imagem({ ...base, referencias: [{ ...a, assinatura: 'outra' }] })).not.toBe(com_a)
  })

  // kits-e-motores · 4.8 · a imagem sai sempre do FLUX.2 klein: checkpoint e LoRA não entram na assinatura.
  it('imagem: não depende de checkpoint nem de LoRA', () => {
    const base = { positivo: 'p', negativo: 'n', seed: 1 }
    const com_pesos = { ...base, checkpoint: 'd.safetensors', lora: 'x.safetensors' } as typeof base
    expect(assinatura_imagem(com_pesos)).toBe(assinatura_imagem(base))
  })

  it('vídeo: estável e muda com qualquer entrada', () => {
    const base = { assinatura_imagem: 'abc' as string | null, duracao_s: 4, modo_video: 'movimento', modelo_movimento: 'm1' }
    const a = assinatura_video(base)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(assinatura_video({ ...base })).toBe(a)
    expect(assinatura_video({ ...base, assinatura_imagem: 'abd' })).not.toBe(a)
    expect(assinatura_video({ ...base, assinatura_imagem: null })).not.toBe(a)
    expect(assinatura_video({ ...base, duracao_s: 5 })).not.toBe(a)
    expect(assinatura_video({ ...base, modo_video: 'ken_burns' })).not.toBe(a)
    expect(assinatura_video({ ...base, modelo_movimento: 'm2' })).not.toBe(a)
  })
})

function montar_projeto() {
  return criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste',
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 1,
    modo_voz: 'personagens',
    voz_narrador: 'pf_dora',
  })
}

function inserir_cena(projeto_id: string, ordem: number, texto_fala: string | null, falante: string | null, presentes: string[] | null) {
  banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, presentes, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`c-${projeto_id}-${ordem}`, projeto_id, ordem, 'Cena', texto_fala, falante, presentes ? JSON.stringify(presentes) : null, 'a'.repeat(16), Date.now())
}

describe('assinaturas atuais (banco)', () => {
  it('voz: muda com texto_fala e com a voz do falante; null sem fala', () => {
    const projeto = montar_projeto()
    const ana = criar_personagem(banco, projeto.id, { nome: 'Ana', descricao_visual: 'ruiva', voz: 'pf_ana' })
    inserir_cena(projeto.id, 1, 'Olá, mundo!', 'Ana', null)
    const a = assinatura_voz_atual(banco, projeto, 1)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(assinatura_voz_atual(banco, projeto, 1)).toBe(a)

    banco.prepare('UPDATE cenas SET texto_fala = ? WHERE projeto_id = ? AND ordem = ?').run('Tchau!', projeto.id, 1)
    const b = assinatura_voz_atual(banco, projeto, 1)
    expect(b).not.toBe(a)

    banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?').run('pm_alex', ana.id)
    expect(assinatura_voz_atual(banco, projeto, 1)).not.toBe(b)

    banco.prepare("UPDATE cenas SET texto_fala = '', descricao = '' WHERE projeto_id = ? AND ordem = ?").run(projeto.id, 1)
    expect(assinatura_voz_atual(banco, projeto, 1)).toBeNull()
  })

  it('voz: personagem sem voz não lança e dá uma assinatura própria de "sem voz"', () => {
    const projeto = montar_projeto()
    const rui = criar_personagem(banco, projeto.id, { nome: 'Rui', descricao_visual: 'barba', voz: 'voxcpm/pm_alex' })
    inserir_cena(projeto.id, 1, 'Olá!', 'Rui', null)
    const com_voz = assinatura_voz_atual(banco, projeto, 1)
    banco.prepare('UPDATE personagens SET voz = NULL WHERE id = ?').run(rui.id)
    const sem_voz = assinatura_voz_atual(banco, projeto, 1)
    expect(sem_voz).toBe(assinatura_voz('Olá!', ''))
    expect(sem_voz).not.toBe(com_voz)
    // Nem cai na voz do narrador.
    expect(sem_voz).not.toBe(assinatura_voz('Olá!', projeto.voz_narrador))
  })

  it('imagem: muda com a ficha de personagem presente e não com a de ausente', () => {
    const projeto = montar_projeto()
    const ana = criar_personagem(banco, projeto.id, { nome: 'Ana', descricao_visual: 'ruiva' })
    const beto = criar_personagem(banco, projeto.id, { nome: 'Beto', descricao_visual: 'alto' })
    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('red hair', ana.id)
    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('tall', beto.id)
    inserir_cena(projeto.id, 1, 'Fala', 'Ana', ['Ana'])
    const a = assinatura_imagem_atual(banco, projeto, 1)
    expect(a).toMatch(/^[0-9a-f]{64}$/)

    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('very tall', beto.id)
    expect(assinatura_imagem_atual(banco, projeto, 1)).toBe(a)

    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('blonde hair', ana.id)
    expect(assinatura_imagem_atual(banco, projeto, 1)).not.toBe(a)
  })
})

describe('Movimento editado desatualiza o vídeo', () => {
  it('prompt_movimento entra na assinatura do vídeo só no modo movimento; _pt não entra', () => {
    const projeto = { ...montar_projeto(), modo_video: 'movimento' as const, modelo_movimento: 'wan' as const }
    inserir_cena(projeto.id, 1, 'Fala', null, null)
    const ws = path.join(dir, 'ws')
    const atual = () => assinatura_video_atual(banco, projeto, 1, ws)
    const set = (campo: string, v: string | null) =>
      banco.prepare(`UPDATE cenas SET ${campo} = ? WHERE projeto_id = ? AND ordem = ?`).run(v, projeto.id, 1)
    const entrada = { duracao_s: projeto.duracao_cena_s, modo_video: 'movimento', modelo_movimento: 'wan' }

    const sem_movimento = atual()
    // fórmula antiga (sem prompt_movimento): assinaturas já gravadas continuam válidas
    expect(sem_movimento).toBe(assinatura_video({ assinatura_imagem: null, ...entrada }))

    gravar_assinatura_video(banco, projeto.id, 1, entrada)
    const gravada = (banco.prepare('SELECT assinatura_video AS a FROM cenas WHERE projeto_id = ? AND ordem = ?').get(projeto.id, 1) as { a: string }).a
    expect(gravada).toBe(sem_movimento)
    const imagem = assinatura_imagem_atual(banco, projeto, 1)

    set('prompt_movimento', 'the girl turns her head, slow camera push-in')
    const editada = atual()
    expect(editada).not.toBe(gravada)
    expect(assinatura_imagem_atual(banco, projeto, 1)).toBe(imagem)

    set('prompt_movimento_pt', 'a menina vira a cabeça')
    expect(atual()).toBe(editada)

    set('prompt_movimento', '   ')
    expect(atual()).toBe(gravada)

    // Ken Burns não muda com o movimento
    set('prompt_movimento', 'outro movimento')
    const kb = { ...projeto, modo_video: 'ken_burns' as const }
    const a_kb = assinatura_video_atual(banco, kb, 1, ws)
    set('prompt_movimento', null)
    expect(assinatura_video_atual(banco, kb, 1, ws)).toBe(a_kb)
  })
})
