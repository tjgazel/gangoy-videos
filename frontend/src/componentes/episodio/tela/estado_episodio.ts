// Estado de mídia por cena na tela de edição do episódio.
import type { Cena, EstadoRender, EstadoVoz } from '@/api'
import type { JobsDaCena } from '@/stores/projeto_atual'
import type { EstadoMidia, EstadoMidias } from '../cena/estado_cena'

const ativo = (j?: { status: string }): boolean => j?.status === 'pendente' || j?.status === 'executando'

// Precedência: gerando > desatualizada > pronta > pendente (a voz ainda checa sem_fala antes).
function derivar(existe: boolean, desatualizada: boolean): EstadoMidia {
  if (desatualizada) return 'desatualizada'
  return existe ? 'pronta' : 'pendente'
}

export function estado_da_cena(
  cena: Cena,
  voz: EstadoVoz | null,
  render: EstadoRender | null,
  jobs: JobsDaCena | undefined,
): EstadoMidias {
  const v = voz?.cenas.find((x) => x.ordem === cena.ordem)
  const r = render?.cenas.find((x) => x.ordem === cena.ordem)
  const sem_fala = !(cena.texto_fala ?? '').trim()
  return {
    voz: ativo(jobs?.voz) ? 'gerando' : sem_fala ? 'sem_fala' : derivar(v?.audio ?? false, v?.desatualizada ?? false),
    imagem: ativo(jobs?.imagem) ? 'gerando' : derivar(r?.imagem ?? false, r?.imagem_desatualizada ?? false),
    video: ativo(jobs?.video) ? 'gerando' : derivar(r?.video ?? false, r?.video_desatualizado ?? false),
  }
}

// Mesma regra do backend (`faixa_duracao` em visuais.ts): Ken Burns 3 a 12 s; movimento 3 a 6 s.
export function faixa_duracao_modo(modo: string | undefined): { min: number; max: number } {
  return modo === 'ken_burns' ? { min: 3, max: 12 } : { min: 3, max: 6 }
}

// Selo único do card: mensagem do job com erro e progresso (%) do job ativo; nulos quando não há.
export function erro_e_progresso_da_cena(jobs: JobsDaCena | undefined): { erro: string | null; progresso: number | null } {
  const lista = [jobs?.voz, jobs?.imagem, jobs?.video]
  const com_erro = lista.find((j) => j?.status === 'erro')
  const rodando = lista.find((j) => ativo(j) && typeof j?.progresso === 'number')
  return { erro: com_erro ? (com_erro.mensagem ?? 'Falha na geração.') : null, progresso: rodando?.progresso ?? null }
}

// Mesma regra do backend (montagem.audio_exigido): fala (ou descrição) não vazia exige áudio.
export function audio_exigido(texto_fala: string | null | undefined, descricao: string): boolean {
  return (texto_fala ?? descricao).trim() !== ''
}
