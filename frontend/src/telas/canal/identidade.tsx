// Aba Identidade do canal: nome, público, idioma, feito para crianças, cores, fonte dos
// títulos e logo, com prévia ao vivo estilo YouTube. "Salvar" só habilita com mudança e grava pela store; o logo é
// enviado na hora (PUT /logo). O layout recria a aba ao trocar de canal (key).
import { useState, type FormEvent } from 'react'
import { Check, LoaderCircle } from 'lucide-react'
import { url_logo, type CanalDetalhado, type IdiomaCanal } from '@/api'
import { familia_fonte } from '@compartilhado/video/familia_fonte'
import { FONTES_TITULOS, type FonteTitulos } from '@compartilhado/contratos/canal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { CampoLogoCanal } from '@/componentes/canal/campo_logo_canal'
import { PreviaCanal } from '@/componentes/canal/previa_canal'
import { SecaoApagarCanal } from '@/componentes/canal/secao_apagar_canal'
import { CampoCor } from '@/componentes/comum/campo_cor'
import { useCanaisStore } from '@/stores/canais'


export default function Identidade({ canal }: { canal: CanalDetalhado }) {
  const salvar_canal = useCanaisStore((s) => s.salvar)
  const trocar_logo = useCanaisStore((s) => s.trocar_logo)

  const [nome, setNome] = useState(canal.nome)
  const [publico, setPublico] = useState(canal.publico)
  const [idioma, setIdioma] = useState<IdiomaCanal>(canal.idioma)
  const [infantil, setInfantil] = useState(canal.feito_para_criancas)
  const [cor_principal, setCorPrincipal] = useState(canal.marca.cor_principal.toUpperCase())
  const [cor_destaque, setCorDestaque] = useState(canal.marca.cor_destaque.toUpperCase())
  const [fonte, setFonte] = useState<FonteTitulos>(canal.marca.fonte_titulos)

  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [enviando_logo, setEnviandoLogo] = useState(false)
  const [erro_logo, setErroLogo] = useState<string | null>(null)

  // A mensagem de sucesso some na próxima edição.
  const editar =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setSalvo(false)
    }

  const mudou =
    nome.trim() !== canal.nome ||
    publico.trim() !== canal.publico ||
    idioma !== canal.idioma ||
    infantil !== canal.feito_para_criancas ||
    cor_principal !== canal.marca.cor_principal.toUpperCase() ||
    cor_destaque !== canal.marca.cor_destaque.toUpperCase() ||
    fonte !== canal.marca.fonte_titulos
  const pode_salvar = mudou && nome.trim().length > 0 && !salvando
  const logo = canal.marca.logo ? url_logo(canal.id, canal.atualizado_em) : null

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!pode_salvar) return
    setSalvando(true)
    setErro(null)
    try {
      await salvar_canal(canal.id, {
        nome: nome.trim(),
        publico: publico.trim(),
        idioma,
        feito_para_criancas: infantil,
        marca: { cor_principal, cor_destaque, fonte_titulos: fonte },
      })
      setNome(nome.trim())
      setPublico(publico.trim())
      setSalvo(true)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar a identidade.')
    } finally {
      setSalvando(false)
    }
  }

  async function enviar_logo(arquivo: File) {
    setEnviandoLogo(true)
    setErroLogo(null)
    try {
      await trocar_logo(canal.id, arquivo)
    } catch (err) {
      setErroLogo(err instanceof Error ? err.message : 'Não foi possível enviar o logo.')
    } finally {
      setEnviandoLogo(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]" data-testid="aba-identidade">
      <form className="flex flex-col gap-6 rounded-xl border bg-card p-6" onSubmit={salvar}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="identidade-nome">Nome</Label>
            <Input id="identidade-nome" value={nome} autoComplete="off" required onChange={(e) => editar(setNome)(e.target.value)} />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="identidade-publico">Público</Label>
            <Textarea
              id="identidade-publico"
              value={publico}
              rows={2}
              placeholder="Para quem são os vídeos do canal"
              onChange={(e) => editar(setPublico)(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="identidade-idioma">Idioma</Label>
            <Select value={idioma} onValueChange={(v) => editar(setIdioma)(v as IdiomaCanal)}>
              <SelectTrigger id="identidade-idioma" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="estudio">
                <SelectItem value="pt">Português</SelectItem>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-4 self-end rounded-lg border bg-muted/40 px-3 py-2">
            <Label htmlFor="identidade-infantil">Feito para crianças</Label>
            <Switch id="identidade-infantil" checked={infantil} onCheckedChange={editar(setInfantil)} />
          </div>
        </div>

        <div className="h-px bg-border" />

        <div className="grid gap-5 sm:grid-cols-2">
          <CampoCor id="identidade-cor-principal" rotulo="Cor principal" cor={cor_principal} on_mudar={editar(setCorPrincipal)} />
          <CampoCor id="identidade-cor-destaque" rotulo="Cor de destaque" cor={cor_destaque} on_mudar={editar(setCorDestaque)} />

          <div className="grid gap-2">
            <Label htmlFor="identidade-fonte">Fonte dos títulos</Label>
            <Select value={fonte} onValueChange={(v) => editar(setFonte)(v as FonteTitulos)}>
              <SelectTrigger id="identidade-fonte" className="w-full" style={{ fontFamily: familia_fonte(fonte) }}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="estudio">
                {FONTES_TITULOS.map((f) => (
                  <SelectItem key={f} value={f} style={{ fontFamily: familia_fonte(f) }}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <CampoLogoCanal
            logo={logo} nome={nome} cor={cor_principal} enviando={enviando_logo} erro={erro_logo}
            on_escolher={(a) => void enviar_logo(a)}
          />
        </div>

        {erro && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {erro}
          </p>
        )}

        <div className="flex items-center justify-end gap-3">
          {salvo && (
            <span role="status" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Check className="size-3.5" aria-hidden="true" />
              Identidade salva
            </span>
          )}
          <Button type="submit" disabled={!pode_salvar}>
            {salvando && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>

      <PreviaCanal
        nome={nome}
        publico={publico}
        idioma={idioma}
        infantil={infantil}
        cor_principal={cor_principal}
        cor_destaque={cor_destaque}
        fonte={fonte}
        logo={logo}
      />

      <SecaoApagarCanal canal_id={canal.id} nome={canal.nome} />
    </div>
  )
}
