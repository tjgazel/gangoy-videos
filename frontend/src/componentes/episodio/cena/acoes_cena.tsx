// Rodapé do card de cena: Salvar, Pedir à IA e Gerar cena (2.5). Com tudo em dia, "Gerar de novo" pede
// confirmação. A chamada à API fica aqui; os jobs enfileirados entram na fila.
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { gerar_midia_cena } from '@/api'
import { Button } from '@/components/ui/button'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { useFilaStore, type JobFila } from '@/stores/fila'
import type { Selo } from './estado_cena'

export interface AcoesCenaProps {
  projeto_id: string
  ordem: number
  selo: Selo
  tem_alteracoes: boolean
  salvando?: boolean
  /** "Falta voz para: ..." (bloqueia "Gerar cena" e aparece no title). */
  motivo_sem_voz?: string
  on_salvar: () => void
  on_pedir_ia: () => void
}

export function AcoesCena(p: AcoesCenaProps) {
  const [confirmando, set_confirmando] = useState(false)
  const [gerando, set_gerando] = useState(false)
  const bloqueado = p.tem_alteracoes || p.selo === 'gerando' || gerando || !!p.motivo_sem_voz
  const rotulo = p.tem_alteracoes ? 'Salve para gerar' : p.selo === 'pronta' ? 'Gerar de novo' : 'Gerar cena'

  async function gerar(refazer?: boolean) {
    set_confirmando(false)
    set_gerando(true)
    try {
      const { jobs } = await gerar_midia_cena(p.projeto_id, p.ordem, refazer)
      for (const j of jobs ?? []) useFilaStore.getState().aplicar(j as unknown as JobFila)
    } catch {
      // Falha de rede ou validação: o botão volta ao normal e o usuário pode tentar de novo.
    } finally {
      set_gerando(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" disabled={!p.tem_alteracoes || p.salvando} data-testid="btn-salvar" onClick={() => p.tem_alteracoes && p.on_salvar()}>
        {p.salvando && <Loader2 className="animate-spin" aria-hidden="true" />}
        Salvar
      </Button>
      <Button type="button" variant="secondary" data-testid="btn-pedir-ia" onClick={p.on_pedir_ia}>Pedir à IA</Button>
      <span className="grow" />
      <span title={p.motivo_sem_voz}>
        <Button
          type="button" variant="secondary" disabled={bloqueado} data-testid="btn-gerar-cena"
          onClick={() => (p.selo === 'pronta' ? set_confirmando(true) : void gerar())}
        >
          {gerando && <Loader2 className="animate-spin" aria-hidden="true" />}
          {rotulo}
        </Button>
      </span>
      <DialogoConfirmar
        aberto={confirmando} titulo="Gerar de novo?"
        descricao="Tudo já está em dia. Gerar de novo refaz a voz, a imagem e o vídeo desta cena."
        texto_confirmar="Gerar de novo" testid_confirmar="confirmar-refazer" testid_cancelar="cancelar-refazer"
        on_confirmar={() => void gerar(true)} on_cancelar={() => set_confirmando(false)}
      />
    </div>
  )
}
