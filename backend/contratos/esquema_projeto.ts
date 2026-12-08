// F1 · T-1 · Contrato de projeto (C-8): entrada da API (criação/atualização).
// Objeto exato (D-1): campo desconhecido → rejeição com o nome do campo.
// `estilo` é opcional (ausente/null = sem LoRA); `id` e seeds são gerados
// pelo servidor e não fazem parte da entrada do cliente.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from './validar'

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
    // Voz do narrador em modo 'narrado'; id do banco de vozes (spec: voz-tts).
    voz_narrador:   z.string().min(1).default('pf_dora'),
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
    // documento-por-paginas · 1.5 · Seguir o documento: ausente na criação vira true no módulo;
    // ausente no PUT preserva o valor atual (como o max_min_episodio).
    seguir_documento: z.boolean().optional(),
    // voz-provedores · 1.7 · D7 · Provedor do elenco ('local' só Kokoro; 'nuvem' inclui
    // ElevenLabs). Sem `.default`: ausente na criação vira 'local' no módulo e ausente no
    // PUT preserva o valor atual (como o seguir_documento).
    provedor_elenco: z.enum(['local', 'nuvem']).optional(),
    // projeto-visual · 1.2 · Visual pronto (checkpoint + estilo + modo de vídeo); ausente = não muda.
    visual:         z.enum(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado', 'personalizado']).optional(),
  })
  .strict()

export type ProjetoCriacao = z.infer<typeof esquema_projeto>

export function validar_projeto(json: unknown): ResultadoValidacao<ProjetoCriacao> {
  return validar(esquema_projeto, json)
}
