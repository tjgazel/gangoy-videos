// F0 · T-14 · Recursos do dashboard (C-13, lado de dados): uma linha por GPU
// (nome, VRAM total, VRAM livre) + recomendações por classe da matriz da T-8
// (VRAM livre → llm/imagem/movimento). A fonte é injetável: testes e o dev
// usam inventário fake (especificação: C-3/C-4/C-13 usam fake injetável).
import type { Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../nucleo/banco'
import type { Config } from '../nucleo/config'
import { gpus_comfyui_efetivas, normalizar_gpu_voz, porta_da_placa, validar_gpus_comfyui } from '../fila/agendador_gpu'
import { medias_por_placa } from '../fila/tempo_estimado'
import {
  encerrar_porta_comfyui,
  estado_instancias,
  type Encerrador,
  type EstadoInstancia,
} from '../comfyui/processo_comfyui'
import {
  ligar_placas_comfyui,
  porta_comfyui_da_placa,
  type ProbesAutoLigarComfyUI,
} from '../comfyui/servico_comfyui'
import { ErroOperacional } from '../nucleo/erros'
import {
  fonte_sistema,
  perfil_recursos,
  type Cpu,
  type FonteRecursos,
  type Ram,
} from './perfil_recursos'
import { sugerir, type SugestaoRecursos } from './matriz_sugestoes'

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

// kits-e-motores · 3.1 (D6) · Chave das placas do ComfyUI na tabela `config` (JSON, ex.: ["0","1"]).
export const CHAVE_GPUS_COMFYUI = 'gpus_comfyui'
// vozes-gratis · 4.4 · Chave da GPU da voz: vazia ou "auto" = automática; "0", "1"… = essa GPU.
export const CHAVE_GPU_VOZ = 'gpu_voz'

// kits-e-motores · 3.7 · Linha de `GET /api/recursos/placas` (dado da tela Sistema).
export interface PlacaRecursos {
  indice: string
  nome: string
  vram_total_gb: number
  // O ComfyUI roda nela (está na lista efetiva).
  comfyui: boolean
  // 8188 + índice da placa (3.8); null fora da lista.
  porta: number | null
  estado: EstadoInstancia
  // Média própria dos últimos jobs concluídos naquela placa (ms); null sem histórico nela.
  tempo_medio_ms: { render_imagem: number | null; render_movimento: number | null }
}

export interface OpcoesRecursos {
  banco: DatabaseSync
  config: Pick<Config, 'gpu_comfyui' | 'gpu_comfyui_fixa'>
  // kits-e-motores · 3.8 (D6) · Instâncias do ComfyUI mexidas pelo PUT das placas (reais no boot,
  // falsas nos testes). Sem isso, o PUT só grava a lista.
  comfyui?: {
    probes: () => ProbesAutoLigarComfyUI
    encerrador?: Encerrador
    tempo_limite_ms?: number
  }
}

export function registrar_rotas_recursos(
  app: Express,
  fonte: FonteRecursos = fonte_sistema,
  opcoes?: OpcoesRecursos,
): void {
  // Placas efetivas (env > config válida > padrão por VRAM), ver `gpus_comfyui_efetivas`.
  const placas_efetivas = (gpus: RecursosApi['gpus']): string[] =>
    opcoes ? gpus_comfyui_efetivas(opcoes.config, obter_config(opcoes.banco, CHAVE_GPUS_COMFYUI), gpus) : ['0']

  app.get('/api/recursos', (_req, res) => {
    const recursos = dados_recursos(fonte)
    res.json({
      recursos,
      gpus_comfyui: placas_efetivas(recursos.gpus),
      gpus_comfyui_fixa: opcoes?.config.gpu_comfyui_fixa ?? false,
      gpu_voz: opcoes ? normalizar_gpu_voz(obter_config(opcoes.banco, CHAVE_GPU_VOZ), recursos.gpus.length) : 'auto',
    })
  })

  if (!opcoes) return
  const { banco, config } = opcoes
  // kits-e-motores · 3.1 (D6) · Corpo `{ gpus: string[] }`: índices existentes, sem repetição, ao menos um.
  // 3.8 (D6): sobe ou encerra só a instância da placa que entrou ou saiu da lista. Encerrar vale só
  // para a instância que o app lançou (PID registrado); a de fora fica. O encerramento é aguardado;
  // a subida segue em segundo plano (estado `iniciando` → `ativo`/`erro`, visto em GET /placas).
  app.put('/api/recursos/gpus-comfyui', async (req, res) => {
    if (config.gpu_comfyui_fixa) {
      throw new ErroOperacional(
        'A placa do ComfyUI está fixada pela variável GANGOY_GPU_COMFYUI.',
        'Remova a variável de ambiente para escolher as placas pela tela.',
        409,
      )
    }
    const total = dados_recursos(fonte).gpus.length
    const gpus = validar_gpus_comfyui((req.body as { gpus?: unknown } | undefined)?.gpus, total)
    if (!gpus) {
      throw new ErroOperacional(
        'Essa lista de placas não vale nesta máquina.',
        total > 0
          ? `Escolha ao menos uma placa, sem repetir, entre 0 e ${total - 1}.`
          : 'Nenhuma GPU foi detectada nesta máquina.',
        400,
      )
    }
    const antes = placas_efetivas(dados_recursos(fonte).gpus)
    definir_config(banco, CHAVE_GPUS_COMFYUI, JSON.stringify(gpus))
    if (opcoes.comfyui) {
      const { probes, encerrador, tempo_limite_ms } = opcoes.comfyui
      for (const placa of antes.filter((p) => !gpus.includes(p))) {
        await encerrar_porta_comfyui(porta_comfyui_da_placa(placa), encerrador)
      }
      const novas = gpus.filter((p) => !antes.includes(p))
      if (novas.length > 0) {
        void ligar_placas_comfyui(novas, probes(), { tempo_limite_ms }).catch((e: unknown) => {
          console.error(`[api] Falha ao subir o ComfyUI das placas ${novas.join(', ')}: ${e instanceof Error ? e.message : String(e)}`)
        })
      }
    }
    res.json({ gpus_comfyui: gpus, gpus_comfyui_fixa: false })
  })

  // kits-e-motores · 3.7 · Uma linha por GPU do perfil: placa, porta, estado da instância e médias.
  // A média é só da própria placa (sem o fallback de outras placas usado na escolha da placa).
  app.get('/api/recursos/placas', (_req, res) => {
    const gpus = dados_recursos(fonte).gpus
    const lista = placas_efetivas(gpus)
    const estados = new Map(estado_instancias().map((e) => [e.porta, e.estado] as const))
    const nomes = ['render_imagem', 'render_movimento'] as const
    const placas: PlacaRecursos[] = gpus.map((gpu, i) => {
      const indice = String(i)
      const porta = porta_da_placa(indice, lista)
      const medias = medias_por_placa(banco, nomes, [indice])[indice]
      return {
        indice,
        nome: gpu.nome,
        vram_total_gb: gpu.vram_total_gb,
        comfyui: porta !== null,
        porta,
        estado: porta === null ? 'parado' : (estados.get(porta) ?? 'parado'),
        tempo_medio_ms: { render_imagem: medias.render_imagem ?? null, render_movimento: medias.render_movimento ?? null },
      }
    })
    res.json({ placas })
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
}
