// F1 · T-1 · Contrato de projeto (C-8): entrada da API (criação/atualização).
// Objeto exato (D-1): campo desconhecido → rejeição com o nome do campo.
// `estilo` é opcional (ausente/null = sem LoRA); `id` e seeds são gerados
// pelo servidor e não fazem parte da entrada do cliente.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'
import { VOZ_NARRADOR_PADRAO } from '../../compartilhado/contratos/vozes_padrao'

export const esquema_projeto = z
  .object({
    titulo:         z.string().min(2),
    descricao:      z.string().default(""),
    modelo:         z.string().min(1),
    estilo:         z.string().min(1).nullish(),
    resolucao:      z.enum(['720p', '1080p']).default('720p'),
    // F2 · T-1 · Ranges revisados (design D-7): clipe 3-6 s, até 120 cenas.
    duracao_cena_s: z.number().int().min(3).max(6).default(5),
    // episodios-e-documento · 2.1 · sem teto: o total de cenas cresce por episódio (piso 0).
    num_cenas:      z.number().int().min(0).default(5),
    // F3 · T-2.2 · Modo de voz por projeto (spec projetos): 'narrado' (voz única)
    // ou 'personagens' (cada personagem fala com a sua voz).
    modo_voz:       z.enum(['narrado', 'personagens']).default('narrado'),
    // Voz do narrador em modo 'narrado'; id qualificado do VoxCPM2 (spec: voz-tts — "Narrador padrão").
    voz_narrador:   z.string().min(1).default(VOZ_NARRADOR_PADRAO),
    // video-ken-burns · Modo de vídeo por projeto (spec projetos): 'ken_burns' (zoom/pan na CPU)
    // ou 'movimento' (IA; disponível: LTX ou Wan no ComfyUI).
    modo_video:     z.enum(['ken_burns', 'movimento']).default('ken_burns'),
    // movimento-real-comfyui · D1 · Modelo do movimento por IA e queda para o Ken Burns se falhar.
    modelo_movimento:   z.enum(['ltx', 'wan']).default('ltx'),
    fallback_ken_burns: z.boolean().default(true),
    // imagem-real-por-cena · D3 · Arquivo do checkpoint SDXL (models/checkpoints). Ausente na
    // criação = o servidor grava o primeiro instalado; ausente na atualização = preserva.
    checkpoint:     z.string().min(1).nullish(),
    // episodios-e-documento · 2.1 · Limite de minutos por episódio. Sem `.default`: ausente na criação
    // vira 3 no módulo e ausente no PUT preserva o valor atual (como o checkpoint).
    max_min_episodio: z.number().int().min(3).max(10).optional(),
    // resumo-fiel-documento · 1.2 · D1 · Modo do documento e nível do resumo: ausentes na criação viram
    // 'resumo' e 'equilibrado' no módulo; ausentes no PUT preservam o valor atual.
    modo_documento: z.enum(['integral', 'resumo', 'inspiracao']).optional(),
    nivel_resumo:   z.enum(['essencial', 'equilibrado', 'detalhado']).optional(),
    // projeto-visual · 1.2 · Visual pronto (checkpoint + estilo + modo de vídeo); ausente = não muda.
    visual:         z.enum(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado', 'personalizado']).optional(),
  })
  .strict()

export type ProjetoCriacao = z.infer<typeof esquema_projeto>

// Edição (PUT): o esquema base, sem `canal_id`; por ser `.strict()`, mandar `canal_id` dá 400
// (estudio-base · 1.5: o PUT não troca o canal da série).
export function validar_projeto(json: unknown): ResultadoValidacao<ProjetoCriacao> {
  return validar(esquema_projeto, json)
}

// estudio-base · 1.5 · D8 · Criação (POST): a série nasce num canal, então `canal_id` é obrigatório
// aqui no contrato da rota (o módulo `criar_projeto` o aceita opcional).
export const esquema_projeto_criacao = esquema_projeto.extend({
  canal_id: z.string().min(1),
}).strict()

export type ProjetoCriacaoComCanal = z.infer<typeof esquema_projeto_criacao>

export function validar_projeto_criacao(json: unknown): ResultadoValidacao<ProjetoCriacaoComCanal> {
  return validar(esquema_projeto_criacao, json)
}
