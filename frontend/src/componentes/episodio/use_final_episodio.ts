// Estado e ações da seção "Vídeo final do episódio": montagem do projeto, job de exportação, arquivos gerados
// e "Abrir pasta". A seção só desenha o que este hook devolve.
import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { ErroApi, exportar_mp4, obter_montagem, url_midia, type EpisodioApi, type EstadoMontagem } from '@/api'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { personagens_sem_voz, useProjetoAtualStore } from '@/stores/projeto_atual'

export interface ErroExport {
  mensagem: string
  sugestao: string | null
  problemas: string[]
  // A exportação foi recusada porque a linha do tempo está desatualizada: a tela oferece "Remontar".
  desatualizada: boolean
}

// Recusa por linha do tempo desatualizada (mensagem, sugestão ou algum problema citam as duas coisas).
function recusa_por_desatualizada(e: { message: string; sugestao?: string; problemas?: { campo: string; mensagem: string }[] }): boolean {
  const problemas = e.problemas ?? []
  if (problemas.some((p) => p.campo === 'linha_do_tempo' && /desatualizad/i.test(p.mensagem))) return true
  const textos = [e.message, e.sugestao ?? '', ...problemas.map((p) => `${p.campo} ${p.mensagem}`)]
  return textos.some((t) => /linha[ _]do[ _]tempo/i.test(t) && /desatualizad/i.test(t))
}

function nome_de(url: string): string {
  return decodeURIComponent(/\/api\/midia\/[^/]+\/([^?]+)/.exec(url)?.[1] ?? url.split('/').pop() ?? '')
}

// `cena_2` + "sem video.mp4" vira "Cena 2 — sem video.mp4".
function linha_problema(p: { campo: string; mensagem: string }): string {
  const m = /^cena_(\d+)$/.exec(p.campo)
  return m ? `Cena ${m[1]} — ${p.mensagem}` : `${p.campo} — ${p.mensagem}`
}

export interface UseFinalEpisodioOpcoes {
  projeto_id: string
  episodio: EpisodioApi
  multi: boolean
  on_exportado?: () => void
}

export function use_final_episodio({ projeto_id, episodio, multi, on_exportado }: UseFinalEpisodioOpcoes) {
  const sem_voz = useProjetoAtualStore(useShallow((s) => personagens_sem_voz(s)))
  // voz-exclusiva-personagem · 5.1 · Sem voz para algum personagem, a exportação responde 409: botão desativado.
  const motivo_sem_voz = sem_voz.length ? `Falta voz para: ${sem_voz.join(', ')}` : undefined
  const [montagem, setMontagem] = useState<EstadoMontagem | null>(null)
  const [enfileirando, setEnfileirando] = useState(false)
  const [erro, setErro] = useState<ErroExport | null>(null)
  const [erro_abrir, setErroAbrir] = useState<string | null>(null)

  const ep = montagem?.episodios.find((e) => e.numero === episodio.numero) ?? null

  const nome_video = multi ? `video_final_ep${episodio.numero}.mp4` : 'video_final.mp4'
  const existe = ep?.final.existe ?? montagem?.final.presente ?? episodio.final.existe
  const desatualizado = ep?.final.desatualizado ?? episodio.final.desatualizado
  const duracao_s = ep?.duracao_s ?? episodio.duracao_s
  const lufs = ep?.final.lufs ?? (multi ? undefined : montagem?.final.lufs) ?? null
  const arquivo_video = ep?.final.url ? nome_de(ep.final.url) : nome_video
  const src_video = url_midia(projeto_id, arquivo_video, montagem?.final.criado_em)

  const arq = ep?.final.arquivos ?? (multi ? undefined : montagem?.final.arquivos)
  const arquivos = [
    { testid: 'arquivo-srt', rotulo: 'Legenda (.srt)', url: arq?.legenda_srt },
    { testid: 'arquivo-vtt', rotulo: 'Legenda (.vtt)', url: arq?.legenda_vtt },
    { testid: 'arquivo-audio', rotulo: 'Áudio (.m4a)', url: arq?.audio },
  ].flatMap((i) => (i.url ? [{ testid: i.testid, rotulo: i.rotulo, arquivo: nome_de(i.url), url: url_midia(projeto_id, nome_de(i.url)) }] : []))

  // Caminho absoluto do vídeo: a pasta do `final.caminho` do projeto + o nome do arquivo do episódio.
  const base = montagem?.final.caminho
  const i_barra = base ? Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\')) : -1
  const caminho = base ? (i_barra < 0 ? arquivo_video : `${base.slice(0, i_barra + 1)}${arquivo_video}`) : null
  const pode_abrir = typeof window.gangoy?.abrir_pasta === 'function'

  // Job mais recente da exportação deste episódio (referência exata).
  const referencia = multi ? `export:${projeto_id}:ep_${episodio.numero}` : `export:${projeto_id}:final`
  const jobs = use_jobs_de({ projeto_id, tipo: 'export', referencia })
  let job: JobFila | undefined
  for (const j of jobs) {
    if (j.referencia === referencia && (!job || (j.criado_em ?? 0) >= (job.criado_em ?? 0))) job = j
  }
  const exportando = enfileirando || job?.status === 'pendente' || job?.status === 'executando'

  useEffect(() => {
    let ativo = true
    obter_montagem(projeto_id)
      .then((m) => ativo && setMontagem(m))
      .catch(() => {
        // sem montagem: a seção segue com os dados do episódio; o próximo carregamento corrige
      })
    return () => {
      ativo = false
    }
  }, [projeto_id])

  // Ao concluir o job (e só na transição), recarrega a montagem e avisa a tela.
  const status = job?.status
  const anterior = useRef(status)
  const aviso = useRef(on_exportado)
  aviso.current = on_exportado
  useEffect(() => {
    if (status === 'concluido' && anterior.current !== 'concluido') {
      void obter_montagem(projeto_id).then(setMontagem, () => {})
      aviso.current?.()
    }
    anterior.current = status
  }, [status, projeto_id])

  async function exportar(): Promise<void> {
    setErro(null)
    setEnfileirando(true)
    try {
      if (multi) await exportar_mp4(projeto_id, episodio.numero)
      else await exportar_mp4(projeto_id)
    } catch (e: unknown) {
      if (e instanceof ErroApi) setErro({ mensagem: e.message, sugestao: e.sugestao ?? null, problemas: (e.problemas ?? []).map(linha_problema), desatualizada: recusa_por_desatualizada(e) })
      else setErro({ mensagem: e instanceof Error ? e.message : 'Falha ao exportar o vídeo final.', sugestao: null, problemas: [], desatualizada: false })
    } finally {
      setEnfileirando(false)
    }
  }

  function cancelar(): void {
    if (!job) return
    useFilaStore.getState().cancelar(job.id).catch((e: unknown) => {
      setErro({ mensagem: e instanceof Error ? e.message : 'Não foi possível cancelar a exportação.', sugestao: null, problemas: [], desatualizada: false })
    })
  }

  async function abrir_pasta(): Promise<void> {
    setErroAbrir(null)
    if (!caminho) return
    const r = await window.gangoy?.abrir_pasta?.(caminho)
    if (r && !r.ok) setErroAbrir(r.erro ?? 'Não foi possível abrir a pasta.')
  }

  return {
    erro, limpar_erro: () => setErro(null), erro_abrir, lufs, duracao_s, motivo_sem_voz, exportando, existe, job, desatualizado,
    src_video, arquivos, pode_abrir, exportar, cancelar, abrir_pasta,
  }
}
