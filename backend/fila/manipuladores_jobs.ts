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
import { criar_manipulador_render_video, type DepsVideoKenBurns } from '../midia/job_video_ken_burns'
import { criar_manipulador_render_movimento } from '../midia/job_movimento'
import type { Gpu } from '../sistema/perfil_recursos'
import { enfileirar_video_cena } from '../midia/enfileirar_video'
import { personagens_sem_voz } from '../voz/pendencias_voz'
import { obter_projeto } from '../projetos/projetos'
import type { ExecutorJobs } from './executor_jobs'
import { criar_manipulador_sintetizar_voz } from '../voz/job_sintetizar_voz'
import { criar_manipulador_transcrever_palavras } from '../voz/job_transcrever_palavras'
import type { Transcritor } from '../voz/transcritor'
import type { FuncaoSintetizar } from '../voz/servico_tts'
import { criar_manipulador_exportar, type FuncaoFfmpeg } from '../montagem/job_exportar'
import type { Relogio } from '../nucleo/relogio'
import { probes_reais } from '../ferramentas/ferramentas'
import { criar_manipulador_estudar_video, deps_estudar_video_padrao, type DepsEstudarVideo } from '../referencias/job_estudar_video'
import { criar_referencias } from '../referencias/referencias'
import { criar_ao_concluir_estudo, criar_manipulador_resumir_canal, deps_resumir_canal_padrao } from '../referencias/job_resumir_canal'

export type NomeJob = 'gerar_enredo' | 'extrair_fatos' | 'gerar_cenas_episodio' | 'reescrever_cena' | 'memoria_episodio' | 'replanejar_plano' | 'traduzir_campo' | 'traduzir_prompts' | 'render_imagem' | 'render_video' | 'render_movimento' | 'sintetizar_voz' | 'transcrever_palavras' | 'exportar' | 'estudar_video' | 'resumir_canal'

export interface DepsManipuladores {
  banco: DatabaseSync
  relogio: Relogio
  url_ollama: string
  url_comfyui: string
  // Opcional: os testes podem trocar o chat do Ollama sem servidor HTTP.
  chat?: FuncaoChatOllama
  // Opcional: síntese de voz injetável (testes usam um fake no lugar do VoxCPM2).
  funcao_sintetizar?: FuncaoSintetizar
  // vozes-gratis · 3.3 · Transcritor da checagem de pronúncia no job de voz (ausente = `nao_verificada`).
  transcritor?: Transcritor
  // Opcional: ffmpeg injetável (testes usam um fake no lugar do processo real).
  ffmpeg?: FuncaoFfmpeg
  // video-ken-burns · Opcional: ffmpeg do vídeo Ken Burns (testes injetam um fake).
  deps_video?: Partial<DepsVideoKenBurns>
  // video-ken-burns · D-5 · O executor nasce depois dos manipuladores; é lido sob demanda para
  // encadear o vídeo ao fim do job de imagem.
  obter_executor?: () => ExecutorJobs
  // movimento-real-comfyui · D10/D13 · GPUs do perfil e GPU efetiva do ComfyUI, para a checagem de VRAM.
  listar_gpus?: () => Gpu[]
  gpu_comfyui?: string | (() => string)
  // estudar-referencias · 3.1 · Dependências do `estudar_video` (testes trocam download, ffmpeg e Ollama).
  deps_estudar_video?: Partial<DepsEstudarVideo>
}

export function criar_manipuladores(deps: DepsManipuladores): Partial<Record<NomeJob, ManipuladorJob>> {
  const chat: FuncaoChatOllama = deps.chat ?? ((pedido, signal) => chat_ollama(pedido, deps.url_ollama, signal))
  const imagem = criar_manipulador_render_imagem({ url_comfyui: deps.url_comfyui, relogio: deps.relogio, banco: deps.banco })
  // video-ken-burns · D-5 · Ao concluir a imagem com sucesso, enfileira o vídeo da mesma cena (nos
  // dois modos: `enfileirar_video_cena` escolhe `render_video` ou `render_movimento`). Erro ou cancelamento da imagem propagam e não enfileiram nada.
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
    enfileirar_video_cena(deps.banco, deps.obter_executor(), projeto, p.ordem, apoio.job.prioridade, p.workspace)
  }
  // episodios-e-documento · D2 · Enredo em cadeia: plano (`gerar_enredo`) → episódio 1 → … → N.
  const deps_enredo: DepsJobEnredo = { banco: deps.banco, chat, obter_executor: deps.obter_executor }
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
    render_video: criar_manipulador_render_video(deps_video_efetivas(deps.deps_video, deps.banco)),
    render_movimento: criar_manipulador_render_movimento({
      ...deps_video_efetivas(deps.deps_video, deps.banco),
      url_comfyui: deps.url_comfyui,
      relogio: deps.relogio,
      listar_gpus: deps.listar_gpus ?? (() => []),
      gpu_comfyui: deps.gpu_comfyui ?? '0',
    }),
    sintetizar_voz: criar_manipulador_sintetizar_voz({ banco: deps.banco, sintetizar_voz: deps.funcao_sintetizar, transcritor: deps.transcritor }),
    // narracao-primeiro · 3.4 · Palavras de áudios já sintetizados (CPU, sem nova síntese).
    transcrever_palavras: criar_manipulador_transcrever_palavras({ banco: deps.banco, transcritor: deps.transcritor }),
    exportar: criar_manipulador_exportar({ ffmpeg: deps.ffmpeg }),
    estudar_video: criar_manipulador_estudar_video({
      ...deps_estudar_video_padrao({ banco: deps.banco, url_ollama: deps.url_ollama, chat, transcritor: deps.transcritor }),
      // estudar-referencias · 3.2 · D9 · O último vídeo selecionado estudado enfileira `resumir_canal`.
      ao_concluir: criar_ao_concluir_estudo({ banco: deps.banco, referencias: criar_referencias({ banco: deps.banco }), obter_executor: deps.obter_executor }),
      ...deps.deps_estudar_video,
    }),
    resumir_canal: criar_manipulador_resumir_canal(deps_resumir_canal_padrao({ banco: deps.banco, url_ollama: deps.url_ollama, chat })),
  }
}

// Padrão: ffmpeg do app (`probes_reais`), resolvido a cada job.
function deps_video_efetivas(deps: Partial<DepsVideoKenBurns> | undefined, banco: DatabaseSync): DepsVideoKenBurns {
  return { ffmpeg_binario: () => probes_reais().ffmpeg_binario(), banco, ...deps }
}
