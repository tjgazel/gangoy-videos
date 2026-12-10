import { describe, expect, it } from 'vitest'
import { corpo_projeto } from '@/corpo_projeto'
import { esquema_projeto } from '../../../backend/projetos/esquema_projeto'

const projeto = {
  id: 'p1', titulo: 'Lenda', descricao: 'd', modelo: 'qwen', estilo: null, resolucao: '720p', duracao_cena_s: 5,
  num_cenas: 3, modo_voz: 'narrado', voz_narrador: 'vox:narradora', checkpoint: 'sdxl.safetensors', modo_video: 'ken_burns',
  modelo_movimento: 'ltx', fallback_ken_burns: true, max_min_episodio: 5, modo_documento: 'resumo', nivel_resumo: 'equilibrado',
  visual: 'desenho_2d', canal_id: 'c1', criado_em: 1, documento_nome: 'b.pdf',
}

describe('corpo_projeto', () => {
  it('monta o corpo completo do PUT, aceito pelo esquema estrito, com a mudança por cima', () => {
    const corpo = corpo_projeto(projeto as never, { nivel_resumo: 'essencial' })
    expect(esquema_projeto.safeParse(corpo).success).toBe(true)
    expect(corpo).toMatchObject({ titulo: 'Lenda', modelo: 'qwen', nivel_resumo: 'essencial', modo_documento: 'resumo', max_min_episodio: 5 })
    expect(corpo).not.toHaveProperty('canal_id')
  })
})
