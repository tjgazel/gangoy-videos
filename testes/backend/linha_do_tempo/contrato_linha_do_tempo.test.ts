// narracao-primeiro · 2.1 · Contrato Zod da linha do tempo (versão, trilhas e respostas da API).
import { describe, expect, it } from 'vitest'
import {
  esquema_ajustes_linha_do_tempo,
  esquema_linha_do_tempo,
  esquema_patch_linha_do_tempo,
  esquema_resposta_linha_do_tempo,
  type LinhaDoTempo,
} from '../../../compartilhado/contratos'

const estilo = {
  fonte: 'Inter',
  cor_texto: '#ffffff',
  cor_destaque: '#ffd400',
  posicao: 'baixo' as const,
  max_palavras: 4,
}

function exemplo(): LinhaDoTempo {
  return {
    versao: 1,
    fps: 30,
    largura: 1920,
    altura: 1080,
    duracao_s: 5.8,
    estilo_legenda: estilo,
    trilhas: [
      {
        id: 'narracao',
        tipo: 'narracao',
        itens: [
          { id: 'fala-c1', cena_id: 'c1', inicio_s: 0, fim_s: 2, arquivo: 'cenas/1/audio.wav', volume: 1 },
          { id: 'fala-c2', cena_id: 'c2', inicio_s: 2.4, fim_s: 5.4, arquivo: 'cenas/2/audio.wav', volume: 1 },
        ],
      },
      {
        id: 'cenas',
        tipo: 'cenas',
        itens: [
          {
            id: 'cena-c1',
            cena_id: 'c1',
            inicio_s: 0,
            fim_s: 2.4,
            visual: { tipo: 'imagem', arquivo: 'cenas/1/imagem.png', movimento: 'zoom_in' },
          },
          {
            id: 'cena-c2',
            cena_id: 'c2',
            inicio_s: 2.4,
            fim_s: 5.8,
            visual: { tipo: 'video', arquivo: 'cenas/2/video.mp4', congelar_final: true },
          },
          { id: 'cena-c3', cena_id: 'c3', inicio_s: 5.8, fim_s: 5.8, visual: { tipo: 'espera', numero: 3 } },
        ],
      },
      {
        id: 'legenda',
        tipo: 'legenda',
        itens: [
          {
            id: 'leg-1',
            cena_id: 'c1',
            inicio_s: 0,
            fim_s: 1.2,
            palavras: [
              { texto: 'A', inicio_s: 0, fim_s: 0.2 },
              { texto: 'guerra', inicio_s: 0.2, fim_s: 1.2 },
            ],
          },
        ],
      },
    ],
  }
}

function mensagens(r: { success: boolean; error?: { issues: { message: string }[] } }): string {
  return r.success ? '' : (r.error?.issues.map((i) => i.message).join(' | ') ?? '')
}

describe('contrato da linha do tempo', () => {
  it('aceita o exemplo válido com as 3 trilhas', () => {
    expect(esquema_linha_do_tempo.safeParse(exemplo()).success).toBe(true)
  })

  it('recusa versao 2 com mensagem em pt-BR citando a versão', () => {
    const r = esquema_linha_do_tempo.safeParse({ ...exemplo(), versao: 2 })
    expect(r.success).toBe(false)
    expect(mensagens(r)).toMatch(/versão 2 não é suportada/i)
  })

  it('recusa trilha musica na versão 1 citando o tipo de trilha', () => {
    const l = { ...exemplo(), trilhas: [{ id: 'm', tipo: 'musica', itens: [] }] }
    const r = esquema_linha_do_tempo.safeParse(l)
    expect(r.success).toBe(false)
    expect(mensagens(r)).toMatch(/tipo de trilha/i)
  })

  it('recusa visual desconhecido e tempo invertido', () => {
    const l = exemplo()
    ;(l.trilhas[1].itens[0] as { visual: unknown }).visual = { tipo: 'gif' }
    expect(esquema_linha_do_tempo.safeParse(l).success).toBe(false)
    const m = exemplo()
    m.trilhas[0].itens[0].fim_s = -1
    expect(esquema_linha_do_tempo.safeParse(m).success).toBe(false)
  })

  it('valida ajustes de corte (±1,5 s) e o PATCH', () => {
    const corte = { cena_a: 'c1', cena_b: 'c2', assinatura_a: 'x', assinatura_b: 'y', deslocamento_s: -0.7 }
    expect(esquema_ajustes_linha_do_tempo.safeParse({ cortes: [corte] }).success).toBe(true)
    expect(esquema_ajustes_linha_do_tempo.safeParse({ cortes: [{ ...corte, deslocamento_s: 3 }] }).success).toBe(false)
    expect(
      esquema_patch_linha_do_tempo.safeParse({ cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: 0.5 }] }).success,
    ).toBe(true)
    expect(esquema_patch_linha_do_tempo.safeParse({ cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: 3 }] }).success).toBe(false)
    expect(esquema_patch_linha_do_tempo.safeParse({ estilo_legenda: { max_palavras: 3 } }).success).toBe(true)
  })

  it('valida a resposta do GET com desatualizada e pendências', () => {
    const r = {
      linha_do_tempo: exemplo(),
      ajustes: { cortes: [] },
      desatualizada: false,
      pendencias: [{ cena_id: 'c2', numero: 2, motivo: 'Cena 2 sem tempo por palavra.' }],
    }
    expect(esquema_resposta_linha_do_tempo.safeParse(r).success).toBe(true)
    expect(esquema_resposta_linha_do_tempo.safeParse({ ...r, desatualizada: 'sim' }).success).toBe(false)
  })
})
