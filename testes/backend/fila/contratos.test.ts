// F0 · T-13 · Contratos zod dos jobs (C-11): JSON inválido para o
// esquema de saída → rejeição com o caminho claro do campo; válido → aceita.
// A forma é o troco entre o app (Node) e o Python embutido e só o zod valida
// (D-1); o exemplo de entrada é o do F2 (imagem → vídeo).
import { describe, expect, it } from 'vitest'
import {
  codigos_falha,
  saida_job_esquema,
  validar_saida_job,
} from '../backend/contratos/esquema_saida_job'
import { validar_entrada_imagem } from '../backend/contratos/esquema_entrada_imagem'
import type { ResultadoValidacao } from '../backend/contratos/validar'

// Campos citados nos problemas de uma rejeição (vazio quando validou).
function campos(r: ResultadoValidacao<unknown>): string[] {
  return r.valido ? [] : r.problemas.map((p) => p.campo)
}

describe('F0 T-13 · saída de job (C-11)', () => {
  it('saida_job_valida_eh_aceita: sucesso com o vídeo; falha estruturada (C-8)', () => {
    const sucesso = validar_saida_job({
      ok: true,
      saida: 'D:\\GangoyVideosWorkspace\\vid\\final.mp4',
      duracao_ms: 1234,
    })
    expect(sucesso.valido).toBe(true)
    if (sucesso.valido) {
      expect(sucesso.valor).toEqual({
        ok: true,
        saida: 'D:\\GangoyVideosWorkspace\\vid\\final.mp4',
        duracao_ms: 1234,
      })
    }

    const falha = validar_saida_job({
      ok: false,
      erro: { codigo: 'gpu_sem_memoria', mensagem: 'VRAM esgotada ao decodificar', sugestao: 'Libere memória na GPU' },
    })
    expect(falha.valido).toBe(true)
    if (falha.valido) {
      expect(falha.valor.ok).toBe(false)
      if (!falha.valor.ok) expect(falha.valor.erro.sugestao).toBe('Libere memória na GPU')
    }
  })

  it('saida_job_invalida_gera_erro_com_caminho: campo ausente/tipo errado cita o campo', () => {
    // Campo ausente (duracao_ms).
    const ausente = validar_saida_job({ ok: true, saida: 'x.mp4' })
    expect(ausente.valido).toBe(false)
    expect(campos(ausente)).toContain('duracao_ms')

    // Tipos errados em dois campos → ambos citados no caminho.
    const tipo_errado = validar_saida_job({ ok: true, saida: 42, duracao_ms: 'dezena' })
    expect(tipo_errado.valido).toBe(false)
    expect(campos(tipo_errado)).toEqual(expect.arrayContaining(['saida', 'duracao_ms']))

    // Discriminador inválido → caminho 'ok' (não "falhou, sem mais").
    const discriminador_ruim = validar_saida_job({ ok: 'sim' })
    expect(discriminador_ruim.valido).toBe(false)
    expect(campos(discriminador_ruim)).toContain('ok')

    // Chave desconhecida → rejeitada (objeto exato, D-1); o problema cita a chave.
    const chave_sobra = validar_saida_job({ ok: true, saida: 'x.mp4', duracao_ms: 1, extra: true })
    expect(chave_sobra.valido).toBe(false)
    if (!chave_sobra.valido) {
      expect(chave_sobra.problemas.map((p) => `${p.campo}: ${p.mensagem}`).join(' ')).toContain('extra')
    }
  })

  it('falha sem sugestao → rejeitada citando erro.sugestao (estrutura do C-8)', () => {
    const r = validar_saida_job({
      ok: false,
      erro: { codigo: 'gpu_sem_memoria', mensagem: 'VRAM esgotada' },
    })
    expect(r.valido).toBe(false)
    expect(campos(r)).toContain('erro.sugestao')

    // Código fora do vocabulário também é rejeito (caminho erro.codigo).
    const codigo_ruim = validar_saida_job({
      ok: false,
      erro: { codigo: 'catastrofe', mensagem: 'm', sugestao: 's' },
    })
    expect(codigo_ruim.valido).toBe(false)
    expect(campos(codigo_ruim)).toContain('erro.codigo')
  })
})

describe('F0 T-13 · exemplo de entrada do F2 (imagem → vídeo)', () => {
  it('entrada_imagem_valida_e_invalida: aceita a forma certa, rejeita citando o campo', () => {
    const ok = validar_entrada_imagem({
      job_id: 'job-001',
      imagem: 'D:\\GangoyVideosWorkspace\\img\\entrada.png',
      saida: 'D:\\GangoyVideosWorkspace\\vid\\saida.mp4',
      duracao_s: 8,
    })
    expect(ok.valido).toBe(true)

    const ruim = validar_entrada_imagem({
      job_id: 'job-001',
      imagem: '',
      saida: 'saida.mp4',
      duracao_s: -1,
    })
    expect(ruim.valido).toBe(false)
    expect(campos(ruim)).toEqual(expect.arrayContaining(['imagem', 'duracao_s']))
  })

  it('codigos_falha: vocabulário fechado, sem repetidos', () => {
    expect(codigos_falha).toEqual(['gpu_sem_memoria', 'ferramenta_ausente', 'processo_caiu', 'invalido'])
    expect(new Set(codigos_falha).size).toBe(codigos_falha.length)
  })

  it('saida_job_esquema: exporta um esquema zod com safeParse', () => {
    expect(typeof saida_job_esquema.safeParse).toBe('function')
  })
})
