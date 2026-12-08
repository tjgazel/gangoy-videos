// F0 · T-14 · Recursos do dashboard (C-13, lado de dados): uma linha por GPU
// (nome, VRAM total, VRAM livre) + recomendações por classe da matriz da T-8
// (VRAM livre → llm/imagem/movimento). A fonte é injetável: testes e o dev
// usam inventário fake (especificação: C-3/C-4/C-13 usam fake injetável).
import type { Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../banco'
import type { Config } from '../config'
import { gpu_comfyui_configurada, normalizar_gpu_comfyui, normalizar_gpu_voz } from '../modulos/agendador_gpu'
import { ErroOperacional } from '../modulos/erros'
import {
  fonte_sistema,
  perfil_recursos,
  type Cpu,
  type FonteRecursos,
  type Ram,
} from '../modulos/perfil_recursos'
import { sugerir, type SugestaoRecursos } from '../modulos/matriz_sugestoes'
import { RESOLUCOES_LTX, resolucao_ltx } from '../modulos/workflow_movimento'

export interface GpuRecursos {
  nome: string
  vram_total_gb: number
  vram_livre_gb: number
  classes: SugestaoRecursos
}

export interface RecursosApi {
  gpus: GpuRecursos[]
  cpu: Cpu
  ram: Ram
}

// C-13 (dados): perfil por GPU com as classes recomendadas conforme a
// VRAM livre — é o que a tela Dashboard exibe nas linhas e nos chips.
export function dados_recursos(fonte: FonteRecursos = fonte_sistema): RecursosApi {
  const perfil = perfil_recursos(fonte)
  return {
    gpus: perfil.gpus.map((gpu) => ({
      nome: gpu.nome,
      vram_total_gb: gpu.vram_total_gb,
      vram_livre_gb: gpu.vram_livre_gb,
      classes: sugerir(gpu.vram_livre_gb),
    })),
    cpu: perfil.cpu,
    ram: perfil.ram,
  }
}

// movimento-real-comfyui · D13 · Chave da GPU do ComfyUI na tabela `config`.
export const CHAVE_GPU_COMFYUI = 'gpu_comfyui'
// vozes-gratis · 4.4 · Chave da GPU da voz: vazia ou "auto" = automática; "0", "1"… = essa GPU.
export const CHAVE_GPU_VOZ = 'gpu_voz'

export interface OpcoesRecursos {
  banco: DatabaseSync
  config: Pick<Config, 'gpu_comfyui' | 'gpu_comfyui_fixa'>
}

export function registrar_rotas_recursos(
  app: Express,
  fonte: FonteRecursos = fonte_sistema,
  opcoes?: OpcoesRecursos,
): void {
  // GPU efetiva (env > config > "0"); índice que não existe nesta máquina cai para "0".
  const gpu_efetiva = (total_gpus: number): string => {
    if (!opcoes) return '0'
    const salva = obter_config(opcoes.banco, CHAVE_GPU_COMFYUI)
    return normalizar_gpu_comfyui(gpu_comfyui_configurada(opcoes.config, salva), total_gpus)
  }

  app.get('/api/recursos', (_req, res) => {
    const recursos = dados_recursos(fonte)
    res.json({
      recursos,
      gpu_comfyui: gpu_efetiva(recursos.gpus.length),
      gpu_comfyui_fixa: opcoes?.config.gpu_comfyui_fixa ?? false,
      gpu_voz: opcoes ? normalizar_gpu_voz(obter_config(opcoes.banco, CHAVE_GPU_VOZ), recursos.gpus.length) : 'auto',
    })
  })

  if (!opcoes) return
  const { banco, config } = opcoes
  app.put('/api/recursos/gpu-comfyui', (req, res) => {
    if (config.gpu_comfyui_fixa) {
      throw new ErroOperacional(
        'A GPU do ComfyUI está fixada pela variável GANGOY_GPU_COMFYUI.',
        'Remova a variável de ambiente para escolher a GPU pela tela.',
        409,
      )
    }
    const total = dados_recursos(fonte).gpus.length
    const bruto = (req.body as { gpu?: unknown } | undefined)?.gpu
    const gpu = typeof bruto === 'number' ? String(bruto) : bruto
    if (typeof gpu !== 'string' || !/^\d+$/.test(gpu) || Number(gpu) >= total) {
      throw new ErroOperacional(
        'Essa GPU não existe nesta máquina.',
        total > 0 ? `Escolha uma GPU de 0 a ${total - 1}.` : 'Nenhuma GPU foi detectada nesta máquina.',
        400,
      )
    }
    definir_config(banco, CHAVE_GPU_COMFYUI, String(Number(gpu)))
    res.json({ gpu_comfyui: String(Number(gpu)), gpu_comfyui_fixa: false })
  })

  // vozes-gratis · 4.4 · GPU da voz: "auto" ou um índice que existe nesta máquina.
  app.put('/api/recursos/gpu-voz', (req, res) => {
    const total = dados_recursos(fonte).gpus.length
    const bruto = (req.body as { gpu?: unknown } | undefined)?.gpu
    const gpu = typeof bruto === 'number' ? String(bruto) : bruto
    if (gpu === 'auto' || gpu === '') {
      definir_config(banco, CHAVE_GPU_VOZ, 'auto')
      res.json({ gpu_voz: 'auto' })
      return
    }
    if (typeof gpu !== 'string' || !/^\d+$/.test(gpu) || Number(gpu) >= total) {
      throw new ErroOperacional(
        'Essa GPU não existe nesta máquina.',
        total > 0 ? `Escolha "Automática" ou uma GPU de 0 a ${total - 1}.` : 'Nenhuma GPU foi detectada nesta máquina.',
        400,
      )
    }
    definir_config(banco, CHAVE_GPU_VOZ, String(Number(gpu)))
    res.json({ gpu_voz: String(Number(gpu)) })
  })

  // movimento-real-comfyui · Resolução do LTX (chave `movimento_ltx_resolucao` na tabela `config`).
  const CHAVE_RESOLUCAO_LTX = 'movimento_ltx_resolucao'
  const opcoes_ltx = [...RESOLUCOES_LTX]
  app.get('/api/recursos/resolucao-ltx', (_req, res) => {
    const { largura, altura } = resolucao_ltx(obter_config(banco, CHAVE_RESOLUCAO_LTX))
    res.json({ resolucao_ltx: `${largura}x${altura}`, opcoes: opcoes_ltx })
  })
  app.put('/api/recursos/resolucao-ltx', (req, res) => {
    const bruto = (req.body as { resolucao_ltx?: unknown } | undefined)?.resolucao_ltx
    if (typeof bruto !== 'string' || !(RESOLUCOES_LTX as readonly string[]).includes(bruto)) {
      throw new ErroOperacional(
        'Essa resolução não é suportada pelo LTX.',
        'Escolha 832x480, 960x544 ou 1216x704.',
        400,
      )
    }
    definir_config(banco, CHAVE_RESOLUCAO_LTX, bruto)
    res.json({ resolucao_ltx: bruto, opcoes: opcoes_ltx })
  })
}
