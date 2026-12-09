// Campo bilíngue: PT e EN lado a lado, com botões de tradução nos dois sentidos (Tarefa 4.2).
// Genérico: usado pelo card de cena (Imagem, Movimento) e pelo de personagem. Controlado pelo pai.
//
// Props:
// - `rotulo`: prefixo dos rótulos ("<rotulo> · Português" e "<rotulo> · Inglês (vai para a IA)").
// - `pt` / `en`: valores atuais (null = vazio); `pt_salvo` / `en_salvo`: valores gravados no banco.
//   Com diferença entre atual e salvo, a tradução fica bloqueada ("Salve para traduzir").
// - `desatualizada`: a tradução ficou para trás do texto-fonte. `traduzindo`: há tradução em curso.
// - `max`: limite de caracteres de cada lado. `data_testid_base`: prefixo dos `data-testid`
//   (`-pt`, `-en`, `-pt-en`, `-en-pt`, `-traduzindo`, `-desatualizada`).
// - `on_change_pt` / `on_change_en`: novo texto; `on_traduzir`: direção pedida.
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Textarea } from '@/components/ui/textarea'

export type DirecaoTraducao = 'pt_en' | 'en_pt'

export interface CampoBilingueProps {
  rotulo: string
  pt: string | null
  en: string | null
  pt_salvo: string | null
  en_salvo: string | null
  desatualizada: boolean
  traduzindo: boolean
  max: number
  data_testid_base: string
  on_change_pt: (valor: string) => void
  on_change_en: (valor: string) => void
  on_traduzir: (direcao: DirecaoTraducao) => void
}

const norm = (v: string | null | undefined) => v ?? ''

export function CampoBilingue(p: CampoBilingueProps) {
  const base = p.data_testid_base
  const nao_salvo = norm(p.pt) !== norm(p.pt_salvo) || norm(p.en) !== norm(p.en_salvo)
  const pt_en_off = p.traduzindo || nao_salvo || norm(p.pt).trim() === ''
  const en_pt_off = p.traduzindo || nao_salvo || norm(p.en).trim() === ''

  const lado = (id: 'pt' | 'en', rotulo: string, valor: string | null, on_change: (v: string) => void) => (
    <CampoFormulario rotulo={rotulo} id={`${base}-${id}`} ajuda={`${norm(valor).length} / ${p.max}`}>
      <Textarea
        rows={3}
        maxLength={p.max}
        value={norm(valor)}
        data-testid={`${base}-${id}`}
        onChange={(e) => on_change(e.target.value)}
      />
    </CampoFormulario>
  )

  return (
    <div className="mb-4">
      <div className="grid gap-3 md:grid-cols-2">
        {lado('pt', `${p.rotulo} · Português`, p.pt, p.on_change_pt)}
        {lado('en', `${p.rotulo} · Inglês (vai para a IA)`, p.en, p.on_change_en)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          type="button" size="sm" variant="secondary" disabled={pt_en_off}
          data-testid={`${base}-pt-en`} onClick={() => p.on_traduzir('pt_en')}
        >
          {p.traduzindo && <Loader2 className="animate-spin" aria-hidden="true" />}
          Traduzir →
        </Button>
        <Button
          type="button" size="sm" variant="secondary" disabled={en_pt_off}
          data-testid={`${base}-en-pt`} onClick={() => p.on_traduzir('en_pt')}
        >
          {p.traduzindo && <Loader2 className="animate-spin" aria-hidden="true" />}
          ← Traduzir
        </Button>
        {p.traduzindo ? (
          <span className="text-xs" data-testid={`${base}-traduzindo`}>Traduzindo…</span>
        ) : (
          p.desatualizada && (
            <Badge className="bg-aviso/15 text-aviso" data-testid={`${base}-desatualizada`}>Tradução desatualizada</Badge>
          )
        )}
        {nao_salvo && !p.traduzindo && <span className="text-xs text-muted-foreground">Salve para traduzir</span>}
      </div>
    </div>
  )
}
