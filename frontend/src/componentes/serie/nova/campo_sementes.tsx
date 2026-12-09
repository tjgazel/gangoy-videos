// Personagens-semente: digite um nome e tecle Enter; cada nome vira um chip removível.
// Sem nomes repetidos (ignora maiúsculas e espaços nas pontas).
import { useState } from 'react'
import { X } from 'lucide-react'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

export interface CampoSementesProps {
  sementes: string[]
  on_change: (sementes: string[]) => void
}

function sem_repetidos(lista: string[]): string[] {
  const vistos = new Set<string>()
  const unicas: string[] = []
  for (const item of lista) {
    const nome = item.trim()
    const chave = nome.toLocaleLowerCase('pt-BR')
    if (!nome || vistos.has(chave)) continue
    vistos.add(chave)
    unicas.push(nome)
  }
  return unicas
}

export function CampoSementes({ sementes, on_change }: CampoSementesProps) {
  const [texto, set_texto] = useState('')

  function adicionar(): void {
    if (texto.trim()) on_change(sem_repetidos([...sementes, texto]))
    set_texto('')
  }

  return (
    <div data-testid="campo-sementes">
      <CampoFormulario
        rotulo="Personagens (opcional)"
        id="campo-sementes-entrada"
        ajuda="Digite um nome e tecle Enter. O modelo completa o visual e a voz depois."
      >
        <Input
          value={texto}
          onChange={(e) => set_texto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              adicionar()
            }
          }}
        />
      </CampoFormulario>
      {sementes.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {sementes.map((nome) => (
            <li key={nome}>
              <Badge variant="secondary" data-testid="semente" className="gap-1">
                {nome}
                <button
                  type="button"
                  aria-label={`Remover ${nome}`}
                  className="rounded-full hover:text-destructive"
                  onClick={() => on_change(sementes.filter((s) => s !== nome))}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
