// movimento-real-comfyui · 4.2 · D7 · Argumentos do ffmpeg que convertem o clipe `.webm` do
// ComfyUI em `video.mp4` na resolução do projeto. Puro (a execução fica no job).

export const FPS_CONVERSAO = 24

export interface OpcoesConversao {
  entrada: string
  saida: string
  duracao_s: number
  fator: number      // > 1 estica o clipe (D8); 1 não mexe no tempo
  largura: number
  altura: number
}

export function montar_args_conversao(opcoes: OpcoesConversao): string[] {
  const { entrada, saida, duracao_s, fator, largura, altura } = opcoes
  const filtros = [
    ...(fator > 1 ? [`setpts=${Number(fator.toFixed(4))}*PTS`] : []),
    `scale=${largura}:${altura}:force_original_aspect_ratio=increase`,
    `crop=${largura}:${altura}`,
    `fps=${FPS_CONVERSAO}`,
  ]
  return [
    '-y', '-hide_banner', '-nostats', '-progress', 'pipe:1',
    '-i', entrada,
    '-vf', filtros.join(','),
    '-t', String(duracao_s),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-an', '-movflags', '+faststart',
    saida,
  ]
}
