// Seção Workspace da tela Sistema: caminho atual, mover e abrir um workspace existente.
// Depois da troca a API reinicia; a seção espera a API voltar e recarrega a página.
import { useState } from 'react'
import { abrir_workspace, mover_workspace, obter_workspace } from '@/api'
import { aguardar_api_e_recarregar, MENSAGEM_API_NAO_VOLTOU, type OpcoesAguardarApi } from '@/lib/aguardar_api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { use_carregar } from '@/hooks/use_carregar'
import { use_confirmar } from '@/hooks/use_confirmar'

type Acao = 'mover' | 'abrir'

export interface SecaoWorkspaceProps {
  /** Relógio e recarga injetáveis nos testes; em uso real fica o padrão (1 s, até 60 s). */
  espera?: OpcoesAguardarApi
}

export function SecaoWorkspace({ espera }: SecaoWorkspaceProps) {
  // Sem o caminho a seção segue com o traço (falha da leitura é ignorada).
  const { dados } = use_carregar(() => obter_workspace(), [])
  const { confirmar, dialogo } = use_confirmar()
  const [trocando, set_trocando] = useState(false)
  const [reiniciando, set_reiniciando] = useState(false)
  const [espera_esgotada, set_espera_esgotada] = useState(false)
  const [acao, set_acao] = useState<Acao>('mover')
  const [campo_aberto, set_campo_aberto] = useState(false)
  const [caminho_digitado, set_caminho_digitado] = useState('')
  const [erro, set_erro] = useState('')
  const [sugestao, set_sugestao] = useState('')

  async function executar(a: Acao, caminho: string): Promise<void> {
    if (a === 'mover') {
      const ok = await confirmar({
        titulo: 'Mover workspace',
        descricao: 'Os projetos serão copiados para a pasta nova e a antiga será apagada depois que o app reiniciar.',
        texto_confirmar: 'Mover',
        destrutivo: true,
      })
      if (!ok) return
    }
    set_trocando(true)
    set_erro('')
    set_sugestao('')
    try {
      const resposta = await (a === 'mover' ? mover_workspace(caminho) : abrir_workspace(caminho))
      if (resposta.reiniciando) {
        set_reiniciando(true)
        set_espera_esgotada(!(await aguardar_api_e_recarregar(espera)))
      }
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Não foi possível trocar o workspace.')
      set_sugestao((e as { sugestao?: string }).sugestao ?? '')
    } finally {
      set_trocando(false)
    }
  }

  async function iniciar(a: Acao): Promise<void> {
    set_erro('')
    set_sugestao('')
    set_acao(a)
    const ponte = window.gangoy
    if (!ponte?.escolherPastaWorkspace) {
      // Navegador puro: sem seletor nativo, pede o caminho em texto.
      set_campo_aberto(true)
      return
    }
    let pasta: string | null = null
    try {
      pasta = await ponte.escolherPastaWorkspace()
    } catch {
      set_campo_aberto(true)
      return
    }
    if (pasta) await executar(a, pasta)
  }

  async function confirmar_digitado(): Promise<void> {
    const caminho = caminho_digitado.trim()
    if (!caminho) {
      set_erro('Informe o caminho do workspace.')
      return
    }
    await executar(acao, caminho)
  }

  return (
    <section data-testid="secao-workspace" className="grid gap-3">
      <h2 className="text-lg font-semibold">Workspace</h2>
      <div>
        <p className="text-sm">Pasta atual:</p>
        <p className="font-mono text-sm break-all" data-testid="caminho-workspace">{dados?.caminho ?? '—'}</p>
      </div>

      {reiniciando && (
        <p className="text-sm" data-testid="aviso-reinicio">
          {espera_esgotada ? MENSAGEM_API_NAO_VOLTOU : 'O app está reiniciando para usar o novo workspace…'}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={trocando} data-testid="btn-mover-workspace" onClick={() => void iniciar('mover')}>
          {trocando && acao === 'mover' ? 'Movendo…' : 'Mover workspace'}
        </Button>
        <Button type="button" variant="outline" disabled={trocando} data-testid="btn-abrir-workspace" onClick={() => void iniciar('abrir')}>
          Abrir workspace existente
        </Button>
      </div>

      {campo_aberto && (
        <div className="flex items-end gap-2" data-testid="campo-caminho">
          <CampoFormulario rotulo="Caminho do workspace" id="caminho-workspace-entrada" className="flex-1">
            <Input
              data-testid="entrada-caminho-workspace"
              value={caminho_digitado}
              onChange={(e) => set_caminho_digitado(e.target.value)}
            />
          </CampoFormulario>
          <Button type="button" disabled={trocando} data-testid="btn-confirmar-caminho" onClick={() => void confirmar_digitado()}>
            Confirmar
          </Button>
        </div>
      )}

      {erro && (
        <AlertaErro erro={erro} testid="erro-workspace">
          {sugestao && <p className="mt-1 text-sm">{sugestao}</p>}
        </AlertaErro>
      )}
      {dialogo}
    </section>
  )
}
