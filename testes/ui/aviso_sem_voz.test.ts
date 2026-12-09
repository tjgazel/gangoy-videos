// Aviso "falta voz" (voz-exclusiva-personagem 5.1): no modo "personagens", lista quem está sem voz
// e leva à aba Personagens; some no modo "narrado" e quando todos têm voz.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'
import AvisoSemVoz from '../../frontend/src/componentes/projeto/aviso_sem_voz.vue'

const personagens = [
  { id: 'a', nome: 'Rui', tipo: 'personagem', voz: null },
  { id: 'b', nome: 'Ana', tipo: 'personagem', voz: 'v_ana' },
  { id: 'c', nome: 'Bia', tipo: 'personagem', voz: '  ' },
]

async function montar_aviso(modo_voz: 'narrado' | 'personagens', lista = personagens) {
  const w = montar(AvisoSemVoz)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', modo_voz } as never
  store.personagens = lista as never
  await flushPromises()
  return w
}

describe('aviso_sem_voz', () => {
  it('lista os personagens sem voz no modo personagens', async () => {
    const w = await montar_aviso('personagens')
    const aviso = w.find('[data-testid="aviso-sem-voz"]')
    expect(aviso.exists()).toBe(true)
    expect(aviso.text()).toContain(
      'Falta voz para: Rui, Bia. Áudio e vídeo ficam bloqueados até cada personagem ter uma voz própria.',
    )
    expect(aviso.text()).not.toContain('Ana')
  })

  it('some no modo narrado', async () => {
    const w = await montar_aviso('narrado')
    expect(w.find('[data-testid="aviso-sem-voz"]').exists()).toBe(false)
  })

  it('some quando todos têm voz', async () => {
    const w = await montar_aviso('personagens', [{ id: 'b', nome: 'Ana', tipo: 'personagem', voz: 'v_ana' }])
    expect(w.find('[data-testid="aviso-sem-voz"]').exists()).toBe(false)
  })

  it('"Escolher vozes" leva à aba Personagens', async () => {
    const w = await montar_aviso('personagens')
    const push = vi.spyOn(w.vm.$router, 'push').mockResolvedValue(undefined)
    await w.find('[data-testid="btn-ir-vozes"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/projetos/p1/personagens')
  })
})
