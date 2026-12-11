// apagar-serie · "Apagar canal" na aba Identidade. Com séries o botão fica desabilitado (o backend recusa com 409):
// o usuário apaga as séries antes. Sem séries, confirma num diálogo destrutivo e volta à lista de canais.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { listar_series } from '@/api'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { use_carregar } from '@/hooks/use_carregar'
import { useCanaisStore } from '@/stores/canais'

export function SecaoApagarCanal({ canal_id, nome }: { canal_id: string; nome: string }) {
  const navegar = useNavigate()
  const excluir = useCanaisStore((s) => s.excluir)
  // Sem a contagem (falha de rede) o botão fica liberado: o backend ainda recusa com 409 se houver séries.
  const { dados, carregando } = use_carregar(() => listar_series(canal_id), [canal_id])
  const num_series = dados?.length ?? 0
  const [aberto, set_aberto] = useState(false)
  const [apagando, set_apagando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  async function confirmar() {
    set_apagando(true)
    set_erro(null)
    try {
      await excluir(canal_id)
      set_aberto(false)
      navegar('/canais', { replace: true })
    } catch (e) {
      set_aberto(false)
      set_erro(e instanceof Error ? e.message : 'Não foi possível apagar o canal.')
    } finally {
      set_apagando(false)
    }
  }

  return (
    <section className="grid gap-3 rounded-xl border border-destructive/40 bg-card p-6 lg:col-span-2" data-testid="secao-apagar-canal">
      <h2 className="text-base font-semibold">Apagar canal</h2>
      {num_series > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="aviso-apagar-canal">
          {num_series === 1 ? 'Apague a série do canal antes.' : `Apague as ${num_series} séries do canal antes.`}{' '}
          <Link to={`/canais/${canal_id}/series`} className="underline underline-offset-2">Ir para Séries</Link>
        </p>
      )}
      {erro && <Alert variant="destructive" data-testid="erro-apagar-canal">{erro}</Alert>}
      <div>
        <Button type="button" variant="destructive" disabled={carregando || num_series > 0 || apagando} onClick={() => set_aberto(true)}>
          Apagar canal
        </Button>
      </div>
      <DialogoConfirmar
        aberto={aberto}
        titulo={`Apagar o canal "${nome}"?`}
        descricao="O logo e os vínculos com referências saem junto com o canal. Não há como desfazer."
        texto_confirmar="Apagar canal" destrutivo ocupado={apagando}
        testid_confirmar="confirmar-apagar-canal" testid_cancelar="cancelar-apagar-canal"
        on_confirmar={() => void confirmar()} on_cancelar={() => set_aberto(false)}
      />
    </section>
  )
}
