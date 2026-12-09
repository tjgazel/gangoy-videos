// Grade de cenas editáveis do episódio, com o filtro "Só pronúncia a revisar" (vozes-gratis 4.3): só aparece
// quando há cenas a revisar; se a contagem zerar com o filtro ligado (cenas regeradas), volta a mostrar tudo.
// Os dados de mídia chegam por props; salvar, gerar e pedir à IA sobem por callback (a tela faz as chamadas).
import { useState } from 'react'
import { url_midia, type Cena, type EstadoRender, type EstadoVoz, type PreviaCena, type UsoVoz, type Voz } from '@/api'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { JobsDaCena } from '@/stores/projeto_atual'
import { CardCenaEdicao } from '../card_cena_edicao'
import type { EstadoMidias, TipoGeracao } from '../cena/estado_cena'
import type { CamposCena } from '../cena/use_campos_cena'
import { audio_exigido, erro_e_progresso_da_cena } from './estado_episodio'

export interface GradeCenasProps {
  projeto_id: string
  cenas: Cena[]
  falantes: string[]
  estados: Record<number, EstadoMidias>
  jobs_cena: Record<number, JobsDaCena>
  voz: EstadoVoz | null
  render: EstadoRender | null
  previas: PreviaCena[]
  uso: UsoVoz[]
  vozes: Voz[]
  faixa: { min: number; max: number }
  salvando: number | null
  on_salvar: (ordem: number, campos: CamposCena) => void
  on_gerar: (ordem: number, tipo: TipoGeracao) => void
  on_pedir_ia: (ordem: number) => void
}

// Voz que dublou a cena: a do dono (narrador ou personagem) no uso de vozes do projeto.
function voz_usada(falante: string | null | undefined, uso: UsoVoz[], vozes: Voz[]): string | null {
  const nome = (falante ?? '').trim()
  const dono = !nome || nome === 'narrador' ? 'narrador' : nome
  const voz_id = uso.find((u) => u.dono === dono || u.nome === dono)?.voz ?? null
  // Mostra o nome amigável da voz ("Pm Alex"); sem a lista, fica o id.
  return voz_id ? (vozes.find((v) => v.id === voz_id)?.nome ?? voz_id) : null
}

export function GradeCenas(p: GradeCenasProps) {
  const [so_revisar, setSoRevisar] = useState(false)
  const a_revisar = p.cenas.filter((c) => c.pronuncia_estado === 'revisar')
  const visiveis = so_revisar && a_revisar.length > 0 ? a_revisar : p.cenas

  return (
    <>
      {a_revisar.length > 0 && (
        <div className="mt-4 flex items-center gap-2" data-testid="filtro-pronuncia">
          <Switch id="filtro-pronuncia" checked={so_revisar} onCheckedChange={setSoRevisar} />
          <Label htmlFor="filtro-pronuncia">Só pronúncia a revisar ({a_revisar.length})</Label>
        </div>
      )}
      {p.cenas.length > 0 && (
        <div className="my-4 grid grid-cols-[repeat(auto-fill,minmax(440px,1fr))] gap-4" data-testid="grade-cenas">
          {visiveis.map((c) => {
            const r = p.render?.cenas.find((x) => x.ordem === c.ordem) ?? null
            const selo = erro_e_progresso_da_cena(p.jobs_cena[c.ordem])
            return (
              <CardCenaEdicao
                key={c.ordem}
                cena={c}
                falantes={p.falantes}
                // Mesma URL das etapas (url_midia + versão por mtime); sem imagem, sem URL.
                imagem_url={r?.imagem ? url_midia(p.projeto_id, `cena_${c.ordem}/imagem.png`, r.imagem_atualizada_em) : null}
                estado={p.estados[c.ordem]}
                salvando={p.salvando === c.ordem}
                estado_render_cena={r}
                estado_voz_cena={p.voz?.cenas.find((x) => x.ordem === c.ordem) ?? null}
                voz_usada={voz_usada(c.falante, p.uso, p.vozes)}
                audio_exigido={audio_exigido(c.texto_fala, c.descricao)}
                previa={p.previas.find((x) => x.ordem === c.ordem) ?? null}
                erro={selo.erro}
                progresso={selo.progresso}
                duracao_min={p.faixa.min}
                duracao_max={p.faixa.max}
                on_salvar={(campos) => p.on_salvar(c.ordem, campos)}
                on_gerar={(tipo) => p.on_gerar(c.ordem, tipo)}
                on_pedir_ia={() => p.on_pedir_ia(c.ordem)}
              />
            )
          })}
        </div>
      )}
    </>
  )
}
