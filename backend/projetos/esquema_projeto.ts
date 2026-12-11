// F1 · T-1 · Contrato de projeto (C-8): entrada da API (criação/atualização).
// Objeto exato (D-1): campo desconhecido → rejeição com o nome do campo.
// `id` e seeds são gerados pelo servidor e não fazem parte da entrada do cliente.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'
import { dados_formato_schema } from '../../compartilhado/contratos/formato'

export const esquema_projeto = z
  .object({
    titulo:         z.string().min(2),
    descricao:      z.string().default(""),
    resolucao:      z.enum(['720p', '1080p']).default('720p'),
    // F2 · T-1 · Ranges revisados (design D-7): clipe 3-6 s, até 120 cenas.
    duracao_cena_s: z.number().int().min(3).max(6).default(5),
    // episodios-e-documento · 2.1 · sem teto: o total de cenas cresce por episódio (piso 0).
    num_cenas:      z.number().int().min(0).default(5),
    // F3 · T-2.2 · Modo de voz por projeto (spec projetos): 'narrado' (voz única)
    // ou 'personagens' (cada personagem fala com a sua voz).
    modo_voz:       z.enum(['narrado', 'personagens']).default('narrado'),
    // Voz do narrador em modo 'narrado'; id qualificado do VoxCPM2. vozes-ampliadas · 3.3 · ausente na
    // criação = a narradora padrão do idioma do canal (`criar_projeto`); ausente na edição = mantém a atual.
    voz_narrador:   z.string().min(1).optional(),
    // video-ken-burns · Modo de vídeo por projeto (spec projetos): 'ken_burns' (zoom/pan na CPU)
    // ou 'movimento' (IA: o Wan 2.2 14B no ComfyUI).
    modo_video:     z.enum(['ken_burns', 'movimento']).default('ken_burns'),
    // movimento-real-comfyui · D1 · Modelo do movimento por IA e queda para o Ken Burns se falhar.
    modelo_movimento:   z.enum(['wan']).default('wan'),
    fallback_ken_burns: z.boolean().default(true),
    // resumo-fiel-documento · 1.2 · D1 · Modo do documento e nível do resumo: ausentes na criação viram
    // 'resumo' e 'equilibrado' no módulo; ausentes no PUT preservam o valor atual.
    modo_documento: z.enum(['integral', 'resumo', 'inspiracao']).optional(),
    nivel_resumo:   z.enum(['essencial', 'equilibrado', 'detalhado']).optional(),
    // projeto-visual · 1.2 · Visual pronto (texto de estilo + modo de vídeo); ausente = não muda.
    visual:         z.enum(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado', 'personalizado']).optional(),
  })
  .strict()

export type ProjetoCriacao = z.infer<typeof esquema_projeto>

// formatos · 2.1 · D5 · Edição (PUT): o esquema base mais `formato` (dados completos) ou `recarregar_formato_id`,
// nunca os dois. Sem `canal_id`: por ser `.strict()`, mandar `canal_id` dá 400 (estudio-base · 1.5).
export const esquema_projeto_edicao = esquema_projeto
  .extend({
    formato: dados_formato_schema.optional(),
    recarregar_formato_id: z.string().min(1).optional(),
  })
  .strict()
  .refine((p) => p.formato === undefined || p.recarregar_formato_id === undefined, {
    message: 'Envie `formato` ou `recarregar_formato_id`, não os dois.',
    path: ['formato'],
  })

export type ProjetoEdicao = z.infer<typeof esquema_projeto_edicao>

export function validar_projeto(json: unknown): ResultadoValidacao<ProjetoEdicao> {
  return validar(esquema_projeto_edicao, json)
}

// estudio-base · 1.5 · D8 · Criação (POST): a série nasce num canal, então `canal_id` é obrigatório
// aqui no contrato da rota (o módulo `criar_projeto` o aceita opcional).
// formatos · 2.1 · `formato_id` também é obrigatório: a série nasce com a cópia de um formato.
export const esquema_projeto_criacao = esquema_projeto.extend({
  canal_id: z.string().min(1),
  formato_id: z.string().min(1),
}).strict()

export type ProjetoCriacaoComCanal = z.infer<typeof esquema_projeto_criacao>

export function validar_projeto_criacao(json: unknown): ResultadoValidacao<ProjetoCriacaoComCanal> {
  return validar(esquema_projeto_criacao, json)
}
