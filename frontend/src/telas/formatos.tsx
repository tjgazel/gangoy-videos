// formatos · 5.3 · Tela Formatos (`/formatos`): lista (prontos e da biblioteca), "Novo" por três caminhos, editor do formato aberto.
import { useState } from 'react'
import { CAMINHOS_FORMATO, type Formato, type OrigemCampos } from '@compartilhado/contratos/formato'
import { Plus } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { DialogoNovoFormato } from '@/componentes/formatos/dialogo_novo_formato'
import { GeracaoFormato } from '@/componentes/formatos/geracao_formato'
import { ListaFormatos } from '@/componentes/formatos/lista_formatos'
import { PainelFormato, type EdicaoFormato } from '@/componentes/formatos/painel_formato'
import { ID_RASCUNHO, use_formatos } from '@/componentes/formatos/use_formatos'

const da_edicao = (f: Formato): EdicaoFormato => ({ nome: f.nome, descricao: f.descricao, dados: f.dados, origem_campos: f.origem_campos })

export default function Formatos() {
  const estado = use_formatos()
  const [novo_aberto, set_novo_aberto] = useState(false)
  const [apagando, set_apagando] = useState(false)
  const [rascunho, set_rascunho] = useState<EdicaoFormato | null>(null)

  const aberto = estado.formatos.find((f) => f.id === estado.aberto_id) ?? null
  const em_rascunho = estado.aberto_id === ID_RASCUNHO && rascunho !== null

  function comecar_do_zero() {
    const base = estado.base_zero
    if (!base) return
    const voce = Object.fromEntries(CAMINHOS_FORMATO.map((c) => [c, 'voce'])) as OrigemCampos
    set_rascunho({ nome: 'Novo formato', descricao: '', dados: structuredClone(base.dados), origem_campos: voce })
    estado.abrir(ID_RASCUNHO)
    set_novo_aberto(false)
  }

  async function salvar(e: EdicaoFormato) {
    if (em_rascunho) {
      await estado.criar({ nome: e.nome.trim(), descricao: e.descricao, dados: e.dados })
      set_rascunho(null)
    } else if (aberto) {
      await estado.salvar(aberto.id, { nome: e.nome.trim(), descricao: e.descricao, dados: e.dados })
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-6" data-testid="tela-formatos">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Formatos</h1>
        <Button type="button" className="ml-auto" onClick={() => set_novo_aberto(true)}><Plus /> Novo</Button>
      </div>
      <p className="text-sm text-muted-foreground">Como o vídeo é contado: forma, corpo, falas, tom e estilo de cena. Cada série guarda a própria cópia.</p>

      {estado.job ? <GeracaoFormato job={estado.job} ao_fechar={estado.fechar_job} /> : null}
      {estado.erro || estado.erro_carga ? (
        <Alert variant="destructive" data-testid="erro-formatos">
          <AlertDescription>
            {(estado.erro ?? estado.erro_carga)?.mensagem}
            {(estado.erro ?? estado.erro_carga)?.sugestao ? ` ${(estado.erro ?? estado.erro_carga)?.sugestao}` : ''}
          </AlertDescription>
        </Alert>
      ) : null}

      {estado.carregando ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
          <ListaFormatos prontos={estado.prontos} biblioteca={estado.biblioteca} aberto_id={estado.aberto_id} abrir={estado.abrir} />
          <div>
            {aberto ? (
              <PainelFormato
                key={`${aberto.id}:${aberto.atualizado_em}`}
                inicial={da_edicao(aberto)}
                pronto={aberto.origem === 'pronto'}
                ao_salvar={(e) => void salvar(e)}
                ao_duplicar={() => void estado.duplicar(aberto.id)}
                ao_apagar={() => set_apagando(true)}
              />
            ) : em_rascunho ? (
              <PainelFormato key={ID_RASCUNHO} inicial={rascunho} novo ao_salvar={(e) => void salvar(e)} />
            ) : (
              <p className="text-sm text-muted-foreground">Escolha um formato na lista ou crie um novo.</p>
            )}
          </div>
        </div>
      )}

      <DialogoNovoFormato
        aberto={novo_aberto}
        ao_fechar={() => set_novo_aberto(false)}
        prontos={estado.prontos}
        ao_duplicar={(id) => { set_novo_aberto(false); void estado.duplicar(id) }}
        ao_gerar={(ids) => { set_novo_aberto(false); void estado.gerar(ids) }}
        ao_do_zero={comecar_do_zero}
      />
      <DialogoConfirmar
        aberto={apagando}
        titulo="Apagar este formato?"
        descricao="As séries que já usam este formato não mudam: cada uma guarda a própria cópia. O formato some só da biblioteca."
        texto_confirmar="Apagar formato"
        destrutivo
        on_cancelar={() => set_apagando(false)}
        on_confirmar={() => { set_apagando(false); if (aberto) void estado.apagar(aberto.id) }}
      />
    </div>
  )
}
