// Bloco "Avançado" do card de cena: pares Imagem/Movimento PT/EN, duração e geração por tipo de mídia.
// Recolhido por padrão (o conteúdo só existe aberto). Controlado pelo card: valores e callbacks por props.
import { Button } from '@/components/ui/button'
import { CampoBilingue, type DirecaoTraducao } from '@/componentes/comum/campo_bilingue'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import type { CampoTraducao } from './cena/use_traducao_cena'
import type { TipoGeracao } from './cena/estado_cena'

export interface AvancadoCenaProps {
  ordem: number
  prompt_pt: string
  prompt: string
  movimento_pt: string
  movimento: string
  duracao: number
  pt_visual_salvo: string | null
  en_visual_salvo: string | null
  pt_mov_salvo: string | null
  en_mov_salvo: string | null
  desatualizada_visual: boolean
  desatualizada_movimento: boolean
  traduzindo_visual: boolean
  traduzindo_movimento: boolean
  opcoes_duracao: number[]
  voz_bloqueada: boolean
  imagem_bloqueada: boolean
  video_bloqueado: boolean
  /** "Falta voz para: ..." no title dos botões de voz e vídeo (voz-exclusiva-personagem · 5.1). */
  motivo_sem_voz?: string
  on_prompt_pt: (v: string) => void
  on_prompt: (v: string) => void
  on_movimento_pt: (v: string) => void
  on_movimento: (v: string) => void
  on_duracao: (v: number) => void
  on_traduzir: (campo: CampoTraducao, direcao: DirecaoTraducao) => void
  on_gerar: (tipo: TipoGeracao) => void
}

export function AvancadoCena(p: AvancadoCenaProps) {
  return (
    <SecaoRecolhivel titulo="Avançado" className="mt-2" testid="avancado">
        <CampoBilingue
          rotulo="Imagem" pt={p.prompt_pt} en={p.prompt} pt_salvo={p.pt_visual_salvo} en_salvo={p.en_visual_salvo}
          desatualizada={p.desatualizada_visual} traduzindo={p.traduzindo_visual} max={400}
          data_testid_base={`cena-${p.ordem}-visual`}
          on_change_pt={p.on_prompt_pt} on_change_en={p.on_prompt} on_traduzir={(d) => p.on_traduzir('visual', d)}
        />
        <CampoBilingue
          rotulo="Movimento" pt={p.movimento_pt} en={p.movimento} pt_salvo={p.pt_mov_salvo} en_salvo={p.en_mov_salvo}
          desatualizada={p.desatualizada_movimento} traduzindo={p.traduzindo_movimento} max={200}
          data_testid_base={`cena-${p.ordem}-movimento`}
          on_change_pt={p.on_movimento_pt} on_change_en={p.on_movimento} on_traduzir={(d) => p.on_traduzir('movimento', d)}
        />
        <CampoSelecao
          id={`cena-${p.ordem}-duracao`} rotulo="Duração (s)" valor={String(p.duracao)} data-testid="campo-duracao"
          opcoes={p.opcoes_duracao.map((n) => ({ valor: String(n), titulo: String(n) }))}
          on_change={(v) => { if (v != null) p.on_duracao(Number(v)) }}
        />
        <div className="flex flex-wrap gap-2">
          <span title={p.motivo_sem_voz}>
            <Button type="button" variant="secondary" disabled={p.voz_bloqueada} data-testid="btn-gerar-voz" onClick={() => p.on_gerar('voz')}>
              Gerar voz
            </Button>
          </span>
          <Button type="button" variant="secondary" disabled={p.imagem_bloqueada} data-testid="btn-gerar-imagem" onClick={() => p.on_gerar('imagem')}>
            Gerar imagem
          </Button>
          <span title={p.motivo_sem_voz}>
            <Button type="button" variant="secondary" disabled={p.video_bloqueado} data-testid="btn-gerar-video" onClick={() => p.on_gerar('video')}>
              Gerar vídeo
            </Button>
          </span>
        </div>
    </SecaoRecolhivel>
  )
}
