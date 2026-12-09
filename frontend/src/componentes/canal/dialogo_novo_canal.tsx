// Diálogo "Novo canal": nome, público, idioma e feito para crianças. Cria pela store e devolve o canal em
// `on_criado`; o erro da API (ex.: 409 nome repetido) fica no diálogo.
import { useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Canal, IdiomaCanal } from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useCanaisStore } from '@/stores/canais'

interface Props {
  open: boolean
  on_open_change: (aberto: boolean) => void
  on_criado: (canal: Canal) => void
}

export function DialogoNovoCanal({ open, on_open_change, on_criado }: Props) {
  const criar_canal = useCanaisStore((s) => s.criar)

  const [nome, setNome] = useState('')
  const [publico, setPublico] = useState('')
  const [idioma, setIdioma] = useState<IdiomaCanal>('pt')
  const [infantil, setInfantil] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const pode_criar = nome.trim().length > 0 && !enviando

  // Cada abertura começa com o formulário limpo.
  useEffect(() => {
    if (!open) return
    setNome('')
    setPublico('')
    setIdioma('pt')
    setInfantil(false)
    setErro(null)
  }, [open])

  async function criar(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!pode_criar) return
    setEnviando(true)
    setErro(null)
    try {
      const canal = await criar_canal({
        nome: nome.trim(),
        publico: publico.trim(),
        idioma,
        feito_para_criancas: infantil,
      })
      on_open_change(false)
      on_criado(canal)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível criar o canal.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={on_open_change}>
      <DialogContent className="estudio sm:max-w-md">
        <form className="grid gap-5" onSubmit={criar}>
          <DialogHeader>
            <DialogTitle>Novo canal</DialogTitle>
            <DialogDescription>Um canal por público. Você ajusta cores, fonte e logo depois.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="canal-nome">Nome</Label>
            <Input
              id="canal-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Gangoy Kids"
              autoComplete="off"
              required
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="canal-publico">
              Público <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea
              id="canal-publico"
              value={publico}
              onChange={(e) => setPublico(e.target.value)}
              rows={2}
              placeholder="Adultos que gostam de histórias bíblicas narradas"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="canal-idioma">Idioma</Label>
            <Select value={idioma} onValueChange={(v) => setIdioma(v as IdiomaCanal)}>
              <SelectTrigger id="canal-idioma" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="estudio">
                <SelectItem value="pt">Português</SelectItem>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border bg-muted/40 p-3">
            <div className="grid gap-1">
              <Label htmlFor="canal-infantil">Feito para crianças</Label>
              <p className="text-xs leading-relaxed text-muted-foreground">
                O YouTube desliga comentários e notificações nos vídeos marcados assim.
              </p>
            </div>
            <Switch id="canal-infantil" checked={infantil} onCheckedChange={setInfantil} className="mt-0.5" />
          </div>

          {erro && (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => on_open_change(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!pode_criar}>
              {enviando && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              {enviando ? 'Criando…' : 'Criar canal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
