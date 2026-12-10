// Diálogo do tema do Radar (novo ou edição): nome, palavras-chave, exclusões, idiomas e canal opcional.
// Salva pelo `on_salvar` (que rejeita com o erro da API, ex.: 409 de nome repetido) e mostra o erro aqui.
import { useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { IDIOMAS_RADAR, MAX_EXCLUSOES, MAX_PALAVRAS_CHAVE } from '@compartilhado/contratos/radar'
import type { IdiomaRadar, ResumoTema, TemaEntrada } from '@compartilhado/contratos/radar'
import type { CanalNaLista } from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { NOME_IDIOMA } from './lista_temas'

const SEM_CANAL = 'nenhum'
const como_lista = (texto: string): string[] => texto.split(',').map((t) => t.trim()).filter(Boolean)

interface Props {
  open: boolean
  /** Tema em edição; sem ele, o formulário cria um tema novo. */
  tema: ResumoTema | null
  canais: CanalNaLista[]
  on_open_change: (aberto: boolean) => void
  on_salvar: (dados: TemaEntrada) => Promise<unknown>
}

export function FormularioTema({ open, tema, canais, on_open_change, on_salvar }: Props) {
  const [nome, set_nome] = useState('')
  const [palavras, set_palavras] = useState('')
  const [exclusoes, set_exclusoes] = useState('')
  const [idiomas, set_idiomas] = useState<IdiomaRadar[]>(['pt'])
  const [canal_id, set_canal_id] = useState(SEM_CANAL)
  const [enviando, set_enviando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  // Cada abertura começa com os dados do tema (ou limpa, no tema novo).
  useEffect(() => {
    if (!open) return
    set_nome(tema?.nome ?? '')
    set_palavras(tema?.palavras_chave.join(', ') ?? '')
    set_exclusoes(tema?.exclusoes.join(', ') ?? '')
    set_idiomas(tema?.idiomas ?? ['pt'])
    set_canal_id(tema?.canal_id ?? SEM_CANAL)
    set_erro(null)
  }, [open, tema])

  const lista_palavras = como_lista(palavras)
  const lista_exclusoes = como_lista(exclusoes)
  const pode_salvar =
    nome.trim().length > 0 && lista_palavras.length > 0 && lista_palavras.length <= MAX_PALAVRAS_CHAVE &&
    lista_exclusoes.length <= MAX_EXCLUSOES && idiomas.length > 0 && !enviando

  function alternar_idioma(idioma: IdiomaRadar, marcado: boolean) {
    set_idiomas(IDIOMAS_RADAR.filter((i) => (i === idioma ? marcado : idiomas.includes(i))))
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!pode_salvar) return
    set_enviando(true)
    set_erro(null)
    try {
      await on_salvar({
        nome: nome.trim(), palavras_chave: lista_palavras, exclusoes: lista_exclusoes, idiomas,
        canal_id: canal_id === SEM_CANAL ? null : canal_id,
      })
      on_open_change(false)
    } catch (err) {
      set_erro(err instanceof Error ? err.message : 'Não foi possível salvar o tema.')
    } finally {
      set_enviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={on_open_change}>
      <DialogContent className="estudio sm:max-w-md">
        <form className="grid gap-5" onSubmit={(e) => void salvar(e)}>
          <DialogHeader>
            <DialogTitle>{tema ? 'Editar tema' : 'Novo tema'}</DialogTitle>
            <DialogDescription>O tema guarda o assunto e as palavras que a busca usa para achar canais.</DialogDescription>
          </DialogHeader>

          <CampoFormulario rotulo="Nome" id="tema-nome">
            <Input value={nome} onChange={(e) => set_nome(e.target.value)} placeholder="Ex.: Mistérios históricos" autoComplete="off" />
          </CampoFormulario>
          <CampoFormulario rotulo="Palavras-chave" id="tema-palavras" ajuda={`Separe por vírgula (de 1 a ${MAX_PALAVRAS_CHAVE}).`}>
            <Input value={palavras} onChange={(e) => set_palavras(e.target.value)} placeholder="Ex.: egito, faraó" autoComplete="off" />
          </CampoFormulario>
          <CampoFormulario rotulo="Exclusões" id="tema-exclusoes" ajuda={`Opcional. Assuntos a evitar, separados por vírgula (até ${MAX_EXCLUSOES}).`}>
            <Input value={exclusoes} onChange={(e) => set_exclusoes(e.target.value)} autoComplete="off" />
          </CampoFormulario>

          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Idiomas</legend>
            {IDIOMAS_RADAR.map((idioma) => (
              <div key={idioma} className="flex items-center gap-2">
                <Checkbox id={`tema-idioma-${idioma}`} checked={idiomas.includes(idioma)} onCheckedChange={(v) => alternar_idioma(idioma, v === true)} />
                <Label htmlFor={`tema-idioma-${idioma}`}>{NOME_IDIOMA[idioma]}</Label>
              </div>
            ))}
          </fieldset>

          <CampoFormulario rotulo="Canal" id="tema-canal" ajuda="Opcional. O canal do app que vai usar este tema.">
            <Select value={canal_id} onValueChange={set_canal_id}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="estudio">
                <SelectItem value={SEM_CANAL}>Nenhum canal</SelectItem>
                {canais.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CampoFormulario>

          {erro && (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => on_open_change(false)}>Cancelar</Button>
            <Button type="submit" disabled={!pode_salvar}>
              {enviando && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              {tema ? 'Salvar' : 'Criar tema'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
