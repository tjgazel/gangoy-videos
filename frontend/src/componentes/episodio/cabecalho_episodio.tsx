// Cabeçalho do episódio: título, navegação entre episódios, resumo dos passos e geração. "Gerar episódio inteiro"
// é o botão principal; os botões por tipo ficam em "Avançado"; "Assistir episódio" abre o player em tela cheia.
// Sem cenas, mostra o resumo/momentos (ou o trecho do documento) e "Gerar este episódio" (`CabecalhoSemCenas`).
// O 409 `prompt_sem_ingles` vira o aviso de traduções. Props: `projeto_id`, `episodio`, `total_episodios`,
// `anterior_concluido`, `progresso` (contagens por mídia) e `pesos_video_ok`.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import type { EpisodioApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { Button } from '@/components/ui/button'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { personagens_sem_voz, useProjetoAtualStore } from '@/stores/projeto_atual'
import { AvisoSemIngles } from './aviso_sem_ingles'
import { AvisoSemVoz } from './aviso_sem_voz'
import { PlayerEpisodio } from './player_episodio'
import { CabecalhoSemCenas } from './tela/cabecalho_sem_cenas'
import { use_geracao_episodio } from './tela/use_geracao_episodio'
import type { ProgressoEpisodio } from './tela/use_derivados_episodio'

export interface CabecalhoEpisodioProps {
  projeto_id: string
  episodio: EpisodioApi
  total_episodios: number
  anterior_concluido: boolean
  progresso: ProgressoEpisodio
  pesos_video_ok: boolean
}

export function CabecalhoEpisodio({ projeto_id, episodio, total_episodios, anterior_concluido, progresso, pesos_video_ok }: CabecalhoEpisodioProps) {
  const navigate = useNavigate()
  // voz-exclusiva-personagem · 5.1 · Sem voz para algum personagem, áudio e vídeo ficam bloqueados (409).
  const sem_voz = useProjetoAtualStore(useShallow((s) => personagens_sem_voz(s)))
  const motivo_sem_voz = sem_voz.length ? `Falta voz para: ${sem_voz.join(', ')}` : undefined
  const g = use_geracao_episodio(projeto_id, episodio.numero)
  const [confirmando, setConfirmando] = useState(false)
  const [assistindo, setAssistindo] = useState(false)
  const [avancado, setAvancado] = useState(false)

  const numero = episodio.numero
  const estado_final = !episodio.final?.existe ? 'pendente' : episodio.final.desatualizado ? 'desatualizado' : 'pronto'
  // Vídeo: precisa dos pesos e de alguma cena com imagem e sem vídeo.
  const pode_videos = pesos_video_ok && progresso.imagens_prontas > progresso.videos_prontos
  const ir = (delta: number) => void navigate(`/projetos/${projeto_id}/episodios/${numero + delta}`)
  const regerar = () => {
    setConfirmando(false)
    void g.gerar_cenas()
  }

  return (
    <section data-testid="cabecalho-episodio">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label="Episódio anterior"
          disabled={numero <= 1} data-testid="ep-anterior" onClick={() => ir(-1)}
        >
          <ChevronLeft />
        </Button>
        <h2 className="text-lg font-medium" data-testid="ep-titulo">Episódio {numero} · {episodio.titulo}</h2>
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label="Próximo episódio"
          disabled={numero >= total_episodios} data-testid="ep-seguinte" onClick={() => ir(1)}
        >
          <ChevronRight />
        </Button>
      </div>

      {episodio.cenas === 0 ? (
        <CabecalhoSemCenas
          episodio={episodio} anterior_concluido={anterior_concluido} ocupado={g.ocupado}
          on_gerar_cenas={() => void g.gerar_cenas()} on_regerar={() => setConfirmando(true)}
        />
      ) : (
        <>
          <p className="my-2 text-sm text-muted-foreground" data-testid="ep-resumo-passos">
            {progresso.cenas} cenas · voz {progresso.voz_prontas}/{progresso.voz_total} · imagem {progresso.imagens_prontas}/{progresso.total}
            {' '}· vídeo {progresso.videos_prontos}/{progresso.total} · vídeo final: {estado_final}
          </p>
          <div className="flex flex-wrap gap-2">
            <span title={motivo_sem_voz}>
              <Button type="button" size="sm" disabled={g.ocupado || !!motivo_sem_voz} data-testid="gerar-episodio-inteiro" onClick={() => void g.gerar_midia()}>
                Gerar episódio inteiro
              </Button>
            </span>
            <Button type="button" variant="secondary" size="sm" data-testid="assistir-episodio" onClick={() => setAssistindo(true)}>Assistir episódio</Button>
            <Button type="button" variant="ghost" size="sm" disabled={g.ocupado} data-testid="regerar-episodio" onClick={() => setConfirmando(true)}>
              Gerar de novo este episódio
            </Button>
          </div>
          <SecaoRecolhivel
            titulo="Avançado" open={avancado} on_open_change={setAvancado} className="mt-2" testid="avancado-painel"
            testid_gatilho="avancado" className_conteudo="flex flex-wrap gap-2"
          >
              <span title={motivo_sem_voz}>
                <Button type="button" variant="secondary" size="sm" disabled={g.ocupado || !!motivo_sem_voz} data-testid="gerar-vozes" onClick={() => void g.gerar_midia(['voz'])}>
                  Gerar vozes
                </Button>
              </span>
              <Button type="button" variant="secondary" size="sm" disabled={g.ocupado} data-testid="gerar-imagens" onClick={() => void g.gerar_midia(['imagem'])}>
                Gerar imagens
              </Button>
              <span title={motivo_sem_voz}>
                <Button type="button" variant="secondary" size="sm" disabled={g.ocupado || !pode_videos || !!motivo_sem_voz} data-testid="gerar-videos" onClick={() => void g.gerar_midia(['video'])}>
                  Gerar vídeos
                </Button>
              </span>
          </SecaoRecolhivel>
        </>
      )}

      <div className="mt-3 flex flex-col gap-3">
        <AvisoSemVoz />
        {g.sem_ingles && <AvisoSemIngles projeto_id={projeto_id} mensagem={g.sem_ingles} on_concluido={g.limpar_sem_ingles} />}
        <AlertaErro erro={g.erro} testid="ep-erro" />
      </div>

      <Dialog open={assistindo} onOpenChange={setAssistindo}>
        <DialogContent showCloseButton={false} className="h-dvh max-w-none rounded-none p-0 sm:max-w-none">
          <DialogTitle className="sr-only">Assistir episódio</DialogTitle>
          <DialogDescription className="sr-only">Player do episódio {numero}</DialogDescription>
          {assistindo && <PlayerEpisodio projeto_id={projeto_id} n={numero} on_fechar={() => setAssistindo(false)} />}
        </DialogContent>
      </Dialog>

      <DialogoConfirmar
        aberto={confirmando}
        titulo="Gerar de novo este episódio?"
        descricao="As cenas deste episódio e dos seguintes serão apagadas; os episódios seguintes voltam a pendentes e perdem a conclusão."
        texto_confirmar="Gerar de novo"
        testid="dialogo-regerar"
        testid_confirmar="confirmar-regerar"
        testid_cancelar="cancelar-regerar"
        on_confirmar={regerar}
        on_cancelar={() => setConfirmando(false)}
      />
    </section>
  )
}
