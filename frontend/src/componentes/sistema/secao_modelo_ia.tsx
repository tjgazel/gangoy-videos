// modelo-padrao · 5.2 · Seção "Modelo de IA" da tela Sistema: o modelo com visão que todos os jobs de IA usam.
// Sem modelo gravado, a sugestão vem selecionada mas só é gravada no clique em "Salvar".
import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { ListaModelosIa, ModeloIa } from '@compartilhado/contratos/modelo_ia'
import { definir_modelo_ollama, listar_modelos_ollama } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { use_carregar } from '@/hooks/use_carregar'

const BYTES_POR_GB = 1024 ** 3

function titulo_opcao(m: ModeloIa): string {
  if (m.tamanho_bytes == null) return m.nome
  return `${m.nome} · ${(m.tamanho_bytes / BYTES_POR_GB).toFixed(1).replace('.', ',')} GB`
}

// Modelo que a seleção mostra ao abrir: o gravado (se ainda instalado) ou, na primeira vez, o sugerido.
function selecao_inicial(l: ListaModelosIa): string {
  if (l.escolhido && l.escolhido_instalado) return l.escolhido
  if (!l.escolhido && l.sugerido) return l.sugerido
  return ''
}

export function SecaoModeloIa() {
  const { dados, carregando, erro, recarregar } = use_carregar(() => listar_modelos_ollama(), [])
  const [lista, set_lista] = useState<ListaModelosIa | null>(null)
  const [selecionado, set_selecionado] = useState('')
  const [salvando, set_salvando] = useState(false)
  const [erro_salvar, set_erro_salvar] = useState('')
  const [sugestao_salvar, set_sugestao_salvar] = useState('')

  useEffect(() => {
    if (!dados) return
    set_lista(dados)
    set_selecionado(selecao_inicial(dados))
  }, [dados])

  async function salvar(): Promise<void> {
    set_salvando(true)
    set_erro_salvar('')
    set_sugestao_salvar('')
    try {
      const nova = await definir_modelo_ollama(selecionado)
      set_lista(nova)
      set_selecionado(selecao_inicial(nova))
    } catch (e) {
      set_erro_salvar(e instanceof Error ? e.message : 'Não foi possível salvar o modelo.')
      set_sugestao_salvar((e as { sugestao?: string }).sugestao ?? '')
    } finally {
      set_salvando(false)
    }
  }

  let corpo
  if (erro) {
    corpo = (
      <EstadoTela
        estado="erro"
        mensagem={erro instanceof Error ? erro.message : 'Não foi possível ler os modelos do Ollama.'}
        sugestao={(erro as { sugestao?: string }).sugestao}
        on_tentar={() => void recarregar()}
      />
    )
  } else if (!lista || carregando && !dados) {
    corpo = <p className="text-sm text-muted-foreground" role="status">Carregando os modelos…</p>
  } else if (lista.modelos.length === 0) {
    corpo = (
      <p className="text-sm text-muted-foreground" data-testid="modelo-ia-vazio">
        Nenhum modelo com visão instalado no Ollama. Instale um (por exemplo, com `ollama pull` de um modelo com
        visão) e volte aqui.
      </p>
    )
  } else {
    const atual = lista.modelos.find((m) => m.nome === selecionado)
    const eh_sugestao = !lista.escolhido && !!selecionado && selecionado === lista.sugerido
    corpo = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          Este modelo, com visão, é usado em todas as tarefas de IA do app (enredo, tradução, referências e radar).
        </p>
        {lista.escolhido && !lista.escolhido_instalado && (
          <Alert variant="aviso" data-testid="modelo-ia-desinstalado">
            <AlertTriangle />
            <AlertDescription>
              O modelo gravado ({lista.escolhido}) não está mais instalado. Escolha outro e salve.
            </AlertDescription>
          </Alert>
        )}
        <CampoSelecao
          id="modelo-ia"
          rotulo="Modelo"
          valor={selecionado || null}
          opcoes={lista.modelos.map((m) => ({ valor: m.nome, titulo: titulo_opcao(m) }))}
          on_change={(v) => set_selecionado(v ?? '')}
          dica={eh_sugestao ? 'Sugestão: confirme em Salvar' : undefined}
          disabled={salvando}
          data-testid="seletor-modelo-ia"
        />
        {atual?.cabe_na_vram === false && (
          <Alert variant="aviso" data-testid="modelo-ia-vram">
            <AlertTriangle />
            <AlertDescription>
              Este modelo não cabe na memória de vídeo da placa
              {lista.vram_total_gb != null ? ` (${lista.vram_total_gb} GB)` : ''} e pode ficar lento ou falhar. Você
              pode salvá-lo mesmo assim.
            </AlertDescription>
          </Alert>
        )}
        {erro_salvar && (
          <AlertaErro erro={erro_salvar} testid="erro-modelo-ia">
            {sugestao_salvar && <p className="mt-1 text-sm">{sugestao_salvar}</p>}
          </AlertaErro>
        )}
        <div>
          <Button type="button" disabled={salvando || !selecionado} data-testid="btn-salvar-modelo-ia" onClick={() => void salvar()}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <Card className="mb-8" data-testid="secao-modelo-ia">
      <CardHeader><CardTitle className="text-base">Modelo de IA</CardTitle></CardHeader>
      <CardContent>{corpo}</CardContent>
    </Card>
  )
}
