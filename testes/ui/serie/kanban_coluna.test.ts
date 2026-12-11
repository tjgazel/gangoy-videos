// Kanban do projeto · Coluna de cada episódio e progresso de mídia (função pura).
import { describe, expect, it } from 'vitest'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz } from '@/api'
import { COLUNAS_KANBAN, coluna_do_episodio, progresso_midia } from '@/componentes/serie/kanban'

function ep(extra: Partial<EpisodioApi> = {}): EpisodioApi {
  return {
    numero: 1, titulo: 'E1', resumo: '', cenas: 0, duracao_s: 0, estado: 'pronto', momentos: [],
    concluido: false, memoria: null, final: { existe: false, desatualizado: false }, ...extra,
  }
}
function cena(ordem: number, texto_fala: string | null = 'fala'): Cena {
  return { id: `c${ordem}`, projeto_id: 'p', ordem, descricao: 'desc', texto_fala, falante: null, duracao_s: 3,
    prompt_visual: null, seed: '1', criado_em: 0, episodio: 1 }
}
function render(cenas: Array<Partial<EstadoRender['cenas'][number]> & { ordem: number }>): EstadoRender {
  return {
    alias: 'a', final: { presente: false, caminho: null, tamanho_bytes: null },
    cenas: cenas.map((c) => ({ imagem: false, imagem_atualizada_em: null, video: false, video_url: null,
      imagem_desatualizada: false, video_desatualizado: false, referencias: [], sem_referencia: [], ...c })),
  }
}
function voz(cenas: Array<Partial<EstadoVoz['cenas'][number]> & { ordem: number }>): EstadoVoz {
  return { alias: 'a', cenas: cenas.map((c) => ({ status: null, audio: false, atualizado_em: null, desatualizada: false, ...c })) }
}
const ordens = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

describe('kanban · colunas', () => {
  it('tem as seis colunas na ordem', () => {
    expect(COLUNAS_KANBAN.map((c) => c.titulo)).toEqual(['Planejado', 'Cenas', 'Mídia', 'Vídeo', 'Final', 'Concluído'])
    expect(COLUNAS_KANBAN.map((c) => c.id)).toEqual(['planejado', 'cenas', 'midia', 'video', 'final', 'concluido'])
  })

  it('Coluna pelo estado: 66 cenas com voz e sem imagem -> midia; sem cenas -> planejado', () => {
    const cenas = ordens(66).map((o) => cena(o))
    const r = render(ordens(66).map((o) => ({ ordem: o })))
    const v = voz(ordens(66).map((o) => ({ ordem: o, audio: true })))
    expect(coluna_do_episodio(ep({ cenas: 66 }), cenas, r, v)).toBe('midia')
    expect(coluna_do_episodio(ep({ numero: 2 }), [], r, v)).toBe('planejado')
  })

  it('Escrita das cenas com erro: estado erro sem cenas -> cenas; andamento e job ativo também', () => {
    expect(coluna_do_episodio(ep({ estado: 'erro' }), [], null, null)).toBe('cenas')
    expect(coluna_do_episodio(ep({ estado: 'andamento' }), [], null, null)).toBe('cenas')
    expect(coluna_do_episodio(ep(), [], null, null, true)).toBe('cenas')
  })

  it('Concluído com mídia desatualizada continua concluido', () => {
    const r = render([{ ordem: 1, imagem_desatualizada: true }])
    expect(coluna_do_episodio(ep({ concluido: true }), [cena(1)], r, voz([{ ordem: 1 }]))).toBe('concluido')
  })

  it('voz faltando ou desatualizada, ou imagem desatualizada -> midia', () => {
    const r = render([{ ordem: 1, imagem: true, video: true }])
    expect(coluna_do_episodio(ep(), [cena(1)], r, voz([{ ordem: 1, audio: false }]))).toBe('midia')
    expect(coluna_do_episodio(ep(), [cena(1)], r, voz([{ ordem: 1, audio: true, desatualizada: true }]))).toBe('midia')
    const r2 = render([{ ordem: 1, imagem: true, imagem_desatualizada: true, video: true }])
    expect(coluna_do_episodio(ep(), [cena(1)], r2, voz([{ ordem: 1, audio: true }]))).toBe('midia')
  })

  it('cena sem fala não exige voz', () => {
    const r = render([{ ordem: 1, imagem: true }])
    const sem_fala = { ...cena(1, ''), descricao: '  ' }
    expect(coluna_do_episodio(ep(), [sem_fala], r, voz([{ ordem: 1, audio: false }]))).toBe('video')
  })

  it('vídeo faltando ou desatualizado -> video', () => {
    const v = voz([{ ordem: 1, audio: true }])
    expect(coluna_do_episodio(ep(), [cena(1)], render([{ ordem: 1, imagem: true }]), v)).toBe('video')
    const r = render([{ ordem: 1, imagem: true, video: true, video_desatualizado: true }])
    expect(coluna_do_episodio(ep(), [cena(1)], r, v)).toBe('video')
  })

  it('tudo pronto: final ausente ou desatualizado -> final; em dia mas não concluído -> final', () => {
    const r = render([{ ordem: 1, imagem: true, video: true }])
    const v = voz([{ ordem: 1, audio: true }])
    expect(coluna_do_episodio(ep(), [cena(1)], r, v)).toBe('final')
    expect(coluna_do_episodio(ep({ final: { existe: true, desatualizado: true } }), [cena(1)], r, v)).toBe('final')
    expect(coluna_do_episodio(ep({ final: { existe: true, desatualizado: false } }), [cena(1)], r, v)).toBe('final')
  })
})

describe('kanban · progresso_midia', () => {
  it('conta voz (só cenas com fala, em dia) e imagens (em dia)', () => {
    const cenas = [cena(1), cena(2), cena(3, ''), cena(4)].map((c) => ({ ...c, descricao: c.ordem === 3 ? '' : 'd' }))
    const r = render([{ ordem: 1, imagem: true }, { ordem: 2, imagem: true, imagem_desatualizada: true }, { ordem: 3 }, { ordem: 4 }])
    const v = voz([{ ordem: 1, audio: true }, { ordem: 2, audio: true, desatualizada: true }, { ordem: 3, audio: true }, { ordem: 4 }])
    expect(progresso_midia(cenas, r, v)).toEqual({ voz_prontas: 1, voz_total: 3, imagens_prontas: 1, total: 4 })
  })

  it('sem estados, nada pronto', () => {
    expect(progresso_midia([cena(1)], null, null)).toEqual({ voz_prontas: 0, voz_total: 1, imagens_prontas: 0, total: 1 })
  })
})
