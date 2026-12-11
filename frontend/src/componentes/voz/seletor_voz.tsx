// vozes-femininas · 3.2 · Seletor de voz com prévia: play em cada opção e botão "Ouvir".
// vozes-padrao · 4.4 · Só o VoxCPM2: etiquetas "Padrão", "Design" ou "Clonada" e a faixa etária.
// vozes-padrao · 4.6 · Com `excluir`, cada opção tem uma lixeira: confirma, apaga pela API e chama
// `on_vozes_alteradas` para o pai recarregar a lista. Voz em uso: o backend recusa e a mensagem aparece.
//
// Uso: <SeletorVoz valor={voz} items={vozes} label="Voz" on_change={(id) => ...} />
//  - `valor`: id da voz (com ou sem `voxcpm/`) ou null; `items`: vozes do catálogo (VozSeletor).
//  - `genero`: filtra por gênero (mantém a selecionada de outro gênero no fim).
//  - `dono`, `uso`, `ignorar_episodio`: marcador "Voz de <nome>", "usada por <nome>" e alerta de
//    continuidade (sem bloquear a troca).
//  - `em_uso`: id da voz → "em uso por <nome>"; essas vozes ficam desativadas, menos a atual do dono.
//  - `excluir` + `on_vozes_alteradas`: lixeira por opção.
//  - `data-testid` vai ao campo (combobox); `className`, ao contêiner.
import { useId, useMemo, useState } from 'react'
import { Volume2, LoaderCircle } from 'lucide-react'
import { excluir_voz_local, type IdiomaVoz, type UsoVoz } from '@/api'
import { mesma_voz, normalizar_id_voz, vozes_do_seletor, type GeneroSeletor, type VozSeletor } from '@/componentes/voz/ordem_vozes'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { lista_pt, use_episodios_alerta, type DonoVoz } from './continuidade_voz'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { OpcaoVoz } from './opcao_voz'
import { use_ouvir_voz } from './use_ouvir_voz'

export interface SeletorVozProps {
  valor: string | null | undefined
  items: VozSeletor[]
  label?: string
  disabled?: boolean
  genero?: GeneroSeletor
  // vozes-ampliadas · 4.2 · Idioma do canal da série: mostra só as vozes dele e as sem idioma.
  idioma?: IdiomaVoz | null
  // vozes-automaticas · 4.4 · Série atual: esconde as vozes geradas para outra série.
  projeto_id?: string | null
  dono?: DonoVoz
  uso?: UsoVoz[]
  ignorar_episodio?: number
  excluir?: boolean
  em_uso?: Record<string, string>
  className?: string
  'data-testid'?: string
  on_change: (valor: string | null) => void
  on_vozes_alteradas?: () => void
}

export function SeletorVoz(p: SeletorVozProps) {
  const id = useId()
  const previa = use_ouvir_voz()
  const [a_excluir, set_a_excluir] = useState<VozSeletor | null>(null)
  const [excluindo, set_excluindo] = useState(false)

  // Rótulo "em uso por <nome>" com os ids normalizados; a voz atual nunca fica bloqueada.
  const em_uso_normalizado = useMemo(() => Object.fromEntries(
    Object.entries(p.em_uso ?? {}).map(([k, rotulo]) => [normalizar_id_voz(k), rotulo]),
  ), [p.em_uso])
  const em_uso_de = (voz_id: string): string | null =>
    mesma_voz(voz_id, p.valor) ? null : em_uso_normalizado[normalizar_id_voz(voz_id)] ?? null
  const usada_por = (voz_id: string): string | null => {
    const outro = p.uso?.find((u) => mesma_voz(u.voz, voz_id) && u.dono !== p.dono?.chave)
    return outro ? `usada por ${outro.nome}` : null
  }

  const itens = useMemo(() => vozes_do_seletor(p.items, p.genero, p.valor, p.idioma, p.projeto_id), [p.items, p.genero, p.valor, p.idioma, p.projeto_id])
  // O id pode chegar sem o prefixo `voxcpm/`; o Select recebe o id do item que é a mesma voz.
  const valor_select = p.items.find((i) => mesma_voz(i.id, p.valor))?.id ?? p.valor ?? ''
  const nome_atual = p.items.find((i) => i.id === valor_select)?.nome ?? (valor_select || undefined)

  // Escolher de novo a mesma voz com o id qualificado não conta como troca.
  function trocar(v: string) {
    if (v && v !== p.valor && mesma_voz(v, p.valor)) return
    p.on_change(v || null)
  }

  const episodios = use_episodios_alerta(p.valor, p.dono, p.uso, p.ignorar_episodio)

  async function confirmar_exclusao() {
    if (!a_excluir) return
    set_excluindo(true)
    previa.limpar_erro()
    try {
      await excluir_voz_local(a_excluir.id.replace(/^voxcpm\//, ''))
      p.on_vozes_alteradas?.()
    } catch (e) {
      previa.set_erro(e instanceof Error && e.message ? e.message : 'Não foi possível apagar a voz.')
    } finally {
      set_excluindo(false)
      set_a_excluir(null)
    }
  }

  return (
    <div className={cn('grid min-w-0 gap-1.5', p.className)}>
      {p.dono && <Badge variant="secondary" className="w-fit" data-testid="marcador-dono">Voz de {p.dono.nome}</Badge>}
      {p.label && <Label htmlFor={id}>{p.label}</Label>}
      <div className="flex min-w-0 items-center gap-2">
        <Select value={valor_select} onValueChange={trocar} disabled={p.disabled}>
          <SelectTrigger
            id={id} className="min-w-0 flex-1" aria-label={p.label ? undefined : 'Voz'}
            aria-invalid={previa.erro ? true : undefined} data-testid={p['data-testid']}
          >
            <SelectValue placeholder="Escolha a voz">{valor_select ? nome_atual : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {itens.map((voz) => (
              <SelectItem key={voz.id} value={voz.id} textValue={voz.nome} disabled={em_uso_de(voz.id) !== null}>
                <OpcaoVoz
                  voz={voz} em_uso={em_uso_de(voz.id)} usada_por={usada_por(voz.id)}
                  carregando={previa.carregando === voz.id} excluir={!!p.excluir}
                  on_ouvir={() => void previa.ouvir(voz.id)} on_excluir={() => set_a_excluir(voz)}
                />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button" variant="secondary" size="sm" data-testid="ouvir-voz"
          disabled={!p.valor || p.disabled} onClick={() => void previa.ouvir(p.valor)}
        >
          {p.valor && previa.carregando === p.valor ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          Ouvir
        </Button>
      </div>
      <AlertaErro erro={previa.erro} />
      {episodios.length > 0 && (
        <Alert variant="aviso" data-testid="alerta-continuidade">
          <AlertDescription>
            {p.dono?.nome} já fala com outra voz {episodios.length > 1 ? 'nos episódios' : 'no episódio'} {lista_pt(episodios)}. Trocar muda a voz que o público já conhece. As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.
          </AlertDescription>
        </Alert>
      )}
      <DialogoConfirmar
        aberto={a_excluir !== null} titulo={`Apagar a voz "${a_excluir?.nome ?? ''}"?`}
        descricao={`A voz sai da lista. Se ela estiver em uso num projeto, o app avisa e não apaga.${a_excluir?.padrao ? ' Uma voz padrão pode voltar com "Restaurar vozes padrão".' : ''}`}
        texto_confirmar="Apagar" destrutivo ocupado={excluindo} testid="confirmar-exclusao"
        testid_confirmar="confirmar-exclusao-sim" testid_cancelar="confirmar-exclusao-nao"
        on_confirmar={() => void confirmar_exclusao()} on_cancelar={() => set_a_excluir(null)}
      />
    </div>
  )
}
