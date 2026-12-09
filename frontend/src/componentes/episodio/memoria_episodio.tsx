// Memória da história de um episódio concluído: seção recolhível com o texto editável. Enquanto o job de
// memória roda (`escrevendo`), mostra o aviso em vez do campo. Props: `projeto_id`, `numero`, `memoria`,
// `escrevendo` e `on_salvo` (a tela recarrega). O conteúdo fica montado mesmo recolhido.
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { salvar_memoria } from '@/api'
import { Button } from '@/components/ui/button'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

export interface MemoriaEpisodioProps {
  projeto_id: string
  numero: number
  memoria: string | null
  escrevendo: boolean
  on_salvo: () => void
}

const LIMITE = 2000

export function MemoriaEpisodio({ projeto_id, numero, memoria, escrevendo, on_salvo }: MemoriaEpisodioProps) {
  const [texto, setTexto] = useState(memoria ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => setTexto(memoria ?? ''), [memoria])
  const alterada = texto !== (memoria ?? '')

  async function salvar(): Promise<void> {
    setErro(null)
    setSalvando(true)
    try {
      await salvar_memoria(projeto_id, numero, texto)
      on_salvo()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Falha ao salvar a memória.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <SecaoRecolhivel titulo="Memória da história" forcar_montagem className="mt-2" testid="memoria-episodio" className_conteudo="">
        {escrevendo ? (
          <p className="text-sm" data-testid="memoria-escrevendo">Escrevendo a memória…</p>
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`memoria-${numero}`}>Memória da história</Label>
            <Textarea
              id={`memoria-${numero}`} value={texto} maxLength={LIMITE} rows={3} data-testid="campo-memoria"
              onChange={(e) => setTexto(e.target.value)}
            />
            <p className="text-right text-xs text-muted-foreground">{texto.length}/{LIMITE}</p>
            {erro && <p className="text-sm text-destructive" data-testid="memoria-erro">{erro}</p>}
            <div className="flex justify-end">
              <Button type="button" variant="secondary" disabled={!alterada || salvando} data-testid="btn-salvar-memoria" onClick={() => void salvar()}>
                {salvando && <Loader2 className="animate-spin" />}
                Salvar memória
              </Button>
            </div>
          </div>
        )}
    </SecaoRecolhivel>
  )
}
