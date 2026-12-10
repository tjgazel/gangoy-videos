// narracao-primeiro · 6.4 · Apoio dos testes do job `exportar`: linha do tempo de exemplo, arquivos
// citados nela, renderizador fake e ffmpeg fake (loudnorm em duas passagens + gravação da saída).
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { LinhaDoTempo } from '../../compartilhado/contratos/linha_do_tempo'
import type { ExecutarFfmpeg } from '../../backend/nucleo/executar_ffmpeg'
import type { OpcoesRenderizar } from '../../backend/montagem/renderizador_remotion'

// Duas cenas de 5 s, narração e uma legenda de 4,10 s a 5,35 s (palavras da cena 2).
export function linha_exemplo(prefixo_cena = 'cena'): LinhaDoTempo {
  const c = (n: number) => `${prefixo_cena}_${n}`
  return {
    versao: 1, fps: 30, largura: 1080, altura: 1920, duracao_s: 10,
    estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
    trilhas: [
      {
        id: 'cenas', tipo: 'cenas',
        itens: [1, 2].map((n) => ({
          id: `c${n}`, cena_id: `id-${n}`, inicio_s: (n - 1) * 5, fim_s: n * 5,
          visual: { tipo: 'imagem' as const, arquivo: `${c(n)}/imagem.png`, movimento: 'zoom_in' as const },
        })),
      },
      {
        id: 'narracao', tipo: 'narracao',
        itens: [1, 2].map((n) => ({
          id: `n${n}`, cena_id: `id-${n}`, inicio_s: (n - 1) * 5, fim_s: n * 5, arquivo: `${c(n)}/audio.wav`, volume: 1,
        })),
      },
      {
        id: 'legenda', tipo: 'legenda',
        itens: [{
          id: 'l1', cena_id: 'id-2', inicio_s: 4.1, fim_s: 5.35,
          palavras: [
            { texto: 'Olá,', inicio_s: 4.1, fim_s: 4.6 },
            { texto: 'mundo.', inicio_s: 4.7, fim_s: 5.35 },
          ],
        }],
      },
    ],
  }
}

// Cria na pasta do projeto os arquivos que a linha cita.
export function gravar_arquivos_da_linha(pasta_projeto: string, linha: LinhaDoTempo): void {
  const arquivos: string[] = []
  for (const t of linha.trilhas) {
    if (t.tipo === 'narracao') t.itens.forEach((i) => arquivos.push(i.arquivo))
    if (t.tipo === 'cenas') t.itens.forEach((i) => { if (i.visual.tipo !== 'espera') arquivos.push(i.visual.arquivo) })
  }
  for (const a of arquivos) {
    mkdirSync(path.dirname(path.join(pasta_projeto, a)), { recursive: true })
    writeFileSync(path.join(pasta_projeto, a), 'x')
  }
}

export interface Registro {
  render: OpcoesRenderizar[]
  ffmpeg: string[][]
}

// Renderizador fake: reporta 50% e 100% dos quadros e grava o `saida` (o job o renomeia/normaliza).
export function renderizador_fake(registro: Registro) {
  return async (o: OpcoesRenderizar): Promise<{ quadros: number }> => {
    registro.render.push(o)
    o.aoProgresso?.(150, 300)
    o.aoProgresso?.(300, 300)
    writeFileSync(o.saida, 'MP4_RENDER')
    return { quadros: 300 }
  }
}

// ffmpeg fake: 1ª passagem do loudnorm imprime a medição; a 2ª, a medição com `output_i`; demais gravam a saída.
export function ffmpeg_fake(registro: Registro, lufs = '-14.2'): ExecutarFfmpeg {
  const medida = { input_i: '-20.0', input_tp: '-3.0', input_lra: '4.0', input_thresh: '-30.0', target_offset: '0.5' }
  return async (args, opcoes) => {
    registro.ffmpeg.push(args)
    const filtro = args[args.indexOf('-af') + 1] ?? ''
    if (filtro.includes('loudnorm')) {
      const saida = args[args.length - 1] !== '-' ? { ...medida, output_i: lufs } : medida
      for (const l of JSON.stringify(saida, null, 2).split('\n')) opcoes.ao_stderr_linha?.(l)
    }
    const ultimo = args[args.length - 1]
    if (ultimo !== '-') writeFileSync(ultimo, 'MP4_OU_M4A')
  }
}
