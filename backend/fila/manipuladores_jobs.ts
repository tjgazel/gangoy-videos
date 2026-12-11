// executor-jobs · D-5 · Registro dos manipuladores reais por nome de job. Cada `job_*.ts`
// exporta o seu manipulador recebendo `deps`; o servidor junta este registro com os
// manipuladores injetados pelos testes (`DepsServidor.manipuladores` prevalece).
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from './ciclo_job'
import { chat_ollama } from '../ollama/servico_ollama'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import { criar_manipulador_reescrever_cena } from '../roteiro/reescrever_cena'
import { criar_manipulador_memoria_episodio } from '../roteiro/memoria_episodio'
import { criar_manipulador_traduzir_campo } from '../traducao/traduzir_campo'
import { criar_manipulador_traduzir_prompts } from '../traducao/traduzir_prompts'
import { criar_manipulador_replanejar_plano } from '../roteiro/replanejar_plano'
import { criar_manipulador_gerar_cenas_episodio, criar_manipulador_gerar_enredo, type DepsJobEnredo } from '../roteiro/job_enredo'
import { criar_manipulador_extrair_fatos } from '../documento/job_extrair_fatos'
import { criar_manipulador_render_imagem } from '../midia/job_render_imagem'
import { criar_manipulador_render_referencia } from '../midia/job_render_referencia'
import { criar_manipulador_render_video, type DepsVideoKenBurns } from '../midia/job_video_ken_burns'
import { criar_manipulador_render_movimento } from '../midia/job_movimento'
import type { Gpu } from '../sistema/perfil_recursos'
import { enfileirar_video_apos_voz } from '../midia/enfileirar_video'
import { personagens_sem_voz } from '../voz/pendencias_voz'
import { obter_projeto } from '../projetos/projetos'
import type { ExecutorJobs } from './executor_jobs'
import { criar_manipulador_criar_voz_narrador } from '../voz/job_criar_voz_narrador'
import { criar_manipulador_criar_voz_personagem, type DepsJobCriarVozPersonagem } from '../voz/job_criar_voz_personagem'
import { criar_manipulador_sintetizar_voz } from '../voz/job_sintetizar_voz'
import { criar_manipulador_transcrever_palavras } from '../voz/job_transcrever_palavras'
import type { Transcritor } from '../voz/transcritor'
import type { MedidorVoz } from '../voz/medidor_voz'
import type { FuncaoSintetizar } from '../voz/servico_tts'
import { criar_manipulador_exportar, type FuncaoFfmpeg } from '../montagem/job_exportar'
import type { Relogio } from '../nucleo/relogio'
import { probes_reais } from '../ferramentas/ferramentas'
import { criar_manipulador_estudar_video, deps_estudar_video_padrao, type DepsEstudarVideo } from '../referencias/job_estudar_video'
import { criar_referencias } from '../referencias/referencias'
import { criar_ao_concluir_estudo, criar_manipulador_resumir_canal, deps_resumir_canal_padrao } from '../referencias/job_resumir_canal'
import type { YoutubeDownload } from '../referencias/youtube_download'
import type { RepoProvedores } from '../provedores/provedores'
import { encadear_descobrir_canais, encadear_triar_canal } from '../radar/encadeamento'
import { criar_manipulador_avaliar_nicho, deps_avaliar_nicho_padrao } from '../radar/job_avaliar_nicho'
import { criar_manipulador_descobrir_canais, deps_descobrir_canais_padrao } from '../radar/job_descobrir_canais'
import { criar_manipulador_gerar_termos, deps_gerar_termos_padrao } from '../radar/job_gerar_termos'
import { criar_manipulador_triar_canal, deps_triar_canal_padrao } from '../radar/job_triar_canal'
import { criar_radar } from '../radar/radar'
import { criar_manipulador_gerar_formato, deps_gerar_formato_padrao } from '../formatos/job_gerar_formato'
import { criar_manipulador_gerar_pacote, deps_gerar_pacote_padrao } from '../pacote/job_gerar_pacote'
import { criar_manipulador_gerar_descricao, deps_gerar_descricao_padrao } from '../pacote/job_gerar_descricao'
import { criar_manipulador_compor_capa, criar_manipulador_render_capa } from '../pacote/job_capa'

export type NomeJob = 'gerar_enredo' | 'extrair_fatos' | 'gerar_cenas_episodio' | 'reescrever_cena' | 'memoria_episodio' | 'replanejar_plano' | 'traduzir_campo' | 'traduzir_prompts' | 'render_imagem' | 'render_video' | 'render_movimento' | 'sintetizar_voz' | 'criar_voz_personagem' | 'criar_voz_narrador' | 'transcrever_palavras' | 'exportar' | 'estudar_video' | 'resumir_canal' | 'gerar_termos' | 'descobrir_canais' | 'triar_canal' | 'avaliar_nicho' | 'gerar_formato' | 'gerar_pacote' | 'render_capa' | 'render_referencia' | 'compor_capa' | 'gerar_descricao'

export interface DepsManipuladores {
  banco: DatabaseSync
  relogio: Relogio
  url_ollama: string
  // Opcional: os testes podem trocar o chat do Ollama sem servidor HTTP.
  chat?: FuncaoChatOllama
  // Opcional: síntese de voz injetável (testes usam um fake no lugar do VoxCPM2).
  funcao_sintetizar?: FuncaoSintetizar
  // vozes-gratis · 3.3 · Transcritor da checagem de pronúncia no job de voz (ausente = `nao_verificada`).
  transcritor?: Transcritor
  // vozes-das-referencias · 2.1 · Medidor de voz do perfil do narrador no `estudar_video` (ausente = perfil sem altura e timbre).
  medidor_voz?: Pick<MedidorVoz, 'medir'>
  // Opcional: ffmpeg injetável (testes usam um fake no lugar do processo real).
  ffmpeg?: FuncaoFfmpeg
  // video-ken-burns · Opcional: ffmpeg do vídeo Ken Burns (testes injetam um fake).
  deps_video?: Partial<DepsVideoKenBurns>
  // video-ken-burns · D-5 · O executor nasce depois dos manipuladores; é lido sob demanda para
  // encadear o vídeo ao fim do job de imagem.
  obter_executor?: () => ExecutorJobs
  // movimento-real-comfyui · D10 · GPUs do perfil, para a checagem de VRAM da placa do job (3.6, D8).
  listar_gpus?: () => Gpu[]
  // vozes-automaticas · 3.6 · Disparo da voz automática ao fim dos jobs do enredo e deps do job `criar_voz_personagem`
  // (sem elas, o job não é registrado).
  disparar_vozes?: (projeto_id: string) => unknown
  deps_voz_automatica?: DepsJobCriarVozPersonagem
  // estudar-referencias · 3.1 · Dependências do `estudar_video` (testes trocam download, ffmpeg e Ollama).
  deps_estudar_video?: Partial<DepsEstudarVideo>
  // descobrir-canais · 4.6 · Workspace, chave do YouTube e yt-dlp dos jobs do radar. Sem isto (testes de outros
  // jobs), os jobs do radar não são registrados.
  deps_radar?: {
    resolver_workspace: () => string
    provedores: Pick<RepoProvedores, 'valor'>
    youtube: () => Pick<YoutubeDownload, 'buscar_videos' | 'listar_canal'>
    // Testes simulam a YouTube Data API por aqui (nunca saem para a rede).
    fetch?: typeof fetch
  }
}

export function criar_manipuladores(deps: DepsManipuladores): Partial<Record<NomeJob, ManipuladorJob>> {
  const chat: FuncaoChatOllama = deps.chat ?? ((pedido, signal) => chat_ollama(pedido, deps.url_ollama, signal))
  const imagem = criar_manipulador_render_imagem({ relogio: deps.relogio, banco: deps.banco })
  // video-ken-burns · D-5 · Ao concluir a imagem com sucesso, enfileira o vídeo da mesma cena (nos
  // dois modos: `enfileirar_video_cena` escolhe `render_video` ou `render_movimento`), depois da voz da cena se ela ainda estiver na fila. Erro ou cancelamento da imagem propagam e não enfileiram nada.
  const imagem_encadeada: ManipuladorJob = async (apoio) => {
    await imagem(apoio)
    if (apoio.signal.aborted || !deps.obter_executor) return
    const p = apoio.parametros as { alias?: string; ordem?: number; workspace?: string; encadear_video?: boolean } | null
    const projeto_id = apoio.job.projeto_id
    if (p?.encadear_video === false) return
    if (!projeto_id || typeof p?.ordem !== 'number' || typeof p.workspace !== 'string') return
    const projeto = obter_projeto(deps.banco, projeto_id)
    if (!projeto) return
    // voz-exclusiva-personagem · D2 · imagem segue liberada: sem voz de personagem, só não encadeia o vídeo.
    if (personagens_sem_voz(deps.banco, projeto.id).length > 0) return
    enfileirar_video_apos_voz(deps.banco, deps.obter_executor(), projeto, p.ordem, apoio.job.prioridade, p.workspace)
  }
  // episodios-e-documento · D2 · Enredo em cadeia: plano (`gerar_enredo`) → episódio 1 → … → N.
  const deps_enredo: DepsJobEnredo = { banco: deps.banco, chat, obter_executor: deps.obter_executor, disparar_vozes: deps.disparar_vozes }
  return {
    gerar_enredo: criar_manipulador_gerar_enredo(deps_enredo),
    // resumo-fiel-documento · 2.3 · Extração dos fatos do recorte (modo resumo).
    extrair_fatos: criar_manipulador_extrair_fatos({ banco: deps.banco, chat }),
    gerar_cenas_episodio: criar_manipulador_gerar_cenas_episodio(deps_enredo),
    reescrever_cena: criar_manipulador_reescrever_cena({ banco: deps.banco, chat }),
    memoria_episodio: criar_manipulador_memoria_episodio({ banco: deps.banco, chat }),
    replanejar_plano: criar_manipulador_replanejar_plano({ banco: deps.banco, chat }),
    traduzir_campo: criar_manipulador_traduzir_campo({ banco: deps.banco, chat }),
    traduzir_prompts: criar_manipulador_traduzir_prompts({ banco: deps.banco, chat }),
    render_imagem: imagem_encadeada,
    // referencias-visuais · 3.3 · Candidata de referência da ficha (grupo do ComfyUI).
    render_referencia: criar_manipulador_render_referencia({ relogio: deps.relogio, banco: deps.banco }),
    render_video: criar_manipulador_render_video(deps_video_efetivas(deps.deps_video, deps.banco)),
    render_movimento: criar_manipulador_render_movimento({
      ...deps_video_efetivas(deps.deps_video, deps.banco),
      relogio: deps.relogio,
      listar_gpus: deps.listar_gpus ?? (() => []),
    }),
    ...(deps.deps_voz_automatica ? { criar_voz_personagem: criar_manipulador_criar_voz_personagem(deps.deps_voz_automatica) } : {}),
    // vozes-das-referencias · 4.3 · Mesmas dependências da voz automática (motor, checagem, chat e modelo).
    ...(deps.deps_voz_automatica ? { criar_voz_narrador: criar_manipulador_criar_voz_narrador(deps.deps_voz_automatica) } : {}),
    sintetizar_voz: criar_manipulador_sintetizar_voz({ banco: deps.banco, sintetizar_voz: deps.funcao_sintetizar, transcritor: deps.transcritor }),
    // narracao-primeiro · 3.4 · Palavras de áudios já sintetizados (CPU, sem nova síntese).
    transcrever_palavras: criar_manipulador_transcrever_palavras({ banco: deps.banco, transcritor: deps.transcritor }),
    exportar: criar_manipulador_exportar({ ffmpeg: deps.ffmpeg }),
    estudar_video: criar_manipulador_estudar_video({
      ...deps_estudar_video_padrao({ banco: deps.banco, chat, transcritor: deps.transcritor, medidor: deps.medidor_voz }),
      // estudar-referencias · 3.2 · D9 · O último vídeo selecionado estudado enfileira `resumir_canal`.
      ao_concluir: criar_ao_concluir_estudo({ banco: deps.banco, referencias: criar_referencias({ banco: deps.banco }), obter_executor: deps.obter_executor }),
      ...deps.deps_estudar_video,
    }),
    resumir_canal: criar_manipulador_resumir_canal(deps_resumir_canal_padrao({ banco: deps.banco, chat })),
    // formatos · 4.2 · Formato gerado das referências (medidas sem IA + Ollama).
    gerar_formato: criar_manipulador_gerar_formato(deps_gerar_formato_padrao({ banco: deps.banco, chat })),
    // pacote-publicacao · 2.3 · Títulos, promessa e capa do episódio (Ollama).
    gerar_pacote: criar_manipulador_gerar_pacote(deps_gerar_pacote_padrao({ banco: deps.banco, chat })),
    // pacote-publicacao · 5.1 · Descrição e tags do episódio (Ollama).
    gerar_descricao: criar_manipulador_gerar_descricao(deps_gerar_descricao_padrao({ banco: deps.banco, chat })),
    // pacote-publicacao · 4.3 · Capa: fundo no ComfyUI e composição sem GPU.
    render_capa: criar_manipulador_render_capa({ relogio: deps.relogio, banco: deps.banco }),
    compor_capa: criar_manipulador_compor_capa({ banco: deps.banco }),
    ...(deps.deps_radar ? manipuladores_radar(deps, deps.deps_radar, chat) : {}),
  }
}

// descobrir-canais · 4.6 · D8 · Jobs do radar. Com o executor disponível, o fim da busca enfileira a triagem
// e o último `triar_canal` da busca enfileira o parecer (sem executor, como nos testes, não há encadeamento).
function manipuladores_radar(
  deps: DepsManipuladores,
  radar_deps: NonNullable<DepsManipuladores['deps_radar']>,
  chat: FuncaoChatOllama,
): Partial<Record<NomeJob, ManipuladorJob>> {
  const { banco } = deps
  const { resolver_workspace } = radar_deps
  const { obter_executor } = deps
  const encadeamento = obter_executor
    ? { banco, radar: criar_radar({ banco, resolver_workspace }), obter_executor, agora: () => deps.relogio.agora() }
    : null
  const descobrir = criar_manipulador_descobrir_canais(
    deps_descobrir_canais_padrao({ banco, resolver_workspace, provedores: radar_deps.provedores, youtube: radar_deps.youtube, fetch: radar_deps.fetch, agora: () => deps.relogio.agora() }),
  )
  const triar = criar_manipulador_triar_canal(deps_triar_canal_padrao({ banco, resolver_workspace, chat }))
  return {
    gerar_termos: criar_manipulador_gerar_termos(deps_gerar_termos_padrao({ banco, resolver_workspace, chat })),
    descobrir_canais: encadeamento ? encadear_descobrir_canais(descobrir, encadeamento) : descobrir,
    triar_canal: encadeamento ? encadear_triar_canal(triar, encadeamento) : triar,
    avaliar_nicho: criar_manipulador_avaliar_nicho(deps_avaliar_nicho_padrao({ banco, resolver_workspace, chat })),
  }
}

// Padrão: ffmpeg do app (`probes_reais`), resolvido a cada job.
function deps_video_efetivas(deps: Partial<DepsVideoKenBurns> | undefined, banco: DatabaseSync): DepsVideoKenBurns {
  return { ffmpeg_binario: () => probes_reais().ffmpeg_binario(), banco, ...deps }
}
