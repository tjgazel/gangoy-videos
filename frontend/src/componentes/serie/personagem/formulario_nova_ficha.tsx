// Formulário "Adicionar" de uma seção: nome (Enter confirma) e, só para personagem, gênero opcional.
// `on_criar(nome, genero)` persiste e fecha; se lançar, a mensagem aparece aqui e o formulário continua aberto.
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'

const GENEROS = [
  { valor: 'feminino', titulo: 'Feminino' },
  { valor: 'masculino', titulo: 'Masculino' },
]

export interface FormularioNovaFichaProps {
  /** Rótulo do campo de nome ("Nome do objeto"...). */
  rotulo: string
  com_genero: boolean
  on_criar: (nome: string, genero: 'feminino' | 'masculino' | null) => Promise<void>
  on_cancelar: () => void
}

export function FormularioNovaFicha({ rotulo, com_genero, on_criar, on_cancelar }: FormularioNovaFichaProps) {
  const [nome, set_nome] = useState('')
  const [genero, set_genero] = useState<string | null>(null)
  const [criando, set_criando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  async function confirmar(): Promise<void> {
    const limpo = nome.trim()
    if (!limpo || criando) return
    set_criando(true)
    set_erro(null)
    try {
      await on_criar(limpo, genero as 'feminino' | 'masculino' | null)
    } catch (e) {
      set_erro(e instanceof Error && e.message ? e.message : 'Não foi possível criar a ficha.')
      set_criando(false)
    }
  }

  return (
    <Card className="mb-3 gap-3 p-4" data-testid="novo-personagem">
      <div className="flex flex-wrap gap-3">
        <CampoFormulario rotulo={rotulo} id={`nova-ficha-${rotulo}`} className="min-w-52 flex-[2]">
          <Input
            value={nome} disabled={criando} data-testid="novo-personagem-nome"
            onChange={(e) => set_nome(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void confirmar()}
          />
        </CampoFormulario>
        {com_genero && (
          <CampoSelecao
            id="nova-ficha-genero" rotulo="Gênero (opcional)" valor={genero} opcoes={GENEROS}
            opcao_vazia="Não definido" className="min-w-40" data-testid="novo-personagem-genero"
            on_change={set_genero}
          />
        )}
      </div>
      <AlertaErro erro={erro} testid="novo-personagem-erro" />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={criando} data-testid="novo-personagem-cancelar" onClick={on_cancelar}>
          Cancelar
        </Button>
        <Button disabled={!nome.trim() || criando} data-testid="novo-personagem-confirmar" onClick={() => void confirmar()}>
          {criando && <Loader2 className="animate-spin" aria-hidden="true" />}
          Confirmar
        </Button>
      </div>
    </Card>
  )
}
