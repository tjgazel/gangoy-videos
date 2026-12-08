// F3 · T-4 · Kokoro-TTS no painel de ferramentas (spec voz-tts +
// ferramentas-ollama — "Kokoro-TTS no painel"):
//  - verificar_kokoro_ausente: sem pacote/pesos → estado "ausente" com
//    orientação em pt-BR (botão "Instalar");
//  - instalar_kokoro_idempotente: 1ª vez instala (pip + pesos), 2ª vez é
//    no-op (zero chamadas novas) e o estado segue "ok";
//  - falha de instalação (pip OU pesos) → estado "ausente" (spec F3 manda
//    "ausente", NUNCA "falha") com o texto do erro em pt-BR;
//  - função pura instalar_kokoro: deps ok → { ok:true }; deps com erro →
//    { ok:false, erro } não vazio.
// Tudo com fakes: nada de pip real, rede real nem binário.
import { describe, expect, it } from 'vitest'
import {
  instalar_ferramenta,
  verificar_ferramenta,
  type ProbesFerramentas,
} from '../backend/modulos/ferramentas'
import {
  instalar_kokoro,
  type DepsInstalarKokoro,
} from '../backend/modulos/instalar_kokoro'

// Probes com o estado do Kokoro mutável (o fake de baixar_pesos o altera,
// simulando o efeito real da instalação).
function probes_kokoro(presente: boolean): ProbesFerramentas {
  return {
    ffmpeg_binario: () => null,
    ollama_version: async () => null,
    python_binario: () => null,
    comfyui_saude: async () => false,
    comfyui_repo_presente: async () => false, // T-2 · sem efeito nos testes do Kokoro
    comfyui_deps_ok: async () => false, // T-2 · sem efeito nos testes do Kokoro
    kokoro_presente: async () => presente,
    // ativar-cuda-gpu · T-3.1: o torch CUDA não tem efeito nos testes do Kokoro.
    comfyui_torch_cuda: async () => false,
  }
}

const deps_ok: DepsInstalarKokoro = {
  pip_instalar: async () => {},
  baixar_pesos: async () => {},
}

describe('F3 T-4 — Kokoro-TTS no painel de ferramentas', () => {
  it('verificar_kokoro_ausente: estado "ausente" com orientação em pt-BR', async () => {
    const resultado = await verificar_ferramenta(probes_kokoro(false), 'kokoro')
    expect(resultado, 'Kokoro deve aparecer no painel').not.toBeNull()
    expect(resultado?.estado).toBe('ausente')
    expect(resultado?.mensagem.length).toBeGreaterThan(15)
    expect(resultado?.mensagem).toContain('Kokoro')
    expect(resultado?.mensagem).toContain('Instalar')
  })

  it('verificar_kokoro_presente: pacote + pesos → estado "ok"', async () => {
    const resultado = await verificar_ferramenta(probes_kokoro(true), 'kokoro')
    expect(resultado?.estado).toBe('ok')
    expect(resultado?.mensagem).toContain('Kokoro')
  })

  it('instalar_kokoro_idempotente: 1ª instala (pip + pesos); 2ª é no-op', async () => {
    // Estado mutável: baixar_pesos "instala" e vira o probe para presente.
    let presente = false
    const chamadas: string[] = []
    const deps: DepsInstalarKokoro = {
      pip_instalar: async () => { chamadas.push('pip') },
      baixar_pesos: async () => { chamadas.push('pesos'); presente = true },
    }
    const probes: ProbesFerramentas = {
      ...probes_kokoro(false),
      kokoro_presente: async () => presente,
    }

    const primeira = await instalar_ferramenta(probes, 'kokoro', deps)
    expect(primeira?.estado).toBe('ok')
    expect(primeira?.mensagem).toContain('Kokoro')
    expect(chamadas).toEqual(['pip', 'pesos'])

    // Segunda vez: presente → no-op, nenhuma chamada nova às deps.
    const segunda = await instalar_ferramenta(probes, 'kokoro', deps)
    expect(segunda?.estado).toBe('ok')
    expect(chamadas).toEqual(['pip', 'pesos'])
  })

  it('instalar_kokoro_falha_pesos: baixar_pesos lança → "ausente" com o erro em pt-BR', async () => {
    const deps: DepsInstalarKokoro = {
      pip_instalar: async () => {},
      baixar_pesos: async () => { throw new Error('sem rede no download dos pesos') },
    }
    const resultado = await instalar_ferramenta(probes_kokoro(false), 'kokoro', deps)
    expect(resultado?.estado).toBe('ausente') // spec F3: NUNCA "falha"
    expect(resultado?.mensagem).toContain('sem rede no download dos pesos')
    expect(resultado?.mensagem.length).toBeGreaterThan(15)
  })

  it('instalar_kokoro_falha_pip: pip_instalar lança → "ausente" com o erro em pt-BR', async () => {
    const deps: DepsInstalarKokoro = {
      pip_instalar: async () => { throw new Error('pip recusou a instalação (sem permissão)') },
      baixar_pesos: async () => {},
    }
    const resultado = await instalar_ferramenta(probes_kokoro(false), 'kokoro', deps)
    expect(resultado?.estado).toBe('ausente')
    expect(resultado?.mensagem).toContain('pip recusou a instalação')
    expect(resultado?.mensagem).toContain('Kokoro')
  })

  it('instalar_kokoro direto: deps ok → { ok:true }; deps com erro → { ok:false, erro } não vazio', async () => {
    const ok = await instalar_kokoro(deps_ok)
    expect(ok).toEqual({ ok: true })

    const com_erro = await instalar_kokoro({
      pip_instalar: async () => { throw new Error('falha de rede no pip') },
      baixar_pesos: async () => {},
    })
    expect(com_erro.ok).toBe(false)
    if (!com_erro.ok) {
      expect(com_erro.erro.length).toBeGreaterThan(0)
      expect(com_erro.erro).toContain('falha de rede no pip')
    }
  })
})
