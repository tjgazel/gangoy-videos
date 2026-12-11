import { describe, expect, it } from 'vitest'
import { corpo_projeto } from '@/corpo_projeto'
import { esquema_projeto } from '../../../backend/projetos/esquema_projeto'
import { formato_da_serie_teste } from '../../apoio/formato_padrao'

const projeto = {
  id: 'p1', titulo: 'Lenda', descricao: 'd', resolucao: '720p', duracao_cena_s: 5,
  num_cenas: 3, modo_voz: 'narrado', voz_narrador: 'vox:narradora', modo_video: 'ken_burns',
  modelo_movimento: 'wan', fallback_ken_burns: true, formato: formato_da_serie_teste(5), formato_origem_id: 'pronto:ficcao', modo_documento: 'resumo', nivel_resumo: 'equilibrado',
  visual: 'desenho_2d', canal_id: 'c1', criado_em: 1, documento_nome: 'b.pdf',
}

describe('corpo_projeto', () => {
  it('monta o corpo completo do PUT, aceito pelo esquema estrito, com a mudança por cima', () => {
    const corpo = corpo_projeto(projeto as never, { nivel_resumo: 'essencial' })
    expect(esquema_projeto.safeParse(corpo).success).toBe(true)
    expect(corpo).toMatchObject({ titulo: 'Lenda', nivel_resumo: 'essencial', modo_documento: 'resumo' })
    expect(corpo).not.toHaveProperty('max_min_episodio')
    expect(corpo).not.toHaveProperty('formato')
    expect(corpo).not.toHaveProperty('canal_id')
    expect(corpo).not.toHaveProperty('modelo')
  })
})
