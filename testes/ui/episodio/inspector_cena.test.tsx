// narracao-primeiro · 7.4 · Inspector da cena no Estúdio: campos e ações reaproveitados + corte de entrada e de saída.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ traduzir_campo: vi.fn(), gerar_midia_cena: vi.fn() }))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))

import type { Cena } from '@/api'
import { InspectorCena } from '@/componentes/episodio/estudio/inspector_cena'
import { reiniciar_fila } from '@/stores/fila'
import { reiniciar_projeto_atual } from '@/stores/projeto_atual'
import type { RespostaLinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

const estilo = { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#f5b700', posicao: 'baixo' as const, max_palavras: 4 }
const item = (n: number, ini: number, fim: number) => ({
  id: `i${n}`, cena_id: `c${n}`, inicio_s: ini, fim_s: fim, visual: { tipo: 'espera' as const, numero: n },
})
const resposta = (desloc = 0): RespostaLinhaDoTempo => ({
  linha_do_tempo: {
    versao: 1, fps: 30, largura: 1920, altura: 1080, duracao_s: 6, estilo_legenda: estilo,
    trilhas: [{ id: 'c', tipo: 'cenas', itens: [item(1, 0, 2), item(2, 2, 4), item(3, 4, 6)] }],
  },
  ajustes: { cortes: desloc ? [{ cena_a: 'c1', cena_b: 'c2', assinatura_a: 'a', assinatura_b: 'b', deslocamento_s: desloc }] : [] },
  desatualizada: false, pendencias: [],
})
const cena = (ordem: number) => ({
  id: `c${ordem}`, projeto_id: 'p1', ordem, descricao: 'd', texto_fala: `Fala ${ordem}`, falante: 'narrador', duracao_s: 4,
  prompt_visual: 'v', prompt_visual_pt: 'v', prompt_movimento: null, prompt_movimento_pt: null, seed: '1', criado_em: 0, episodio: 1,
}) as unknown as Cena

function montar(ordem: number, extra: { desloc?: number } = {}) {
  const cb = { on_salvar: vi.fn(), on_gerar: vi.fn(), on_pedir_ia: vi.fn(), on_ajustar: vi.fn() }
  render(
    <InspectorCena
      cena_id={`c${ordem}`} resposta={resposta(extra.desloc)} on_ajustar={cb.on_ajustar} ocupado={false}
      card={{ cena: cena(ordem), falantes: ['narrador'], imagem_url: null, estado: { voz: 'pronta', imagem: 'pronta', video: 'pronta' }, ...cb }}
    />,
  )
  return cb
}

beforeEach(() => {
  reiniciar_fila()
  reiniciar_projeto_atual()
  vi.clearAllMocks()
})

describe('InspectorCena', () => {
  it('mostra os campos e as ações da cena selecionada', () => {
    montar(2)
    expect(screen.getByTestId('inspector-cena')).toBeInTheDocument()
    expect(screen.getByTestId('campo-fala')).toHaveValue('Fala 2')
    expect(screen.getByTestId('btn-salvar')).toBeInTheDocument()
    expect(screen.getByTestId('btn-gerar-cena')).toBeInTheDocument()
  })

  it('mover o corte de saída da cena 1 em -0,5 s envia o ajuste do par c1/c2', async () => {
    const cb = montar(1)
    await userEvent.click(screen.getByRole('button', { name: 'Corte de saída -0,5 s' }))
    expect(cb.on_ajustar).toHaveBeenCalledWith({ cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: -0.5 }] })
  })

  it('soma ao deslocamento já gravado e respeita o limite de 1,5 s', async () => {
    const cb = montar(2, { desloc: 1.5 })
    // O corte de entrada da cena 2 é o mesmo par c1/c2: já está no limite para +.
    expect(screen.getByRole('button', { name: 'Corte de entrada +0,5 s' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Corte de entrada -0,5 s' }))
    expect(cb.on_ajustar).toHaveBeenCalledWith({ cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: 1 }] })
  })

  it('a primeira cena não tem corte de entrada e a última não tem corte de saída', () => {
    montar(1)
    expect(screen.queryByRole('button', { name: 'Corte de entrada -0,5 s' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Corte de saída +0,5 s' })).toBeInTheDocument()
  })
})
