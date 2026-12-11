// pacote-publicacao · 4.3 (D7) · O fundo da capa é gerado no ComfyUI: entra no grupo que escolhe a placa na hora;
// a composição da capa roda sem GPU.
import { describe, expect, it } from 'vitest'
import { NOMES_GRUPO_COMFYUI } from '../../../backend/fila/agendador_gpu'

describe('grupo ComfyUI e jobs da capa', () => {
  it('render_capa está no grupo ComfyUI; compor_capa não', () => {
    expect(NOMES_GRUPO_COMFYUI.has('render_capa')).toBe(true)
    expect(NOMES_GRUPO_COMFYUI.has('compor_capa')).toBe(false)
  })
})
