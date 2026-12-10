// Primeiro uso (C-2): na inicialização o app pede o local do workspace, pré-selecionando a sugestão
// da API. Depois de confirmar (PUT /api/workspace) o diálogo fecha e não se repete. Sem props: ele
// mesmo decide abrir quando o workspace ainda não foi definido.
import { useEffect, useState } from 'react'
import { FolderOpen, Loader2, TriangleAlert } from 'lucide-react'
import { aguardar_api_e_recarregar, MENSAGEM_API_NAO_VOLTOU } from '@/lib/aguardar_api'
import { definir_workspace, obter_workspace, type EstadoWorkspace } from '@/api'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import simbolo from '@/marca/simbolo.svg'

type Falha = NonNullable<EstadoWorkspace['gravacao']>

// Nome da pasta de workspace do app (último segmento da sugestão da API).
function nome_pasta_workspace(sugestao: string): string {
  const nome = sugestao.split(/[\\/]/).filter(Boolean).pop() ?? ''
  return nome.length > 0 && nome.length <= 64 ? nome : 'GangoyVideosWorkspace'
}

export default function PrimeiroUso() {
  const [aberto, set_aberto] = useState(false)
  const [caminho, set_caminho] = useState('')
  const [sugestao, set_sugestao] = useState('')
  const [salvando, set_salvando] = useState(false)
  const [escolhendo, set_escolhendo] = useState(false)
  const [erro, set_erro] = useState('')
  const [preparando, set_preparando] = useState(false)
  // Com falha de gravação o diálogo fica aberto até "Continuar".
  const [falha, set_falha] = useState<Falha | null>(null)

  // Só abre quando o app ainda não tem workspace confirmado.
  useEffect(() => {
    let ativo = true
    obter_workspace()
      .then((corpo) => {
        if (!ativo || corpo.pronto) return
        set_sugestao(corpo.sugestao ?? '')
        set_caminho(corpo.caminho ?? corpo.sugestao)
        set_aberto(true)
      })
      .catch(() => {
        // API fora do ar: mantém o app usável, sem diálogo travando a inicialização.
      })
    return () => {
      ativo = false
    }
  }, [])

  // Abre o seletor de pastas do SO; a pasta escolhida recebe o nome do workspace dentro dela.
  async function escolher(): Promise<void> {
    const ponte = window.gangoy
    if (!ponte?.escolherPastaWorkspace) return
    set_escolhendo(true)
    try {
      const pasta = await ponte.escolherPastaWorkspace()
      if (pasta) {
        const base = pasta.replace(/[\\/]+$/, '')
        const nome = nome_pasta_workspace(sugestao)
        set_caminho(base.toLowerCase().endsWith(nome.toLowerCase()) ? base : `${base}\\${nome}`)
      }
    } catch {
      /* seletor indisponível: mantém o caminho digitado manualmente */
    } finally {
      set_escolhendo(false)
    }
  }

  async function confirmar(): Promise<void> {
    set_erro('')
    if (!caminho.trim()) {
      set_erro('Informe o caminho do workspace.')
      return
    }
    set_salvando(true)
    try {
      const resposta = await definir_workspace(caminho.trim())
      if (resposta.reiniciando) {
        // A API reinicia: espera voltar e recarrega.
        set_preparando(true)
        const voltou = await aguardar_api_e_recarregar()
        if (!voltou) set_erro(MENSAGEM_API_NAO_VOLTOU)
        set_preparando(false)
        return
      }
      const nova = resposta.gravacao?.estado === 'falhou' ? resposta.gravacao : null
      set_falha(nova)
      if (!nova) set_aberto(false)
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Não foi possível salvar o local do workspace.')
    } finally {
      set_salvando(false)
    }
  }

  return (
    <Dialog open={aberto}>
      <DialogContent
        className="max-w-[540px]"
        data-testid="dialogo-primeiro-uso"
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <img src={simbolo} alt="" className="size-8 rounded-md" data-testid="icone-primeiro-uso" />
            Bem-vindo ao Gangoy Vídeos
          </DialogTitle>
          <DialogDescription>
            Escolha onde o app guarda projetos, logs e o banco de dados local. Esta escolha é feita uma única vez;
            depois dela o app usa o mesmo local.
          </DialogDescription>
        </DialogHeader>
        <CampoFormulario id="workspace-caminho" rotulo="Local do workspace">
          <Input
            className="font-mono"
            data-testid="workspace-caminho"
            value={caminho}
            onChange={(e) => set_caminho(e.target.value)}
          />
        </CampoFormulario>
        {falha && (
          <Alert variant="aviso" data-testid="aviso-permissoes">
            <TriangleAlert />
            <AlertDescription>
              <p>O workspace foi salvo, mas as ferramentas não conseguem gravar nele:</p>
              <div className="mt-2">
                {falha.mensagem}
                {falha.sugestao && <div className="mt-1 select-all break-words font-mono">{falha.sugestao}</div>}
              </div>
            </AlertDescription>
          </Alert>
        )}
        {preparando && <div className="text-sm" data-testid="preparando-workspace">Preparando o workspace…</div>}
        {erro && <div className="text-sm text-destructive" data-testid="erro-primeiro-uso">{erro}</div>}
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" data-testid="escolher-pasta" disabled={escolhendo} onClick={() => void escolher()}>
            {escolhendo ? <Loader2 className="animate-spin" /> : <FolderOpen />}
            Escolher…
          </Button>
          <Button
            type="button"
            data-testid="confirmar-workspace"
            disabled={salvando}
            onClick={() => (falha ? set_aberto(false) : void confirmar())}
          >
            {salvando && <Loader2 className="animate-spin" />}
            {falha ? 'Continuar' : 'Começar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
