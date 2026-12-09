// Passo Ideia do wizard "Nova série": título, lore/premissa, personagens-semente (só o nome) e o
// documento opcional (com intervalo de páginas para PDF). Controlado pelo pai (`valor`/`on_change`);
// avisa a validade por `on_valido`. `minutos` vem do passo Técnica, para a estimativa de episódios.
import { useEffect, useState } from 'react'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CampoSementes } from './campo_sementes'
import { CamposDocumento, intervalo_valido } from './campos_documento'
import type { Ideia } from './tipos'
import { use_analise_documento } from './use_analise_documento'

export interface PassoIdeiaProps {
  valor: Ideia
  minutos?: number
  on_change: (valor: Ideia) => void
  on_valido: (valido: boolean) => void
}

export function PassoIdeia({ valor, minutos, on_change, on_valido }: PassoIdeiaProps) {
  const estado = use_analise_documento(valor.documento)
  const titulo_valido = valor.titulo.trim().length >= 2
  // O erro só aparece depois de o usuário sair do campo ou com algo já digitado (não num campo intocado).
  const [titulo_tocado, set_titulo_tocado] = useState(false)
  const mostrar_erro = !titulo_valido && (titulo_tocado || valor.titulo !== '')
  const valido = titulo_valido && intervalo_valido(valor, estado)

  useEffect(() => {
    on_valido(valido)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido])

  const atualizar = (parcial: Partial<Ideia>): void => on_change({ ...valor, ...parcial })

  return (
    <div className="grid gap-4" data-testid="passo-ideia">
      <div className="grid gap-1">
        <CampoFormulario
          rotulo="Título"
          id="campo-titulo"
          obrigatorio
          erro={mostrar_erro ? 'O título deve ter pelo menos 2 caracteres.' : undefined}
        >
          <Input
            data-testid="campo-titulo"
            maxLength={80}
            value={valor.titulo}
            onBlur={() => set_titulo_tocado(true)}
            onChange={(e) => atualizar({ titulo: e.target.value })}
          />
        </CampoFormulario>
        <span className="text-right text-xs text-muted-foreground">{valor.titulo.length} / 80</span>
      </div>

      <div className="grid gap-1" data-testid="campo-lore">
        <CampoFormulario
          rotulo="Lore / premissa"
          id="campo-lore-texto"
          ajuda="Conte o mundo, o tom e o conflito. O modelo usa isso para escrever o enredo."
        >
          <Textarea rows={5} maxLength={2000} value={valor.lore} onChange={(e) => atualizar({ lore: e.target.value })} />
        </CampoFormulario>
        <span className="text-right text-xs text-muted-foreground">{valor.lore.length} / 2000</span>
      </div>

      <CampoSementes sementes={valor.sementes} on_change={(sementes) => atualizar({ sementes })} />

      <CamposDocumento valor={valor} minutos={minutos} estado={estado} on_change={on_change} />
    </div>
  )
}
