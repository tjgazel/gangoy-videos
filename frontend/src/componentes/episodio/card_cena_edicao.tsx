// Card de edição de uma cena: campos editáveis, selo único das mídias e ações. Salvar, gerar e pedir_ia
// sobem por callback; a tradução dos pares PT/EN e "Gerar cena" chamam a API em hooks/subcomponentes.
// Props: `cena`, `falantes` (opções), `imagem_url` (fallback sem mídia), `estado` (por tipo de mídia),
// `salvando`; mídia opcional (`estado_render_cena`, `estado_voz_cena`, `voz_usada`, `audio_exigido`, `previa`);
// selo único (`erro`, `progresso`, vindos dos jobs da cena) e faixa de duração (`duracao_min`/`duracao_max`).
// Callbacks: `on_salvar(campos)` só com os campos alterados, `on_gerar(tipo)`, `on_pedir_ia()`.
import { useShallow } from 'zustand/react/shallow'
import type { Cena, EstadoRender, EstadoVoz, PreviaCena } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Textarea } from '@/components/ui/textarea'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { personagens_sem_voz, useProjetoAtualStore } from '@/stores/projeto_atual'
import { cn } from '@/lib/utils'
import { AvancadoCena } from './avancado_cena'
import { AvisoPronuncia } from './aviso_pronuncia'
import { MidiaCena } from './midia_cena'
import { ReferenciasCena } from './referencias_cena'
import { AcoesCena } from './cena/acoes_cena'
import {
  CLASSE_SELO, opcoes_de_duracao, opcoes_de_falante, rotulo_do_selo, selo_da_cena,
  type EstadoMidias, type TipoGeracao,
} from './cena/estado_cena'
import { use_campos_cena, type CamposCena } from './cena/use_campos_cena'
import { use_traducao_cena } from './cena/use_traducao_cena'

export type { EstadoMidia, TipoGeracao } from './cena/estado_cena'
export type { CamposCena } from './cena/use_campos_cena'

export interface CardCenaEdicaoProps {
  cena: Cena
  falantes: string[]
  imagem_url: string | null
  estado: EstadoMidias
  salvando?: boolean
  estado_render_cena?: EstadoRender['cenas'][number] | null
  estado_voz_cena?: EstadoVoz['cenas'][number] | null
  voz_usada?: string | null
  audio_exigido?: boolean
  previa?: PreviaCena | null
  erro?: string | null
  progresso?: number | null
  duracao_min?: number
  duracao_max?: number
  on_salvar: (campos: CamposCena) => void
  on_gerar: (tipo: TipoGeracao) => void
  on_pedir_ia: () => void
}

export function CardCenaEdicao(p: CardCenaEdicaoProps) {
  const { cena, estado } = p
  const { valores, alterados, tem_alteracoes, definir } = use_campos_cena(cena)
  const { traduzindo, traduzir } = use_traducao_cena(cena.projeto_id, cena.ordem)
  const sem_voz = useProjetoAtualStore(useShallow(personagens_sem_voz))
  const motivo_sem_voz = sem_voz.length ? `Falta voz para: ${sem_voz.join(', ')}` : undefined

  const selo = selo_da_cena(estado, p.erro)
  // Sem voz para algum personagem, voz, vídeo e mídia da cena ficam bloqueados (409 no backend); a imagem
  // continua liberada. Gerar com edições não salvas usaria o texto antigo do banco: salve antes.
  const voz_bloqueada = estado.voz === 'sem_fala' || estado.voz === 'gerando' || tem_alteracoes || !!motivo_sem_voz
  const imagem_bloqueada = estado.imagem === 'gerando' || tem_alteracoes
  const video_bloqueado = estado.imagem !== 'pronta' || estado.video === 'gerando' || tem_alteracoes || !!motivo_sem_voz
  const tem_midia = !!(p.estado_render_cena || p.estado_voz_cena)

  return (
    <Card className="mb-3" data-testid={`card-cena-${cena.ordem}`}>
      <CardHeader>
        <CardTitle className="text-base">Cena {cena.ordem}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {tem_midia ? (
          <MidiaCena
            projeto_id={cena.projeto_id} ordem={cena.ordem} estado_render={p.estado_render_cena}
            estado_voz={p.estado_voz_cena} voz_usada={p.voz_usada} audio_exigido={p.audio_exigido}
            previa={p.previa} fala={valores.fala}
          />
        ) : p.imagem_url ? (
          <img src={p.imagem_url} alt="Imagem da cena" className="aspect-video w-full rounded object-cover" data-testid="cena-imagem" />
        ) : (
          <div className="flex aspect-video items-center justify-center rounded bg-muted text-muted-foreground" data-testid="cena-sem-imagem">
            Sem imagem
          </div>
        )}
        <ReferenciasCena estado={p.estado_render_cena} />
        <div>
          <Badge className={cn('mt-1', CLASSE_SELO[selo])} data-testid="estado-cena">{rotulo_do_selo(selo, p.erro, p.progresso)}</Badge>
          <AvisoPronuncia cena={cena} />
        </div>
        <CampoFormulario rotulo="Fala (legenda)" id={`cena-${cena.ordem}-fala`} ajuda={`${valores.fala.length} / 600`}>
          <Textarea rows={2} value={valores.fala} data-testid="campo-fala" onChange={(e) => definir('fala', e.target.value)} />
        </CampoFormulario>
        <CampoSelecao
          id={`cena-${cena.ordem}-falante`} rotulo="Falante" valor={valores.falante} data-testid="campo-falante"
          opcoes={opcoes_de_falante(p.falantes, valores.falante).map((f) => ({ valor: f, titulo: f }))}
          on_change={(v) => { if (v != null) definir('falante', v) }}
        />
        <AvancadoCena
          ordem={cena.ordem} prompt_pt={valores.prompt_pt} prompt={valores.prompt}
          movimento_pt={valores.movimento_pt} movimento={valores.movimento} duracao={valores.duracao}
          pt_visual_salvo={cena.prompt_visual_pt ?? null} en_visual_salvo={cena.prompt_visual ?? null}
          pt_mov_salvo={cena.prompt_movimento_pt ?? null} en_mov_salvo={cena.prompt_movimento ?? null}
          desatualizada_visual={cena.traducao_desatualizada?.visual ?? false}
          desatualizada_movimento={cena.traducao_desatualizada?.movimento ?? false}
          traduzindo_visual={traduzindo('visual')} traduzindo_movimento={traduzindo('movimento')}
          opcoes_duracao={opcoes_de_duracao(cena.duracao_s, p.duracao_min, p.duracao_max)}
          voz_bloqueada={voz_bloqueada} imagem_bloqueada={imagem_bloqueada} video_bloqueado={video_bloqueado}
          motivo_sem_voz={motivo_sem_voz}
          on_prompt_pt={(v) => definir('prompt_pt', v)} on_prompt={(v) => definir('prompt', v)}
          on_movimento_pt={(v) => definir('movimento_pt', v)} on_movimento={(v) => definir('movimento', v)}
          on_duracao={(v) => definir('duracao', v)} on_traduzir={(campo, dir) => void traduzir(campo, dir)}
          on_gerar={p.on_gerar}
        />
      </CardContent>
      <CardFooter>
        <AcoesCena
          projeto_id={cena.projeto_id} ordem={cena.ordem} selo={selo} tem_alteracoes={tem_alteracoes}
          salvando={p.salvando} motivo_sem_voz={motivo_sem_voz}
          on_salvar={() => p.on_salvar({ ...alterados })} on_pedir_ia={p.on_pedir_ia}
        />
      </CardFooter>
    </Card>
  )
}
