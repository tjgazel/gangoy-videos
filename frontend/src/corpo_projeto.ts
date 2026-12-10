// Corpo do PUT /api/projetos/:id. A rota valida o projeto inteiro (esquema estrito, com padrões):
// mandar só o campo alterado dá 400 ou volta os campos ausentes ao padrão. Aqui o corpo leva todos
// os campos editáveis do projeto atual, com a mudança por cima (sem id, canal e datas).
import type { Projeto } from '@/api'

export function corpo_projeto(p: Projeto, mudanca: Partial<Projeto> = {}): Record<string, unknown> {
  const base = {
    titulo: p.titulo, descricao: p.descricao, modelo: p.modelo, estilo: p.estilo, resolucao: p.resolucao,
    duracao_cena_s: p.duracao_cena_s, num_cenas: p.num_cenas, modo_voz: p.modo_voz, voz_narrador: p.voz_narrador,
    checkpoint: p.checkpoint, modo_video: p.modo_video, modelo_movimento: p.modelo_movimento,
    fallback_ken_burns: p.fallback_ken_burns, max_min_episodio: p.max_min_episodio,
    modo_documento: p.modo_documento, nivel_resumo: p.nivel_resumo, visual: p.visual,
  }
  const corpo: Record<string, unknown> = { ...base, ...mudanca }
  for (const chave of Object.keys(corpo)) if (!(chave in base)) delete corpo[chave]
  return corpo
}
