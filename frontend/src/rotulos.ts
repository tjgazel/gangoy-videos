// Mapa único de status (job e etapa) -> texto, cor e ícone, e rótulos de jobs.
// chip_status e dock_jobs usam este arquivo.
import {
  mdiAlertCircle,
  mdiCancel,
  mdiCheckCircle,
  mdiCircleOutline,
  mdiLock,
  mdiPauseCircle,
  mdiProgressClock,
  mdiSync,
} from '@mdi/js'

export interface StatusUi {
  texto: string
  cor: string
  icone: string
}

export const STATUS_UI: Record<string, StatusUi> = {
  // status de job
  pendente: { texto: 'Pendente', cor: 'grey', icone: mdiCircleOutline },
  executando: { texto: 'Executando', cor: 'info', icone: mdiSync },
  concluido: { texto: 'Concluído', cor: 'success', icone: mdiCheckCircle },
  erro: { texto: 'Erro', cor: 'error', icone: mdiAlertCircle },
  interrompido: { texto: 'Interrompido', cor: 'warning', icone: mdiPauseCircle },
  // interrompido com `cancelado_em` (executor-jobs): o usuário cancelou, não foi falha.
  cancelado: { texto: 'Cancelado', cor: 'grey', icone: mdiCancel },
  // status de etapa (pendente e erro valem para os dois)
  bloqueada: { texto: 'Bloqueada', cor: 'grey', icone: mdiLock },
  andamento: { texto: 'Em andamento', cor: 'info', icone: mdiProgressClock },
  pronta: { texto: 'Pronta', cor: 'success', icone: mdiCheckCircle },
  // gravação no workspace (permissoes-ferramentas): ok é verde
  ok: { texto: 'Gravação ok', cor: 'success', icone: mdiCheckCircle },
  falhou: { texto: 'Sem gravação', cor: 'error', icone: mdiAlertCircle },
  // estado de instalação de um modelo (seção Modelos)
  instalado: { texto: 'instalado', cor: 'success', icone: mdiCheckCircle },
  ausente: { texto: 'ausente', cor: 'grey', icone: mdiCircleOutline },
  baixando: { texto: 'baixando', cor: 'info', icone: mdiSync },
  // pacote de pesos de movimento com só parte dos arquivos (movimento-real-comfyui)
  parcial: { texto: 'parcial', cor: 'warning', icone: mdiProgressClock },
}

const ROTULOS_JOB: Record<string, string> = {
  gerar_enredo: 'Gerando roteiro',
  extrair_fatos: 'Extraindo os fatos do documento',
  gerar_cenas_episodio: 'Gerando cenas do episódio',
  reescrever_cena: 'Reescrevendo a cena',
  memoria_episodio: 'Escrevendo a memória do episódio',
  replanejar_plano: 'Replanejando os próximos episódios',
  traduzir_campo: 'Traduzindo o prompt',
  traduzir_prompts: 'Completando as traduções',
  sintetizar_voz: 'Sintetizando voz',
  criar_voz_personagem: 'Criando a voz do personagem',
  transcrever_palavras: 'Transcrever falas',
  render_imagem: 'Gerando imagem',
  render_referencia: 'Gerando a referência visual',
  render_video: 'Gerando vídeo',
  render_movimento: 'Gerando movimento',
  exportar: 'Exportando vídeo',
  estudar_video: 'Estudando vídeo de referência',
  resumir_canal: 'Resumindo o canal de referência',
  gerar_formato: 'Gerando formato das referências',
  // pacote-publicacao
  gerar_pacote: 'Gerando o pacote do episódio',
  render_capa: 'Gerando a capa',
  compor_capa: 'Compondo a capa',
  gerar_descricao: 'Gerando descrição e tags',
}

export function rotulo_job(nome: string): string {
  return ROTULOS_JOB[nome] ?? nome
}

const ROTULOS_REFERENCIA: Record<string, string> = { imagem: 'Imagem', video: 'Vídeo', voz: 'Voz' }

// Rótulo amigável de um job pela referência (`<tipo>:<projeto_id>:cena_<ordem>`, `export:<id>:final`);
// sem referência reconhecida, cai no rótulo do nome do job.
export function rotulo_referencia(referencia: string | null, nome: string): string {
  if (nome === 'gerar_enredo' || referencia?.startsWith('enredo:')) return 'Roteiro'
  if (referencia) {
    const partes = referencia.split(':')
    const tipo = partes[0]
    if (tipo === 'export' && partes[partes.length - 1] === 'final') return 'Exportação final'
    const cena = /^cena_(\d+)$/.exec(partes[partes.length - 1] ?? '')
    if (cena && ROTULOS_REFERENCIA[tipo]) return `${ROTULOS_REFERENCIA[tipo]} · cena ${cena[1]}`
  }
  return rotulo_job(nome)
}

