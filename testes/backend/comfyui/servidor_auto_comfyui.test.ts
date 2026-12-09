// auto-abrir-comfyui · T-3.1 (D-1, D-5): hook de auto-início no boot do backend.
//  - fake_definitiva: auto_iniciar_comfyui com fakes → o servidor sobe e
//    iniciar_processo é chamado exatamente 1x, com '--cache-none' nos args (D-6);
//  - falso: auto_iniciar_comfyui: false → o hook não roda (espia não é tocada).
// Padrão do projeto (servidor_porta.test.ts): servidor real em porta efêmera,
// banco em diretório temporário, sem mock de fetch.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { iniciar_servidor } from '../../../backend/nucleo/servidor'
import type { ProbesAutoLigarComfyUI } from '../../../backend/comfyui/servico_comfyui'

let dir_temp: string

beforeAll(() => {
  // Banco em diretório temporário: o teste não pode poluir o workspace real.
  dir_temp = mkdtempSync(path.join(tmpdir(), 'gangoy-auto-comfyui-'))
})

afterAll(() => {
  try {
    rmSync(dir_temp, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

// Espera real (sem fake timers): o hook é fire-and-forget (D-1), então o
// teste consulta a condição em polling curto até o timeout.
async function ate(condicao: () => boolean, timeout_ms = 2000): Promise<void> {
  const inicio = Date.now()
  while (!condicao()) {
    if (Date.now() - inicio > timeout_ms) {
      throw new Error('timeout: o hook de auto-início não chegou à condição esperada')
    }
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

// Fake terminante (D-5): saude() é false até o spawn e vira true quando
// iniciar_processo é chamado (simula o ComfyUI respondendo logo após subir);
// repo/deps ok; GPU utilizável em 720p; aguardar_ms resolve imediato.
function fake_probe(): { probes: ProbesAutoLigarComfyUI; iniciacoes: string[][] } {
  const iniciacoes: string[][] = []
  let saude_ativa = false
  return {
    iniciacoes,
    probes: {
      saude: async () => saude_ativa,
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '720p',
      iniciar_processo: (args) => {
        iniciacoes.push(args)
        saude_ativa = true
      },
      aguardar_ms: async () => {
        /* resolve imediato */
      },
    },
  }
}

describe('auto-abrir-comfyui — auto-início no boot (D-1)', () => {
  it('fake_definitiva: sobe a API e chama iniciar_processo 1x com --cache-none', async () => {
    const { probes, iniciacoes } = fake_probe()
    const inst = await iniciar_servidor({
      porta: 0,
      caminho_banco: path.join(dir_temp, 'fake.sqlite'),
      auto_iniciar_comfyui: probes,
    })
    expect(inst.porta).toBeGreaterThan(0)
    // O hook roda depois do listen, sem bloquear o boot (D-1): dá tempo real.
    await ate(() => iniciacoes.length > 0)
    // O spawn é exatamente uma chamada, com a flag que desliga o cache (D-6).
    expect(iniciacoes.length).toBe(1)
    expect(iniciacoes[0]).toContain('--cache-none')
    await inst.parar()
  })

  it('falso: auto_iniciar_comfyui: false → o hook não roda', async () => {
    // Espia com contador: NÃO é passada (false tem precedência). Se o hook
    // rodasse tocando nela, o contador sairia de 0.
    const { iniciacoes } = fake_probe()
    const inst = await iniciar_servidor({
      porta: 0,
      caminho_banco: path.join(dir_temp, 'falso.sqlite'),
      auto_iniciar_comfyui: false,
    })
    expect(inst.porta).toBeGreaterThan(0)
    // ~300 ms reais para o hook ter chance de rodar (se fosse rodar).
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(iniciacoes.length).toBe(0)
    await inst.parar()
  })
})
