// apagar-serie · Seção "Apagar série" no fim da aba Configurações (fora do <form>). Busca o resumo do que some,
// confirma num diálogo destrutivo e, apagada a série, reinicia a série atual e volta à visão geral do canal.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ErroApi, excluir_projeto, resumo_exclusao } from '@/api'
import type { ResumoExclusaoSerie } from '@compartilhado/contratos'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { reiniciar_projeto_atual } from '@/stores/projeto_atual'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

function lista_nomes(nomes: string[]): string {
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
}

export function texto_confirmacao(r: ResumoExclusaoSerie): string {
  const partes = [
    `Somem ${plural(r.episodios, 'episódio', 'episódios')} e a mídia da série, com ${plural(r.audios, 'áudio gerado', 'áudios gerados')} nela.`,
    r.vozes_sem_dono.length > 0
      ? `As vozes ficam no Gerenciar vozes; ${r.vozes_sem_dono.length === 1 ? 'a voz' : 'as vozes'} ${lista_nomes(r.vozes_sem_dono)} ${r.vozes_sem_dono.length === 1 ? 'passa' : 'passam'} a ficar sem dono.`
      : 'As vozes ficam no Gerenciar vozes.',
  ]
  if (r.jobs_ativos > 0) {
    partes.push(`${plural(r.jobs_ativos, 'job ativo será cancelado', 'jobs ativos serão cancelados')}.`)
  }
  partes.push('Não há como desfazer.')
  return partes.join(' ')
}

function mensagem_erro(e: unknown): string {
  if (e instanceof ErroApi) return e.sugestao ? `${e.message} ${e.sugestao}` : e.message
  return e instanceof Error ? e.message : 'Não foi possível apagar a série.'
}

export function SecaoApagarSerie({ projeto_id }: { projeto_id: string }) {
  const navegar = useNavigate()
  const [resumo, set_resumo] = useState<ResumoExclusaoSerie | null>(null)
  const [buscando, set_buscando] = useState(false)
  const [apagando, set_apagando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  async function pedir() {
    set_erro(null)
    set_buscando(true)
    try {
      set_resumo(await resumo_exclusao(projeto_id))
    } catch (e) {
      set_erro(mensagem_erro(e))
    } finally {
      set_buscando(false)
    }
  }

  async function confirmar() {
    set_apagando(true)
    set_erro(null)
    try {
      await excluir_projeto(projeto_id)
      const canal_id = resumo?.canal_id
      set_resumo(null)
      reiniciar_projeto_atual()
      navegar(canal_id ? `/canais/${canal_id}/visao-geral` : '/', { replace: true })
    } catch (e) {
      set_resumo(null)
      set_erro(mensagem_erro(e))
    } finally {
      set_apagando(false)
    }
  }

  return (
    <Card className="mt-8 border-destructive/40" data-testid="secao-apagar-serie">
      <CardContent className="grid gap-3">
        <h2 className="text-base font-semibold">Apagar série</h2>
        <p className="text-sm text-muted-foreground">
          Apaga a série, os episódios e a mídia dela do disco. As vozes ficam no Gerenciar vozes.
        </p>
        {erro && <Alert variant="destructive" data-testid="erro-apagar-serie">{erro}</Alert>}
        <div>
          <Button type="button" variant="destructive" disabled={buscando || apagando} onClick={() => void pedir()}>
            Apagar série
          </Button>
        </div>
      </CardContent>
      <DialogoConfirmar
        aberto={resumo !== null}
        titulo={`Apagar a série "${resumo?.titulo ?? ''}"?`}
        descricao={resumo ? texto_confirmacao(resumo) : undefined}
        texto_confirmar="Apagar série" destrutivo ocupado={apagando}
        testid_confirmar="confirmar-apagar-serie" testid_cancelar="cancelar-apagar-serie"
        on_confirmar={() => void confirmar()} on_cancelar={() => set_resumo(null)}
      />
    </Card>
  )
}
