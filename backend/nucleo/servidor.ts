// F0 · T-1 · API local do Gangoy Vídeos (Express + SQLite).
// Em dev: `npm run dev:api` (tsx backend/nucleo/servidor.ts) — porta 8787.
import express from 'express'
import { type Server } from 'node:http'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { type DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { abrir_banco, definir_config, obter_config } from './banco'
import { TEMA_PADRAO, validar_tema } from '../sistema/temas'
import { ErroOperacional, tratar_erro } from './erros'
import { criar_seguranca } from './seguranca'
import { encerrar_comfyui } from '../comfyui/processo_comfyui'
import {
  NOMES_FERRAMENTAS,
  instalar_ferramenta,
  probes_reais,
  verificar_ferramenta,
  type ProbesFerramentas,
  type StatusFerramenta,
} from '../ferramentas/ferramentas'
import { definir_resolvedor_workspace, deps_reais as deps_instalar_reais, type DepsInstalarFerramentas } from '../ferramentas/instalar_ferramentas'
import { checador_versoes_inerte, criar_checador_versoes_real, type ChecadorVersoes } from '../ferramentas/versoes_ferramentas'
import { caminho_banco_padrao, caminho_workspace_padrao, pasta_projeto } from './caminhos'
import { concluir_boot, resolver_banco_boot } from '../sistema/boot_workspace'
import {
  criar_verificador_permissoes,
  deps_permissoes_inertes,
  deps_permissoes_reais,
  type DepsPermissoes,
} from './permissoes'
import { CHAVE_CAMINHO, confirmar_workspace, estado_workspace, levar_banco_ao_workspace } from '../sistema/workspace'
import { ler_ponteiro, gravar_ponteiro } from '../sistema/ponteiro_workspace'
import { registrar_rotas_workspace } from '../sistema/rotas_workspace'
import { ao_fechar_aplicacao, limpar_jobs_antigos, vincular_barramento } from '../fila/fila_jobs'
import { registrar_rotas_eventos } from './rotas_evento'
import { registrar_rotas_jobs } from '../fila/rotas_jobs'
import { registrar_rotas_render } from '../midia/rotas_render'
import { registrar_rotas_voz } from '../voz/rotas_voz'
import { registrar_rotas_provedores } from '../provedores/rotas_provedores'
import { criar_repo_provedores } from '../provedores/provedores'
import { criar_cifra_dpapi, type CifraSegredos } from '../provedores/segredos'
import { registrar_rotas_personagens } from '../personagens/rotas_personagens'
import { registrar_rotas_referencias_visuais } from '../personagens/rotas_referencias_visuais'
import { registrar_rotas_kits, type DepsKits } from '../modelos/rotas_kits'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { registrar_rotas_ollama } from '../ollama/rotas_ollama'
import { registrar_rotas_midia } from '../midia/rotas_midia'
import type { DepsModelos } from '../modelos/catalogo_modelos'
import { registrar_rotas_exportar } from '../montagem/rotas_exportar'
import { registrar_rotas_documento } from '../documento/rotas_documento'
import { registrar_rotas_episodios } from '../roteiro/rotas_episodios'
import { registrar_rotas_fatos } from '../documento/rotas_fatos'
import { registrar_rotas_cenas } from '../roteiro/rotas_cenas'
import { relogio_real, type Relogio } from './relogio'
import { criar_executor, type ExecutorJobs } from '../fila/executor_jobs'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { criar_barramento, type BarramentoEventos } from './barramento_eventos'
import { CHAVE_GPUS_COMFYUI, registrar_rotas_recursos, type OpcoesRecursos } from '../sistema/rotas_recursos'
import { gpus_comfyui_efetivas } from '../fila/agendador_gpu'
import { fonte_sistema, type FonteRecursos } from '../sistema/perfil_recursos'
// F1 · T-3 · Projetos + Personagens (C-1, C-2).
import { criar_projeto, atualizar_projeto, obter_projeto, listar_projetos } from '../projetos/projetos'
import { apagar_serie, resumo_exclusao } from '../projetos/apagar_serie'
import { criar_personagem, obter_personagem, listar_personagens, atualizar_voz_personagem } from '../personagens/personagens'
import { validar_projeto, validar_projeto_criacao } from '../projetos/esquema_projeto'
import { validar_personagem, validar_voz_personagem } from '../personagens/esquema_personagem'
import { chat_ollama } from '../ollama/servico_ollama'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import { config_padrao, type Config } from './config'
import { listar_cenas } from '../roteiro/enredo'
import { criar_manipuladores } from '../fila/manipuladores_jobs'
import { enfileirar_enredo } from '../roteiro/job_enredo'
import { marcar_pelo_nivel } from '../documento/fatos_documento'
import type { DepsVideoKenBurns } from '../midia/job_video_ken_burns'
// F2 · T-4 · Render (ComfyUI) e export (ffmpeg): serviço, jobs e LoRAs.
import {
  auto_ligar_comfyui,
  aviso_apos_instalar_no,
  verificar_saude,
  verificar_saude_placas,
  type ProbesAutoLigarComfyUI,
} from '../comfyui/servico_comfyui'
import { sugerir } from '../sistema/matriz_sugestoes'
import { ffmpeg_padrao, sondar_padrao, type FuncaoFfmpeg } from '../montagem/job_exportar'
import type { ExecutarFfmpeg, FuncaoSondar } from './executar_ffmpeg'
// F3 · T-3.4 · Rotas de voz (spec voz-tts): ponte TTS injetável (padrão F0 T-12)
// e o job `sintetizar_voz` por cena (F3 · T-3.3).
import { definir_provedor_voxcpm, provedor_voxcpm_atual, type FuncaoSintetizar } from '../voz/servico_tts'
// vozes-gratis · 2.5 · Vozes próprias e VoxCPM2 (motor residente, provedor e rotas).
import { criar_vozes_locais } from '../voz/vozes_locais'
import { preencher_vozes_faltantes } from '../voz/preencher_vozes_faltantes'
import { criar_motor_voxcpm, type MotorVoxcpm } from '../voz/motor_voxcpm'
import { criar_provedor_voxcpm } from '../voz/provedor_voxcpm'
import { caminhos_voz_local, deps_voz_local_reais, sondar_transcritor, sondar_voxcpm } from '../ferramentas/instalar_voz_local'
import { criar_transcritor, type Transcritor } from '../voz/transcritor'
import { criar_executar_ffmpeg } from './executar_ffmpeg'
import { gpu_voz_efetiva } from '../fila/agendador_gpu'
import { registrar_rotas_voz_narrador } from '../voz/rotas_voz_narrador'
import { registrar_rotas_vozes_locais } from '../voz/rotas_vozes_locais'
import { checar_audio, type DepsChecagem, type PedidoChecagem } from '../voz/checagem_voz'
import { criar_medidor_voz } from '../voz/medidor_voz'
import { idioma_do_projeto } from '../voz/palavras_cena'
import { criar_referencias_timbre } from '../voz/medidas_voz'
import { criar_sintetizar_neutra } from '../voz/sintese_neutra'
import { enfileirar_vozes_automaticas } from '../voz/disparo_voz_automatica'
import { registrar_rotas_referencias, type ContextoRotasReferencias } from '../referencias/rotas_referencias'
import { registrar_rotas_formatos } from '../formatos/rotas_formatos'
import { registrar_rotas_pacote } from '../pacote/rotas_pacote'
import { registrar_rotas_pacote_capa } from '../pacote/rotas_pacote_capa'
import { registrar_rotas_radar } from '../radar/rotas_radar'
import { agendar_retencao_radar } from '../radar/retencao'
import { registrar_rotas_candidatos } from '../radar/rotas_candidatos'
import { criar_cadastro_referencia, type ContextoCadastroReferencia } from '../referencias/cadastro_referencia'
import { registrar_rotas_canais } from '../canais/rotas_canais'
import { registrar_rotas_linha_do_tempo } from '../linha_do_tempo/rotas_linha_do_tempo'
import { caminhos_download, sondar_download } from '../ferramentas/instalar_download'
import { criar_youtube_download, type YoutubeDownload } from '../referencias/youtube_download'
import { criar_router_projetos } from '../projetos/rotas_projetos'
import { faixa_duracao } from '../modelos/visuais'
import { estado_render_cenas, estado_render_final } from '../projetos/servico_estado_projeto'

export const NOME_APLICACAO = 'Gangoy Vídeos'
export const VERSAO = '0.1.0'
export const PORTA_PADRAO = config_padrao().porta_api

export interface InstanciaServidor {
  porta: number
  servidor: Server | null
  banco: DatabaseSync
  barramento: BarramentoEventos
  executor: ExecutorJobs
  iniciar(): Promise<void>
  parar(): Promise<void>
}

// executor-jobs · D-1 · Dependências do servidor num objeto só. Só `caminho_banco` é obrigatório.
// `porta` 0 = porta efêmera (testes). `fonte_recursos` é injetável: testes e o dev podem usar
// perfil fake de GPUs (C-13). ComfyUI, ffmpeg e voz (VoxCPM2) são injetáveis (padrão F0 T-12);
// `probes` e `deps_instalar` deixam o painel de ferramentas (C-5) determinístico nos testes.
export interface DepsServidor {
  caminho_banco: string
  porta?: number
  fonte_recursos?: FonteRecursos
  url_ollama?: string
  url_comfyui?: string
  // endurecer-app · D8 · Configuração injetável, mesclada ao padrão do ambiente.
  config?: Partial<Config>
  // endurecer-app · D1 a D3 · Token de sessão e origens permitidas (padrão: `config.origens_permitidas`).
  seguranca?: { token: string; origens?: string[] }
  ffmpeg?: FuncaoFfmpeg
  deps_voz?: {
    // vozes-padrao · 3.1 · Síntese falsa no lugar do VoxCPM2 (job `sintetizar_voz` e prévia).
    sintetizar?: FuncaoSintetizar
  }
  // vozes-gratis · 2.5 · VoxCPM2 injetável (testes: motor, sonda, ffprobe e ffmpeg falsos).
  // Sem `deps_voz_local` (testes antigos), o provedor não é ligado: o catálogo segue sem o VoxCPM2.
  // Sem `pronto`, o VoxCPM2 fica "não instalado" (testes nunca abrem Python); `iniciar_servidor`
  // passa a sonda real em cache. Sem `motor`, o real (só sobe o Python na primeira síntese).
  // estudar-referencias · 3.3 · Sonda da ferramenta de download, yt-dlp, ffprobe e limite do arquivo
  // local injetáveis (testes). Sem eles, os reais: a sonda usa `probes.download` (ausente = não instalado).
  deps_referencias?: Partial<Pick<ContextoCadastroReferencia, 'sondar_download' | 'youtube'> & Pick<ContextoRotasReferencias, 'sondar_duracao' | 'limite_arquivo'>>
  deps_voz_local?: {
    motor?: Pick<MotorVoxcpm, 'sintetizar' | 'encerrar'>
    pronto?: () => boolean | Promise<boolean>
    // vozes-padrao · D10 · Motivo da última sonda do VoxCPM2 (vira o aviso do catálogo quando não pronto).
    motivo?: () => string | null
    // vozes-gratis · 3.3 · Transcritor da checagem de pronúncia. Sem ele, o real com
    // `pronto_transcritor` (padrão: não instalado, para os testes nunca abrirem Python);
    // `iniciar_servidor` passa a sonda real em cache. Sem `deps_voz_local`, nenhum
    // transcritor: as cenas ficam `nao_verificada`.
    transcritor?: Transcritor
    pronto_transcritor?: () => boolean | Promise<boolean>
    // vozes-automaticas · 4.2 · Peças da checagem de voz (testes: transcritor e medidor falsos). Sem elas, as reais.
    checagem?: Partial<DepsChecagem>
    ffprobe?: FuncaoSondar
    ffmpeg?: ExecutarFfmpeg
    // vozes-padrao · design D3 · cadastra as vozes padrão no boot (`iniciar_servidor` liga;
    // os testes ligam só quando precisam, para não mudar as listas que conferem).
    semear_padrao?: boolean
    // vozes-padrao · 4.10 · Chat do Ollama da tradução da prévia de desenho (padrão: o real em `url_ollama`).
    chat?: FuncaoChatOllama
  }
  // configuracao-provedores · D1 · Cifra das credenciais (testes injetam `cifra_falsa()`).
  // Padrão: DPAPI do Windows, chamada só quando um segredo é salvo ou lido.
  cifra_segredos?: CifraSegredos
  // configuracao-provedores · 1.4 · Ambiente lido pelo repositório de provedores a cada uso.
  // Padrão: `process.env`.
  env_provedores?: Record<string, string | undefined>
  // descobrir-canais · 2.4 · YouTube Data API: `fetch` e relógio da cota injetáveis (testes nunca saem para a rede).
  deps_youtube_api?: { fetch?: typeof fetch; agora?: () => number }
  // descobrir-canais · 4.6 · yt-dlp da busca sem API (testes injetam um falso; padrão: o mesmo das referências).
  deps_radar?: { youtube?: () => Pick<YoutubeDownload, 'buscar_videos' | 'listar_canal'> }
  probes?: ProbesFerramentas
  deps_instalar?: DepsInstalarFerramentas
  // imagem-real-por-cena · D1/D2 · Raiz, catálogo e download injetáveis (testes).
  deps_modelos?: DepsModelos
  // kits-e-motores · 1.4 · Kits e executor dos nós injetáveis (testes). 3.7: `iniciar_servidor` liga o
  // `apos_instalar_no` real (reinicia o ComfyUI que a API lançou e avisa sobre o de fora); sem ele, nada.
  deps_kits?: DepsKits
  // kits-e-motores · 3.8 · Probes/encerrador do ComfyUI para o PUT das placas subir ou encerrar a
  // instância da placa que entrou ou saiu; `iniciar_servidor` liga as reais. Sem isso, o PUT só grava.
  comfyui_placas?: OpcoesRecursos['comfyui']
  barramento?: BarramentoEventos
  relogio?: Relogio
  // executor-jobs · D-6 · Manipuladores por nome de job (testes registram os seus).
  manipuladores?: Partial<Record<string, ManipuladorJob>>
  // apagar-serie · D1 · Teto da espera pelos jobs em execução ao apagar a série (padrão 10 s; testes baixam).
  espera_apagar_serie_ms?: number
  // video-ken-burns · ffmpeg do vídeo Ken Burns (testes injetam binário e executor falsos).
  deps_video?: Partial<DepsVideoKenBurns>
  // voz-e-montagem-na-tela · D13 · Sonda de duração (ffprobe) da rota de montagem. Sem ela (testes),
  // a duração cai na `duracao_cena_s` do projeto; `iniciar_servidor` passa a real.
  sondar?: FuncaoSondar
  // permissoes-ferramentas · D4: sonda de gravação injetável. Sem ela, o servidor não executa
  // nada (testes nunca rodam icacls real); `iniciar_servidor` passa as dependências reais.
  deps_permissoes?: DepsPermissoes
  // permissoes-ferramentas · D10: checador de versões injetável. Sem ele, nada consulta a rede
  // (testes); `iniciar_servidor` passa o real.
  checador_versoes?: ChecadorVersoes
  // migrar-workspace · 3.1 (D4, D7) · Pasta do ponteiro do workspace. Sem ela (testes antigos), nada de
  // ponteiro nem cópia do banco: vale o comportamento antigo. `iniciar_servidor` passa a real.
  dir_dados?: string
  // migrar-workspace · D7 · Pede o reinício da API depois de trocar o workspace. Padrão: não faz nada
  // (testes); `iniciar_servidor` passa a que sai com o código 75.
  reiniciar?: () => void
}

// Forma antiga (posicional), mantida por compatibilidade com os testes existentes.
export function criar_servidor(
  caminho_banco: string,
  porta?: number,
  fonte_recursos?: FonteRecursos,
  url_ollama?: string,
  url_comfyui?: string,
  ffmpeg?: FuncaoFfmpeg,
  deps_voz?: DepsServidor['deps_voz'],
  deps_ferramentas?: { probes?: ProbesFerramentas; deps_instalar?: DepsInstalarFerramentas },
): InstanciaServidor
export function criar_servidor(deps: DepsServidor): InstanciaServidor
export function criar_servidor(
  arg: string | DepsServidor,
  porta_pos?: number,
  fonte_pos?: FonteRecursos,
  url_ollama_pos?: string,
  url_comfyui_pos?: string,
  ffmpeg_pos?: FuncaoFfmpeg,
  deps_voz_pos?: DepsServidor['deps_voz'],
  deps_ferramentas_pos?: { probes?: ProbesFerramentas; deps_instalar?: DepsInstalarFerramentas },
): InstanciaServidor {
  // Adaptador: se o primeiro argumento é string, monta o objeto a partir dos posicionais.
  const deps: DepsServidor =
    typeof arg === 'string'
      ? {
          caminho_banco: arg,
          porta: porta_pos,
          fonte_recursos: fonte_pos,
          url_ollama: url_ollama_pos,
          url_comfyui: url_comfyui_pos,
          ffmpeg: ffmpeg_pos,
          deps_voz: deps_voz_pos,
          probes: deps_ferramentas_pos?.probes,
          deps_instalar: deps_ferramentas_pos?.deps_instalar,
        }
      : arg
  const caminho_banco = deps.caminho_banco
  const config: Config = { ...config_padrao(), ...deps.config }
  const porta = deps.porta ?? config.porta_api
  const fonte_recursos = deps.fonte_recursos ?? fonte_sistema
  const url_ollama = deps.url_ollama ?? config.url_ollama
  const ffmpeg = deps.ffmpeg ?? ffmpeg_padrao
  const deps_voz = deps.deps_voz
  const banco = abrir_banco(caminho_banco)
  // configuracao-provedores · 1.3 · Repositório único de provedores (a 1.4 o repassa às rotas de voz).
  const repo_provedores = criar_repo_provedores({
    banco, cifra: deps.cifra_segredos ?? criar_cifra_dpapi(), env: deps.env_provedores ?? process.env,
  })
  // vozes-gratis · 2.5 · VoxCPM2: o repositório segue o workspace atual (ele muda pelo PUT
  // /api/workspace), o motor só sobe na primeira síntese e o provedor entra no `servico_tts`.
  const voz_local = deps.deps_voz_local ?? {}
  const resolver_workspace = (): string => obter_config(banco, CHAVE_CAMINHO) ?? caminho_workspace_padrao()
  // Temporários do pip e dos nós do ComfyUI ficam em <workspace>/tmp.
  definir_resolvedor_workspace(resolver_workspace)
  // ffmpeg do app resolvido a cada uso (pode ser instalado com o app aberto).
  const ffmpeg_vozes: ExecutarFfmpeg = voz_local.ffmpeg ?? (async (args, opcoes) => {
    const binario = (deps.probes ?? probes_reais()).ffmpeg_binario()
    if (!binario) throw new ErroOperacional('O ffmpeg não está instalado.', 'Instale o ffmpeg no painel Sistema e tente de novo.', 409)
    await criar_executar_ffmpeg(binario)(args, opcoes)
  })
  const vozes_locais = (workspace: string = resolver_workspace()) => criar_vozes_locais({
    banco, workspace, ffprobe: voz_local.ffprobe ?? deps.sondar ?? sondar_padrao, ffmpeg: ffmpeg_vozes,
    dir_vozes_padrao: config.dir_vozes_padrao,
  })
  const motor_voxcpm = voz_local.motor ?? (() => {
    const c = caminhos_voz_local()
    return criar_motor_voxcpm({ python: c.python, site: c.site, modelo: c.modelo })
  })()
  const voxcpm_pronto = voz_local.pronto ?? (() => false)
  const provedor_voxcpm = criar_provedor_voxcpm({
    vozes: { listar: () => vozes_locais().listar(), obter: (id) => vozes_locais().obter(id) },
    motor: motor_voxcpm,
    pronto: voxcpm_pronto,
    motivo: voz_local.motivo,
    ffmpeg: ffmpeg_vozes,
  })
  const voxcpm_ligado = deps.deps_voz_local !== undefined
  // vozes-padrao · design D3 · semeia as vozes padrão; vozes-ampliadas · D10 · e dá voz a quem está sem.
  if (voz_local.semear_padrao) {
    vozes_locais().semear_padrao()
    preencher_vozes_faltantes(banco)
  }
  if (voxcpm_ligado) definir_provedor_voxcpm(provedor_voxcpm)
  // vozes-gratis · 3.3 · D5 · Transcritor real: abre o Python a cada chamada; o ffmpeg do app é
  // resolvido a cada uso (sem ele, a transcrição falha e a cena fica `nao_verificada`).
  const transcritor_real = (): Transcritor | null => {
    const ffmpeg = (deps.probes ?? probes_reais()).ffmpeg_binario()
    if (!ffmpeg) return null
    const c = caminhos_voz_local()
    return criar_transcritor({
      python: c.python, site: c.site, modelo: c.whisper, ffmpeg,
      script: path.join(config_padrao().dir_ferramentas, 'tts', 'transcrever.py'),
      pronto: voz_local.pronto_transcritor ?? (() => false),
    })
  }
  const sem_ffmpeg = { estado: 'erro', mensagem: 'O ffmpeg não está instalado.' } as const
  const transcritor_voz: Transcritor | undefined = !voxcpm_ligado ? undefined : voz_local.transcritor ?? {
    transcrever: async (wav, signal) => transcritor_real()?.transcrever(wav, signal) ?? sem_ffmpeg,
    // estudar-referencias · D4 · Fala com tempos (idioma automático).
    transcrever_segmentos: async (arquivo, duracao_s, signal) =>
      transcritor_real()?.transcrever_segmentos(arquivo, duracao_s, signal) ?? sem_ffmpeg,
    // narracao-primeiro · D2 · Fala com tempo por palavra, no idioma do canal.
    transcrever_palavras: async (wav, idioma, signal) =>
      transcritor_real()?.transcrever_palavras(wav, idioma, signal) ?? sem_ffmpeg,
  }
  // vozes-automaticas · 4.2 · D9 · Checagem da prévia de voz. O medidor real abre `medir_voz.py` na CPU e
  // só roda com o transcritor instalado (mesmo Python e mesmo env). Medidas de voz sem gravação ficam de fora
  // da comparação de timbre; 3.6 · `sintetizar_neutra` mede uma vez as vozes da série sem medida (GPU da voz).
  const medidor_voz = voz_local.checagem?.medidor ?? (() => {
    const c = caminhos_voz_local()
    return criar_medidor_voz({
      python: c.python, site: c.site,
      script: path.join(config_padrao().dir_ferramentas, 'tts', 'medir_voz.py'),
      pronto: voz_local.pronto_transcritor ?? (() => false),
    })
  })()
  // vozes-automaticas · 3.6 · Uma só montagem da checagem: a rota `/api/vozes-locais/checagem` e o job
  // `criar_voz_personagem` usam `checar_voz`, o chat e o modelo definidos aqui.
  const chat_voz: FuncaoChatOllama = voz_local.chat ?? ((pedido, signal) => chat_ollama(pedido, url_ollama, signal))
  const gpu_voz = (): string => gpu_voz_efetiva(fonte_recursos.listar_gpus(), obter_config(banco, 'gpu_voz')) ?? '0'
  const referencias_voz = voz_local.checagem?.referencias ?? criar_referencias_timbre({
    banco, arquivo_medidas_padrao: path.join(config.dir_vozes_padrao, 'medidas.json'), medidor: medidor_voz,
    sintetizar_neutra: criar_sintetizar_neutra({ provedor: provedor_voxcpm, workspace: resolver_workspace, gpu_voz }),
  })
  const checar_voz = (pedido: PedidoChecagem, signal?: AbortSignal) => checar_audio({
    transcritor: voz_local.checagem?.transcritor ?? transcritor_voz ?? { transcrever_segmentos: async () => ({ estado: 'ausente' }) },
    medidor: medidor_voz,
    referencias: referencias_voz,
  }, pedido, signal)
  const idioma_da_serie_voz = (projeto_id: string): string | null => {
    const p = obter_projeto(banco, projeto_id)
    return p ? idioma_do_projeto(banco, p.canal_id) : null
  }
  const barramento = deps.barramento ?? criar_barramento()
  vincular_barramento(banco, barramento)
  const relogio = deps.relogio ?? relogio_real
  // estudar-referencias · 3.3 · yt-dlp montado a cada uso (o ffmpeg pode ser instalado com o app aberto); as
  // referências e os jobs do radar usam o mesmo, e os testes o trocam por `deps_referencias.youtube` e `deps_radar.youtube`.
  const montar_youtube = (): YoutubeDownload => {
    const binario = (deps.probes ?? probes_reais()).ffmpeg_binario()
    if (!binario) throw new ErroOperacional('O ffmpeg não está instalado.', 'Instale o ffmpeg no painel Sistema e tente de novo.', 409)
    return criar_youtube_download({ caminhos: caminhos_download(), ffmpeg: binario })
  }
  // executor-jobs · D-6 · As GPUs são lidas da fonte a cada enfileirar (a detecção é sob demanda).
  const executor = criar_executor({
    banco,
    relogio,
    // executor-jobs · D-5 · Manipuladores reais + os injetados (os injetados prevalecem).
    manipuladores: { ...criar_manipuladores({ banco, relogio, url_ollama, funcao_sintetizar: deps_voz?.sintetizar, transcritor: transcritor_voz, medidor_voz, ffmpeg, deps_video: deps.deps_video, obter_executor: () => executor, listar_gpus: () => fonte_recursos.listar_gpus(),
      // vozes-automaticas · 3.6 · Voz automática: disparo ao fim dos jobs do enredo e o job `criar_voz_personagem`.
      disparar_vozes: (projeto_id: string) => enfileirar_vozes_automaticas(banco, executor, projeto_id, resolver_workspace(), voxcpm_pronto),
      deps_voz_automatica: voxcpm_ligado ? {
        banco, vozes: (workspace) => vozes_locais(workspace), motor: motor_voxcpm, gpu_voz, ffmpeg: ffmpeg_vozes, checar_audio: checar_voz,
        chat: chat_voz, modelo: () => modelo_do_sistema(banco), medidor: medidor_voz,
      } : undefined,
      deps_radar: { resolver_workspace, provedores: repo_provedores, youtube: deps.deps_radar?.youtube ?? montar_youtube, fetch: deps.deps_youtube_api?.fetch } }), ...deps.manipuladores },
    gpus: () => fonte_recursos.listar_gpus(),
    // kits-e-motores · 3.5 (D7) · Lista efetiva de placas: um worker por placa pega o grupo do ComfyUI.
    placas_comfyui: () => placas_comfyui(config, banco, fonte_recursos),
    // kits-e-motores · 3.6 (D8) · Os manipuladores falam com a URL da placa do job; com
    // `deps.url_comfyui` (ComfyUI falso dos testes), toda placa da lista aponta para ela.
    url_placa: deps.url_comfyui ? (gpu, lista) => (lista.includes(gpu) ? deps.url_comfyui! : null) : undefined,
    // vozes-gratis · 4.4 · GPU da voz da tela Sistema (vazia/"auto" = automática).
    gpu_voz: () => obter_config(banco, 'gpu_voz'),
  })
  const app = express()
  // vozes-automaticas · 4.2 · A checagem de voz tem o próprio `express.json` (limite maior, no arquivo da rota).
  const json_padrao = express.json()
  app.use((req, res, next) => (req.path === '/api/vozes-locais/checagem' ? next() : json_padrao(req, res, next)))
  // endurecer-app · D7 · Sem `seguranca` (testes) não há token, origem nem header CORS.
  if (deps.seguranca) {
    app.use(criar_seguranca({ token: deps.seguranca.token, origens_permitidas: deps.seguranca.origens ?? config.origens_permitidas }))
  }

  app.get('/status', (_req, res) => {
    res.json({ ok: true, nome: NOME_APLICACAO, versao: VERSAO })
  })

  app.get('/api/tema', (_req, res) => {
    res.json({ tema: obter_config(banco, 'tema') ?? TEMA_PADRAO })
  })

  app.put('/api/tema', (req, res) => {
    const tema = validar_tema(req.body?.tema)
    if (!tema) {
      res.status(400).json({ erro: 'Tema inválido. Use "claro" ou "escuro".' })
      return
    }
    definir_config(banco, 'tema', tema)
    res.json({ tema })
  })

  // permissao-na-origem · D2: checagem de gravação com cache curto por workspace.
  const deps_permissoes_uso = deps.deps_permissoes ?? deps_permissoes_inertes
  const reiniciar = deps.reiniciar ?? (() => undefined)
  const verificador_permissoes = criar_verificador_permissoes(deps_permissoes_uso, () => relogio.agora())

  // Workspace (C-2): estado do primeiro uso + confirmação da localização escolhida.
  app.get('/api/workspace', (_req, res) => {
    res.json(estado_workspace(banco, caminho_workspace_padrao()))
  })

  app.put('/api/workspace', (req, res, next) => {
    const bruto = req.body?.caminho
    const caminho = typeof bruto === 'string' ? bruto.trim() : ''
    if (!caminho) {
      res.status(400).json({ erro: 'Informe o caminho do workspace.' })
      return
    }
    if (!path.isAbsolute(caminho)) {
      res.status(400).json({ erro: 'Use um caminho absoluto para o local do workspace.' })
      return
    }
    const dir_dados = deps.dir_dados
    const primeiro_uso_com_ponteiro = dir_dados !== undefined && ler_ponteiro(dir_dados) === null
    if (primeiro_uso_com_ponteiro) {
      levar_banco_ao_workspace(banco, caminho)
      gravar_ponteiro(dir_dados, { caminho })
    } else {
      confirmar_workspace(banco, caminho)
    }
    // permissao-na-origem · D2: trocar o workspace sempre refaz a checagem (ignora o cache).
    verificador_permissoes
      .verificar(caminho, { ignorar_cache: true })
      .then((gravacao) => {
        res.json({ ...estado_workspace(banco, caminho_workspace_padrao()), gravacao, ...(primeiro_uso_com_ponteiro ? { reiniciando: true } : {}) })
        if (primeiro_uso_com_ponteiro) reiniciar()
      })
      .catch(next)
  })

  // executor-jobs · D-8 · Fila de jobs (C-8, C-10): listar, criar, retomar e cancelar.
  registrar_rotas_jobs(app, { banco, executor })

  // F0 · T-10 · SSE (C-9): barra global, painel Fila e toasts recebem ao vivo.
  registrar_rotas_eventos(app, barramento, relogio)

  // F0 · T-11 · Ferramentas locais (C-5): estado de ffmpeg/Ollama/Python
  // embutido + ações idempotentes (D-8). T-2 · instalar-ferramentas: o
  // "instalar" de ffmpeg/Python/ComfyUI baixa de verdade em ferramentas/
  // (deps reais do módulo T-1); Ollama segue no-op de verificação (D-6).
  // kits-e-motores · 3.3 · A probe real do painel detecta o ComfyUI por placa (lista efetiva).
  const probes = deps.probes ?? {
    ...probes_reais(),
    comfyui_saude_placas: () => verificar_saude_placas(placas_comfyui(config, banco, fonte_recursos)),
  }
  const deps_instalar = deps.deps_instalar ?? deps_instalar_reais()
  const workspace_atual = (): string => obter_config(banco, CHAVE_CAMINHO) ?? caminho_workspace_padrao()
  const checador_versoes = deps.checador_versoes ?? checador_versoes_inerte
  // D10: só anexa o campo quando há versão mais nova (falha de rede = sem campo).
  const anexar_versao = async (f: StatusFerramenta): Promise<StatusFerramenta> => {
    if (f.estado !== 'ok') return f
    // Versão instalada para a tela ("ok · 9.0.2"); a do Ollama já vem do próprio Ollama.
    const versao = f.versao ?? (await checador_versoes.versao_instalada?.(f.nome)) ?? null
    const versao_disponivel = await checador_versoes.versao_disponivel(f.nome)
    return versao_disponivel ? { ...f, versao, versao_disponivel } : { ...f, versao }
  }
  app.get('/api/ferramentas', async (_req, res) => {
    const ferramentas = await Promise.all(
      NOMES_FERRAMENTAS.map((nome) => verificar_ferramenta(probes, nome)),
    )
    const gravacao = await verificador_permissoes.verificar(workspace_atual())
    const lista = ferramentas.filter((f) => f !== null)
    res.json({ ferramentas: await Promise.all(lista.map(anexar_versao)), gravacao })
  })

  for (const acao of ['verificar', 'instalar', 'atualizar'] as const) {
    app.post(`/api/ferramentas/:nome/${acao}`, async (req, res) => {
      const resultado =
        acao !== 'verificar'
          ? await instalar_ferramenta(probes, req.params.nome, deps_instalar, (fase, detalhe) => {
              // T-2 · D-17 · progresso ao vivo (C-9): evento SSE à parte; o POST só
              // responde com o status final (banda à parte, sem rota nova nem polling).
              barramento.emitir('ferramenta_progresso', {
                nome: req.params.nome,
                fase,
                bytes: detalhe.bytes,
                total: detalhe.total,
              })
            }, { forcar: acao === 'atualizar' })
          : await verificar_ferramenta(probes, req.params.nome)
      if (!resultado) {
        // vozes-padrao · 3.5 · Nome fora da lista (o `kokoro` saiu) é pedido inválido: 400.
        res.status(400).json({ erro: `Ferramenta desconhecida. Use um dos nomes: ${NOMES_FERRAMENTAS.join(', ')}.` })
        return
      }
      // permissao-na-origem · D2: instalar, atualizar e verificar sempre refazem a checagem.
      const gravacao = await verificador_permissoes.verificar(workspace_atual(), { ignorar_cache: true })
      res.json({ ferramenta: await anexar_versao(resultado), gravacao })
    })
  }

  // imagem-real-por-cena · 1.3 · Catálogo de modelos e instalação com progresso (modelo_progresso).
  registrar_rotas_kits(app, { barramento, deps_modelos: deps.deps_modelos, deps_kits: deps.deps_kits })
  registrar_rotas_ollama(app, {
    url_ollama,
    banco,
    vram_total_gb: () => {
      const gpus = fonte_recursos.listar_gpus()
      return gpus.length > 0 ? Math.max(...gpus.map((g) => g.vram_total_gb)) : null
    },
  })

  // F0 · T-14 · Recursos (C-13): GPUs (nome, total, livre) + classes por placa.
  registrar_rotas_recursos(app, fonte_recursos, { banco, config, comfyui: deps.comfyui_placas })

  // F1 · T-3 · Projetos CRUD (C-1): validação pelo contrato zod; efeito no banco.
  // estudio-base · 1.5 · `?canal=<id>` lista só as séries do canal.
  app.get('/api/projetos', (req, res) => {
    const canal = typeof req.query.canal === 'string' && req.query.canal !== '' ? req.query.canal : undefined
    res.json({ projetos: listar_projetos(banco, canal) })
  })

  // estudio-base · 1.5 · D8 · A criação exige `canal_id` (400 sem); canal inexistente = 404 (módulo).
  app.post('/api/projetos', (req, res) => {
    const resultado = validar_projeto_criacao(req.body)
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    const dados = resultado.valor
    const workspace = obter_config(banco, CHAVE_CAMINHO) ?? caminho_workspace_padrao()
    res.status(201).json({ projeto: criar_projeto(banco, dados, (alias) => existsSync(pasta_projeto(workspace, alias))) })
  })

  app.get('/api/projetos/:id', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const faixa = faixa_duracao(projeto.modo_video)
    res.json({ projeto, duracao_min: faixa.min, duracao_max: faixa.max })
  })

  app.put('/api/projetos/:id', (req, res) => {
    const resultado = validar_projeto(req.body)
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    const nivel_antes = obter_projeto(banco, req.params.id)?.nivel_resumo
    const projeto = atualizar_projeto(banco, req.params.id, resultado.valor)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    // resumo-fiel-documento · 2.4: nível novo remarca os fatos não travados (sem chamar o Ollama).
    if (resultado.valor.nivel_resumo !== undefined && projeto.nivel_resumo !== nivel_antes) {
      marcar_pelo_nivel(banco, projeto.id)
    }
    res.json({ projeto })
  })

  // apagar-serie · D3 · Resumo do que a exclusão apaga (sem efeito colateral).
  app.get('/api/projetos/:id/exclusao', (req, res) => {
    const resumo = resumo_exclusao(banco, req.params.id)
    if (!resumo) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    res.json(resumo)
  })

  // apagar-serie · D1 · Cancela os jobs, apaga a série e a pasta; as vozes dela ficam sem dono.
  app.delete('/api/projetos/:id', async (req, res) => {
    const workspace = obter_config(banco, CHAVE_CAMINHO) ?? caminho_workspace_padrao()
    res.json(await apagar_serie({ banco, executor, workspace, espera_max_ms: deps.espera_apagar_serie_ms }, req.params.id))
  })

  // F1 · T-3 · Personagens (C-2): seed determinístico (DT-2); 409 em nome duplicado.
  app.get('/api/projetos/:id/personagens', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    res.json({ personagens: listar_personagens(banco, req.params.id) })
  })

  app.post('/api/projetos/:id/personagens', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const resultado = validar_personagem(req.body)
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    try {
      const personagem = criar_personagem(banco, req.params.id, resultado.valor)
      res.status(201).json({ personagem })
    } catch (erro: unknown) {
      if (erro instanceof Error && /UNIQUE constraint/i.test(erro.message)) {
        res.status(409).json({
          erro: `Já existe um personagem com o nome "${resultado.valor.nome}" neste projeto.`,
        })
        return
      }
      throw erro
    }
  })

  app.get('/api/projetos/:id/personagens/:personagemId', (req, res) => {
    const personagem = obter_personagem(banco, req.params.id, req.params.personagemId)
    if (!personagem) {
      res.status(404).json({ erro: 'Personagem não encontrado neste projeto.' })
      return
    }
    res.json({ personagem })
  })

  // F3 · T-3.1 · Troca de voz do personagem (spec personagens): só o campo
  // `voz` (string não vazia); 400 citando o campo, 404 em pt-BR nos demais.
  app.put('/api/projetos/:id/personagens/:personagemId', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const resultado = validar_voz_personagem(req.body)
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    const personagem = atualizar_voz_personagem(
      banco,
      req.params.id,
      req.params.personagemId,
      resultado.valor.voz,
    )
    if (!personagem) {
      res.status(404).json({ erro: 'Personagem não encontrado neste projeto.' })
      return
    }
    res.json({ personagem })
  })

  // F1 · T-5 · Enredo via Ollama na fila de jobs (C-3, C-4, C-5).
  // projetos-e-cast · D-7 · Enfileira `gerar_enredo` interativo (referência `enredo:<id>:final`)
  // e responde 202 sem esperar o Ollama; a etapa Roteiro acompanha o job pela fila e a pipeline.
  app.post('/api/projetos/:id/gerar-enredo', (req, res) => {
    const projeto_id = req.params.id
    if (!obter_projeto(banco, projeto_id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Verifique o ID do projeto.' })
      return
    }
    // 1.5: `instrucao` opcional (ajuste do usuário): texto com trim, vazio vira ausente, até 1.000 caracteres.
    const bruta: unknown = req.body?.instrucao
    let instrucao: string | undefined
    if (bruta !== undefined && bruta !== null) {
      if (typeof bruta !== 'string') {
        res.status(400).json({ erro: 'A instrução precisa ser um texto.', sugestao: 'Envie "instrucao" como string ou omita o campo.' })
        return
      }
      const limpa = bruta.trim()
      if (limpa.length > 1000) {
        res.status(400).json({ erro: 'A instrução passa de 1.000 caracteres.', sugestao: 'Encurte a instrução e tente de novo.' })
        return
      }
      instrucao = limpa !== '' ? limpa : undefined
    }
    const job = enfileirar_enredo(executor, projeto_id, instrucao)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  app.get('/api/projetos/:id/cenas', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    res.json({ cenas: listar_cenas(banco, req.params.id) })
  })

  // ───────────────────────────── F2 · T-4 · Render (ComfyUI) + Export ─────────
  // Especificações: render-comfyui (imagens/vídeos), export-video (MP4 final),
  // telas-projeto (tela Render). O workspace é o escolhido pelo usuário
  // (F0 C-2, config do banco) ou o padrão em dev.

  registrar_rotas_workspace(app, { banco, resolver_workspace, dir_dados: deps.dir_dados, reiniciar })
  registrar_rotas_render(app, { banco, executor, resolver_workspace, deps_modelos: deps.deps_modelos })

  registrar_rotas_exportar(app, { banco, executor, resolver_workspace, sondar: deps.sondar })
  registrar_rotas_midia(app, { banco, resolver_workspace })
  // episodios-e-documento · 3.2 · Upload do documento da história (corpo cru só nesta rota).
  registrar_rotas_documento(app, { banco })
  // episodios-e-documento · 4.5 · Listagem de episódios e recomeçar do episódio N.
  registrar_rotas_episodios(app, { banco, executor, resolver_workspace, sondar: deps.sondar })
  registrar_rotas_fatos(app, { banco, executor })
  registrar_rotas_cenas(app, { banco, executor, resolver_workspace, deps_modelos: deps.deps_modelos })

  // F2 · T-5 · Estado de renderização por cena (spec telas-projeto —
  // "Exportar MP4 final"): a UI precisa saber se cada cena tem
  // imagem.png/video.mp4 e se o MP4 final existe — com o caminho e o
  // tamanho do arquivo (exibidos ao concluir a exportação).
  app.get('/api/projetos/:id/estado-render', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const workspace = resolver_workspace()
    res.json({
      alias: projeto.alias,
      cenas: estado_render_cenas(projeto, workspace, banco),
      final: estado_render_final(projeto, workspace),
    })
  })

  registrar_rotas_provedores(app, {
    repo: repo_provedores,
    banco,
    fetch_youtube: deps.deps_youtube_api?.fetch,
    agora: deps.deps_youtube_api?.agora,
  })
  // vozes-gratis · 2.5/4.4 · Prévias na mesma GPU dos jobs de voz: a escolhida na tela Sistema ou a
  // automática (GPU ≠ "0" de maior VRAM livre); sem GPU, a "0".
  registrar_rotas_voz(app, { banco, executor, resolver_workspace, sintetizar_previa: deps_voz?.sintetizar, voxcpm: voxcpm_ligado ? provedor_voxcpm : undefined, gpu_voz })
  registrar_rotas_vozes_locais(app, { vozes: vozes_locais, motor: motor_voxcpm, pronto: voxcpm_pronto, gpu_voz, resolver_workspace, ffmpeg: ffmpeg_vozes, modelo: () => modelo_do_sistema(banco), checar: checar_voz, idioma_da_serie: idioma_da_serie_voz, chat: chat_voz })
  registrar_rotas_personagens(app, { banco, executor, resolver_workspace, pronto: voxcpm_pronto })
  // referencias-visuais · 3.4 · Candidatas, aprovação e remoção da referência visual da ficha.
  registrar_rotas_referencias_visuais(app, { banco, executor, resolver_workspace, deps_modelos: deps.deps_modelos })
  // vozes-das-referencias · 4.4 · Voz do narrador pelo perfil das referências da série.
  registrar_rotas_voz_narrador(app, { banco, executor, resolver_workspace, vozes: () => vozes_locais(), pronto: voxcpm_pronto })
  registrar_rotas_canais(app, { banco, resolver_workspace })
  registrar_rotas_linha_do_tempo(app, { banco, resolver_workspace, sondar: deps.sondar })
  const sondar_ferramenta_download = async () => {
    const p = deps.probes ?? probes_reais()
    if (!p.download) return { estado: 'nao_instalado' as const, motivo: 'Sonda do download não configurada.' }
    return sondar_download(p.download, p.caminhos_download ?? caminhos_download())
  }
  const cadastro_referencia = criar_cadastro_referencia({
    banco,
    executor,
    sondar_download: deps.deps_referencias?.sondar_download ?? sondar_ferramenta_download,
    youtube: deps.deps_referencias?.youtube ?? montar_youtube,
  })
  registrar_rotas_referencias(app, {
    banco,
    resolver_workspace,
    cadastro: cadastro_referencia,
    sondar_duracao: deps.deps_referencias?.sondar_duracao ?? deps.sondar ?? null,
    limite_arquivo: deps.deps_referencias?.limite_arquivo,
  })
  // formatos · 1.4 · Biblioteca global de formatos (prontos + criados).
  registrar_rotas_formatos(app, { banco, executor })
  // pacote-publicacao · 1.4 · Pacote de publicação do episódio (leitura e edição).
  registrar_rotas_pacote(app, { banco, executor, resolver_workspace })
  registrar_rotas_pacote_capa(app, { banco, executor, resolver_workspace })
  // descobrir-canais · 5.1 · Temas e busca do radar; o cadastro e a ferramenta de download são os das referências.
  registrar_rotas_radar(app, { banco, resolver_workspace, executor, provedores: repo_provedores, cadastro: cadastro_referencia, agora: deps.deps_youtube_api?.agora })
  registrar_rotas_candidatos(app, { banco, resolver_workspace, executor, cadastro: cadastro_referencia })

  // estudio-shell-ui · Router de projetos (pipeline), antes do 404 genérico.
  app.use('/api/projetos', criar_router_projetos({ banco, resolver_workspace }))

  // 404 genérico (depois de todas as rotas).
  app.use((_req, res) => {
    res.status(404).json({ erro: 'Rota não encontrada.' })
  })

  // estabilizar-base · D4 · Último app.use: erros viram JSON padronizado.
  app.use(tratar_erro)

  const disparar_vozes_de_todas_as_series = async (): Promise<void> => {
    try {
      const ids = (banco.prepare('SELECT id FROM projetos').all() as { id: string }[]).map((l) => l.id)
      for (const id of ids) await enfileirar_vozes_automaticas(banco, executor, id, resolver_workspace(), voxcpm_pronto)
    } catch { /* melhor esforço: o próximo boot ou a próxima montagem de elenco repete */ }
  }

  let timer_limpeza: ReturnType<typeof setInterval> | null = null
  let parar_retencao_radar: (() => void) | null = null
  const instancia: InstanciaServidor = {
    porta: 0,
    servidor: null,
    banco,
    barramento,
    executor,
    iniciar: () =>
      new Promise<void>((resolve, reject) => {
        // executor-jobs · D-6 · Boot do executor: executando órfão → interrompido; pendentes rodam.
        executor.iniciar()
        // vozes-automaticas · 3.6 · Boot: dá voz a quem ficou sem ou com voz repetida em cada série (só com o VoxCPM2 pronto;
        // o disparo confere a prontidão). Sem esperar: a sonda do motor pode demorar e não segura a subida do servidor.
        void disparar_vozes_de_todas_as_series()
        // fila-e-historico-jobs · D8 · Limpeza do histórico no boot (logo após o executando → interrompido) e a cada 24 h.
        limpar_jobs_antigos(banco, relogio.agora())
        if (timer_limpeza) clearInterval(timer_limpeza)
        timer_limpeza = setInterval(() => { limpar_jobs_antigos(banco, relogio.agora()) }, 24 * 60 * 60 * 1000)
        timer_limpeza.unref?.()
        // descobrir-canais · 8.1 · Retenção de 30 dias dos dados de terceiros do radar: no boot e a cada 24 h.
        parar_retencao_radar?.()
        parar_retencao_radar = agendar_retencao_radar(banco, resolver_workspace, relogio.agora)
        const s = app.listen(porta, '127.0.0.1', () => {
          const endereco = s.address()
          // O express pode rodar este callback com address() null quando o bind
          // falha — e antes do evento 'error' (comportamento verificado no Node 22):
          // nunca lançar TypeError lendo (endereco as AddressInfo).port. Como este
          // rejeitar chega primeiro à promessa, a mensagem já deve ser a útil de
          // porta em uso (o caso real deste bind em 127.0.0.1 é EADDRINUSE).
          if (typeof endereco !== 'object' || endereco === null) {
            reject(new Error(`Porta ${porta} em uso. Feche a outra instância do app e tente de novo.`))
            return
          }
          instancia.porta = endereco.port
          instancia.servidor = s
          resolve()
        })
        s.on('error', (erro: NodeJS.ErrnoException) => {
          if (erro.code === 'EADDRINUSE') {
            reject(new Error(`Porta ${porta} em uso. Feche a outra instância do app e tente de novo.`))
            return
          }
          reject(erro)
        })
      }),
    // executor-jobs · D-6 · Ordem: 1) o executor aborta o job em execução e espera os workers
    // (o job fica 'interrompido'); 2) C-10 (`ao_fechar_aplicacao`) e fecha o banco; 3) fecha o
    // HTTP. Fechar o banco antes de esperar os workers lança erro de banco fechado.
    parar: async () => {
      if (timer_limpeza) clearInterval(timer_limpeza)
      timer_limpeza = null
      parar_retencao_radar?.()
      parar_retencao_radar = null
      await executor.parar()
      // endurecer-app · D10 · Encerra o ComfyUI que esta API lançou (registro vazio = não toca em nada).
      await encerrar_comfyui()
      // vozes-gratis · 2.5 · Encerra o motor do VoxCPM2 e desliga o provedor (se ainda for o desta instância).
      motor_voxcpm.encerrar()
      if (provedor_voxcpm_atual() === provedor_voxcpm) definir_provedor_voxcpm(null)
      ao_fechar_aplicacao(banco, relogio.agora())
      banco.close()
      const s = instancia.servidor
      if (s) await new Promise<void>((resolve) => s.close(() => resolve()))
    },
  }
  return instancia
}

// F0 · T-14 · Auxiliar de dev (especificação: C-13 usa inventário fake injetável):
// GANGOY_FAKE_GPS=1 → duas GPUs fake no perfil, para verificar a tela em máquina
// sem inventário visível (CI, GPU ainda sem listagem real). CPU/RAM seguem reais.
// ativar-cuda-gpu · T-4.1: sem a flag o boot CAI na detecção real (nvidia-smi) —
// foi esse fallback ausente que devolvia gpus:[] e travava o auto-início em
// "sem_gpu" na máquina com GPU. O fake agora serve só a CI/dev sem GPU.
export function fonte_recursos_dev(): FonteRecursos {
  const fake = process.env.GANGOY_FAKE_GPS === '1'
  return {
    listar_gpus: () =>
      fake
        ? [
            { nome: 'NVIDIA GPU (fake A)', vram_total_gb: 12, vram_livre_gb: 9 },
            { nome: 'NVIDIA GPU (fake B)', vram_total_gb: 8, vram_livre_gb: 5 },
          ]
        : fonte_sistema.listar_gpus(),
    informar_cpu: fonte_sistema.informar_cpu,
    informar_ram: fonte_sistema.informar_ram,
    // ativar-cuda-gpu · T-0.2 (D-4): com GANGOY_FAKE_GPS=1 o driver fake tem
    // cuda_umd para o hook de auto-início achar GPU e tentar CUDA; sem flag →
    // driver real (nvidia-smi), que alimenta a escolha de wheels do torch.
    informar_driver: () => (fake ? { versao: '0.0.0', cuda_umd: '13.5' } : fonte_sistema.informar_driver()),
  }
}

// kits-e-motores · 3.1/3.2 (D6) · Lista efetiva de placas do ComfyUI (env > `gpus_comfyui` > padrão).
function placas_comfyui(config: Config, banco: DatabaseSync, fonte: FonteRecursos): string[] {
  const gpus = config.gpu_comfyui_fixa ? [] : fonte.listar_gpus()
  return gpus_comfyui_efetivas(config, obter_config(banco, CHAVE_GPUS_COMFYUI), gpus)
}

// auto-abrir-comfyui · T-3.1 (D-4, D-5): probes reais do auto-início no boot.
// D-4: spawn com o Python embutido (ferramentas/python/python.exe) e cwd no
// repo (ferramentas/comfyui/) — sem Python, console.warn em pt-BR e nada.
// D-3: detached + stdio ignore + unref() — o PID é registrado e a parar() da API encerra a árvore (endurecer-app D10).
// D-7 (C-4): sem GPU utilizável → 'indisponivel' e auto_ligar_comfyui não spawn.
export function probes_auto_ligar_reais(
  fonte_recursos: FonteRecursos,
  config: Config = config_padrao(),
  placas: () => string[] = () => ['0'],
): ProbesAutoLigarComfyUI {
  const real = probes_reais()
  return {
    // D-2: health check antes do spawn (GET /system_stats, timeout curto).
    saude: (porta) => verificar_saude(`http://127.0.0.1:${porta}`),
    // D-4: o spawn só acontece quando repo + dependências pip passam.
    repo_presente: real.comfyui_repo_presente,
    deps_ok: real.comfyui_deps_ok,
    // D-7: a GPU com maior VRAM livre define a classe de movimento da matriz.
    classe_movimento: async () => {
      const gpus = fonte_recursos.listar_gpus()
      if (gpus.length === 0) return 'indisponivel'
      const maior = gpus.reduce((a, b) => (b.vram_livre_gb > a.vram_livre_gb ? b : a))
      return sugerir(maior.vram_livre_gb).movimento
    },
    // kits-e-motores · D6: lista efetiva lida a cada início (tela Sistema vale no próximo start).
    placas: async () => placas(),
    iniciar_processo: (args, opts) => {
      const caminho_python = config.caminho_python
      if (!existsSync(caminho_python)) {
        console.warn('[api] Python embutido ausente: ComfyUI não iniciado. Instale pela tela Ferramentas.')
        return
      }
      // movimento-real-comfyui · D9: opts.env (CUDA_DEVICE_ORDER) mescla com o ambiente do processo.
      const filho = spawn(caminho_python, args, {
        cwd: config.dir_comfyui,
        detached: true,
        stdio: 'ignore',
        env: { ...process.env, ...(opts.env as NodeJS.ProcessEnv | undefined) },
      })
      filho.unref()
      // O PID volta para o auto-início, que o registra pela porta (processo_comfyui).
      return filho.pid
    },
    aguardar_ms: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }
}

// migrar-workspace · D7 · Reinício real: sai com 75 depois de a resposta HTTP ir embora.
const CODIGO_REINICIO = 75
function reiniciar_processo(): void {
  setImmediate(() => process.exit(CODIGO_REINICIO))
}

// Execução direta (CLI em dev): tsx backend/nucleo/servidor.ts
// auto-abrir-comfyui · T-3.1 (D-1, D-5): auto_iniciar_comfyui controla o hook
// de auto-início após o listen — objeto = probes injetadas (testes),
// false = desligado, undefined = probes reais (padrão do CLI em dev).
export function iniciar_servidor(opcoes?: {
  porta?: number
  caminho_banco?: string
  auto_iniciar_comfyui?: false | ProbesAutoLigarComfyUI
}): Promise<InstanciaServidor> {
  // migrar-workspace · 2.1 (D2) · Sem caminho explícito, o banco vem do ponteiro (ou da unificação/padrão).
  const boot = opcoes?.caminho_banco === undefined ? resolver_banco_boot(config_padrao()) : null
  const caminho = opcoes?.caminho_banco ?? boot?.caminho_banco ?? caminho_banco_padrao()
  const porta = opcoes?.porta ?? PORTA_PADRAO
  const fonte = fonte_recursos_dev()
  const probes_sonda = probes_reais()
  const deps_permissoes = deps_permissoes_reais(
    () => ({ ffmpeg: probes_sonda.ffmpeg_binario(), python: probes_sonda.python_binario() }),
    config_padrao().raiz_app,
  )
  // endurecer-app · D6/D7 · O boot real nunca sobe sem token: usa o do ambiente ou gera um e o imprime.
  const config = config_padrao()
  const token = config.token ?? randomBytes(32).toString('hex')
  if (config.token === null) console.log(`[api] Token de sessão (dev): ${token}`)
  // kits-e-motores · 3.7 · Probes do ComfyUI (injetadas ou reais), também usadas no reinício após instalar nó.
  const probes_comfyui = (): ProbesAutoLigarComfyUI =>
    opcoes?.auto_iniciar_comfyui ||
    probes_auto_ligar_reais(fonte, config_padrao(), () => placas_comfyui(config_padrao(), inst.banco, fonte))
  // vozes-padrao · D10 · Sonda do VoxCPM2 em cache; o motivo da última sonda vira o aviso do catálogo.
  let motivo_voxcpm: string | null = null
  const pronto_voxcpm = sonda_em_cache(async () => {
    const sonda = await sondar_voxcpm(deps_voz_local_reais())
    motivo_voxcpm = sonda.motivo
    return sonda.estado === 'pronto'
  }, 60_000)
  const inst = criar_servidor({ caminho_banco: caminho, porta, fonte_recursos: fonte, deps_permissoes, seguranca: { token, origens: config.origens_permitidas }, checador_versoes: criar_checador_versoes_real(), sondar: sondar_padrao, dir_dados: config.dir_dados, reiniciar: reiniciar_processo, deps_kits: { apos_instalar_no: (no) => aviso_apos_instalar_no(no, probes_comfyui()) }, comfyui_placas: opcoes?.auto_iniciar_comfyui === false ? undefined : { probes: probes_comfyui }, deps_voz_local: { semear_padrao: true, pronto: pronto_voxcpm, motivo: () => motivo_voxcpm, pronto_transcritor: sonda_em_cache(async () => (await sondar_transcritor(deps_voz_local_reais())).estado === 'pronto', 60_000) } })
  if (boot !== null) concluir_boot(inst.banco, config, boot)
  return inst.iniciar().then(() => {
    console.log(`[api] ${NOME_APLICACAO} API disponível em http://127.0.0.1:${inst.porta}`)
    // D-1: fire-and-forget após o listen — o boot nem bloqueia nem quebra se
    // o ComfyUI não subir (o .catch abaixo garante: só log pt-BR).
    if (opcoes?.auto_iniciar_comfyui !== false) {
      void auto_ligar_comfyui(probes_comfyui())
        .then((resultado) => {
          for (const i of resultado.instancias) {
            if (i.resultado === 'lancado' || i.resultado === 'ja_ativo') {
              console.log(`[api] ComfyUI da placa ${i.placa} ativo em http://127.0.0.1:${i.porta}`)
            } else {
              const motivo = i.resultado === 'sem_repo' ? 'repo' : (i.erro ?? 'desconhecido')
              console.log(`[api] ComfyUI da placa ${i.placa} não subiu (motivo: ${motivo}). Veja o painel Ferramentas.`)
            }
          }
        })
        .catch(() => {
          console.log('[api] ComfyUI não subiu (motivo: desconhecido). Veja o painel Ferramentas.')
        })
    }
    return inst
  })
}

// vozes-gratis · 2.5 · A sonda do VoxCPM2 abre um Python (lenta): o resultado vale `ms` e
// consultas simultâneas dividem a mesma sonda.
export function sonda_em_cache(sonda: () => Promise<boolean>, ms: number, agora: () => number = Date.now): () => Promise<boolean> {
  let valor: { ok: boolean; em: number } | null = null
  let em_curso: Promise<boolean> | null = null
  return async () => {
    if (valor && agora() - valor.em < ms) return valor.ok
    em_curso ??= sonda()
      .catch(() => false)
      .then((ok) => { valor = { ok, em: agora() }; return ok })
      .finally(() => { em_curso = null })
    return em_curso
  }
}

const rodando_pelo_cli = process.argv[1]?.endsWith('servidor.ts') ?? false
if (rodando_pelo_cli) {
  iniciar_servidor()
    .then((inst) => {
      // corrigir-lora-shutdown · T-2.1 (D-2): SIGINT/SIGTERM encerram o app de
      // forma limpa — parar() interrompe os jobs (C-10) antes de fechar o banco.
      // Segundo sinal sai à força: o handler substitui o do sinal pelo exit
      // direto, então a reentrada nunca pendura o processo.
      for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
        process.on(sinal, () => {
          process.once(sinal, () => process.exit(0))
          inst.parar().finally(() => process.exit(0))
        })
      }
    })
    .catch((erro: unknown) => {
      console.error('[api] Falha ao iniciar o servidor:', erro)
      process.exit(1)
    })
}
