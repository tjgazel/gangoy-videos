// vozes-das-referencias · 5.2 e 5.3 · Diálogo "Criar voz pelas referências": perfil da referência escolhida,
// correção de gênero, idade e sotaque, aviso de áudio narrado, "Gerar" e a lista "Vozes do canal" (cópia).
// Persistente: só fecha por "Fechar" ou quando a voz fica pronta (o pai fecha).
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { RespostaNarradoresReferencias, SotaqueNarrador } from '@compartilhado/contratos/narrador'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { linhas_narrador } from '@/componentes/referencias/formatacao'
import { CamposGeneroFaixa, type FaixaVoz, type GeneroVoz } from './campos_genero_faixa'
import type { use_voz_narrador } from './use_voz_narrador'

const SOTAQUES: Record<'pt' | 'en', { valor: SotaqueNarrador; titulo: string }[]> = {
  pt: [{ valor: 'brasileiro', titulo: 'Brasileiro' }, { valor: 'europeu', titulo: 'Europeu' }],
  en: [{ valor: 'americano', titulo: 'Americano' }, { valor: 'britanico', titulo: 'Britânico' }],
}

export interface DialogoVozNarradorProps {
  dados: RespostaNarradoresReferencias
  voz: ReturnType<typeof use_voz_narrador>
  on_fechar: () => void
}

export function DialogoVozNarrador({ dados, voz, on_fechar }: DialogoVozNarradorProps) {
  const [ref_id, set_ref_id] = useState(dados.perfis[0]?.referencia_id ?? null)
  const escolhida = dados.perfis.find((x) => x.referencia_id === ref_id) ?? dados.perfis[0] ?? null
  const perfil = escolhida?.perfil ?? null
  // Correções do usuário por referência; sem correção vale o que o perfil mediu.
  const [genero, set_genero] = useState<{ ref: string | null; v: GeneroVoz | null } | null>(null)
  const [faixa, set_faixa] = useState<FaixaVoz>('adulto')
  const [sotaque, set_sotaque] = useState<{ ref: string | null; v: SotaqueNarrador } | null>(null)

  const genero_valor = (genero?.ref === escolhida?.referencia_id ? genero?.v : undefined) ?? perfil?.genero ?? null
  const opcoes_sotaque = SOTAQUES[dados.idioma]
  const sotaque_valor =
    (sotaque?.ref === escolhida?.referencia_id ? sotaque?.v : undefined)
    ?? opcoes_sotaque.find((x) => x.valor === perfil?.sotaque)?.valor ?? opcoes_sotaque[0]!.valor
  const sem_genero = !!escolhida && !genero_valor
  const pode_gerar = !!escolhida && !sem_genero && !voz.gerando

  function gerar() {
    if (!escolhida || !genero_valor) return
    void voz.gerar({ referencia_id: escolhida.referencia_id, genero: genero_valor, faixa_etaria: faixa, sotaque: sotaque_valor })
  }

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-[680px]" data-testid="dialogo-voz-narrador"
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex-row items-center justify-between">
          <DialogTitle>Criar voz pelas referências</DialogTitle>
          <Button type="button" variant="ghost" size="sm" disabled={voz.gerando} data-testid="btn-fechar-voz-narrador" onClick={on_fechar}>
            Fechar
          </Button>
        </DialogHeader>

        {escolhida && perfil && (
          <div className="grid gap-3">
            {dados.perfis.length > 1 && (
              <CampoSelecao
                id="voz-narrador-referencia" rotulo="Referência" valor={escolhida.referencia_id}
                opcoes={dados.perfis.map((x) => ({ valor: x.referencia_id, titulo: x.referencia_nome }))}
                on_change={(v) => v && set_ref_id(v)} disabled={voz.gerando}
              />
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="perfil-voz-narrador">
              {linhas_narrador(perfil).map((l) => (
                <div key={l.rotulo} className="contents">
                  <dt className="text-muted-foreground">{l.rotulo}</dt>
                  <dd>{l.valor}</dd>
                </div>
              ))}
            </dl>
            <CamposGeneroFaixa
              prefixo="voz-narrador" genero={genero_valor} faixa={faixa}
              on_genero={(v) => set_genero({ ref: escolhida.referencia_id, v })} on_faixa={(v) => set_faixa(v ?? 'adulto')}
            />
            <CampoSelecao
              id="voz-narrador-sotaque" rotulo="Sotaque" valor={sotaque_valor} opcoes={opcoes_sotaque}
              on_change={(v) => v && set_sotaque({ ref: escolhida.referencia_id, v: v as SotaqueNarrador })} disabled={voz.gerando}
            />
            {sem_genero && (
              <p className="text-sm text-destructive" data-testid="aviso-genero-voz-narrador">
                Escolha o gênero da voz: a altura medida não bastou para definir.
              </p>
            )}
            {dados.tem_audio_narrado && (
              <p className="text-sm text-amber-600" data-testid="aviso-audio-narrado">
                Esta série já tem áudio narrado. Trocar a voz do narrador deixa essas cenas desatualizadas.
              </p>
            )}
            <div className="flex justify-end">
              <Button type="button" disabled={!pode_gerar} data-testid="btn-gerar-voz-narrador" onClick={gerar}>
                {voz.gerando && <LoaderCircle className="animate-spin" />}
                {voz.gerando ? 'Gerando voz…' : 'Gerar'}
              </Button>
            </div>
          </div>
        )}

        {dados.vozes_do_canal.length > 0 && (
          <section className="grid gap-2" data-testid="vozes-do-canal">
            <h3 className="text-sm font-medium">Vozes do canal</h3>
            <ul className="grid gap-1">
              {dados.vozes_do_canal.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{v.nome} <span className="text-muted-foreground">({v.serie_titulo})</span></span>
                  <Button type="button" variant="secondary" size="sm" disabled={voz.gerando} onClick={() => void voz.copiar(v.voz_id)}>
                    Usar nesta série
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <AlertaErro erro={voz.erro} testid="erro-voz-narrador" />
      </DialogContent>
    </Dialog>
  )
}
