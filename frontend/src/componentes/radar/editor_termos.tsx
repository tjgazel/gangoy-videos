// Editor dos termos de busca do tema aberto, por idioma: editar, remover, adicionar e "Gerar termos" (IA local).
// O estado local só é refeito quando os termos gravados mudam (o pai usa a chave dos termos).
import { useState } from 'react'
import { Plus, Sparkles, X } from 'lucide-react'
import type { IdiomaRadar, TermosTema } from '@compartilhado/contratos/radar'
import { MAX_TERMOS } from '@compartilhado/contratos/radar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NOME_IDIOMA } from '@/componentes/radar/lista_temas'
import type { use_radar } from '@/componentes/radar/use_radar'

interface Props {
  radar: ReturnType<typeof use_radar>
  idiomas: IdiomaRadar[]
  termos: TermosTema
}

function limpar(rascunho: Record<string, string[]>, idiomas: IdiomaRadar[]): TermosTema {
  const saida: TermosTema = {}
  for (const idioma of idiomas) {
    const lista = (rascunho[idioma] ?? []).map((t) => t.trim()).filter(Boolean)
    if (lista.length > 0) saida[idioma] = lista
  }
  return saida
}

export function EditorTermos({ radar, idiomas, termos }: Props) {
  const [rascunho, set_rascunho] = useState<Record<string, string[]>>(() => ({ ...termos }))
  const [novos, set_novos] = useState<Record<string, string>>({})
  const gravado = JSON.stringify(limpar({ ...termos }, idiomas))
  const alterado = JSON.stringify(limpar(rascunho, idiomas)) !== gravado

  const trocar = (idioma: IdiomaRadar, lista: string[]) => set_rascunho((r) => ({ ...r, [idioma]: lista }))
  function adicionar(idioma: IdiomaRadar) {
    const texto = (novos[idioma] ?? '').trim()
    if (!texto) return
    trocar(idioma, [...(rascunho[idioma] ?? []), texto])
    set_novos((n) => ({ ...n, [idioma]: '' }))
  }

  return (
    <section aria-label="Termos de busca" className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Termos de busca</h3>
        <Button type="button" variant="outline" size="sm" disabled={radar.gerando_termos} onClick={() => void radar.gerar_termos()}>
          <Sparkles aria-hidden="true" />
          {radar.gerando_termos ? 'Gerando termos...' : 'Gerar termos'}
        </Button>
      </div>
      {idiomas.map((idioma) => {
        const lista = rascunho[idioma] ?? []
        return (
          <div key={idioma} data-testid={`termos-${idioma}`} className="grid gap-1.5">
            <p className="text-sm font-medium text-muted-foreground">{NOME_IDIOMA[idioma]}</p>
            {lista.length === 0 && <p className="text-sm text-muted-foreground">Sem termos neste idioma.</p>}
            {lista.map((termo, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={`Termo ${i + 1} em ${NOME_IDIOMA[idioma]}`} value={termo} onChange={(e) => trocar(idioma, lista.map((t, j) => (j === i ? e.target.value : t)))} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover termo ${termo}`} onClick={() => trocar(idioma, lista.filter((_, j) => j !== i))}>
                  <X aria-hidden="true" />
                </Button>
              </div>
            ))}
            {lista.length < MAX_TERMOS && (
              <div className="flex gap-2">
                <Input
                  aria-label={`Novo termo em ${NOME_IDIOMA[idioma]}`}
                  placeholder="Novo termo"
                  value={novos[idioma] ?? ''}
                  onChange={(e) => set_novos((n) => ({ ...n, [idioma]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(idioma) } }}
                />
                <Button type="button" variant="outline" size="icon" aria-label={`Adicionar termo em ${NOME_IDIOMA[idioma]}`} onClick={() => adicionar(idioma)}>
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        )
      })}
      <div>
        <Button type="button" size="sm" disabled={!alterado} onClick={() => void radar.salvar_termos(limpar(rascunho, idiomas))}>
          Salvar termos
        </Button>
      </div>
    </section>
  )
}
