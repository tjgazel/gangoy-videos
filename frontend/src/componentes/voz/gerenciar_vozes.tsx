// vozes-padrao · 4.11 · Modal "Gerenciar vozes" da tela Sistema: todas as vozes locais, padrão primeiro,
// com etiqueta, gênero e faixa; ouvir a prévia; renomear na própria linha (lápis abre o campo; Enter/Salvar
// grava, Esc/Cancelar desiste); excluir com confirmação; "Restaurar vozes padrão" quando falta alguma.
//
// Uso: {aberto && <GerenciarVozes on_fechar={() => set_aberto(false)} on_vozes_alteradas={recarregar} />}
//  - `on_vozes_alteradas` é chamado depois de renomear, excluir ou restaurar (o pai recarrega o catálogo).
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { LinhaVoz } from './linha_voz'
import { use_gerenciar_vozes } from './use_gerenciar_vozes'

export interface GerenciarVozesProps {
  on_fechar: () => void
  on_vozes_alteradas?: () => void
}

export function GerenciarVozes({ on_fechar, on_vozes_alteradas }: GerenciarVozesProps) {
  const g = use_gerenciar_vozes(on_vozes_alteradas)
  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto) on_fechar() }}>
      <DialogContent
        showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-[680px]" data-testid="modal-gerenciar-vozes"
        aria-describedby={undefined}
        // Esc com uma linha em edição só cancela a edição.
        onEscapeKeyDown={(e) => { if (g.editando) { e.preventDefault(); g.cancelar_renomear() } }}
      >
        <DialogHeader className="flex-row items-center justify-between">
          <DialogTitle>Gerenciar vozes</DialogTitle>
          <Button type="button" variant="ghost" size="sm" data-testid="btn-fechar-gerenciar-vozes" onClick={on_fechar}>Fechar</Button>
        </DialogHeader>
        <AlertaErro erro={g.erro} testid="erro-gerenciar-vozes" />
        {g.carregando_lista ? (
          <Skeleton className="h-10 w-full" role="status" aria-label="Carregando as vozes" />
        ) : g.vozes.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="sem-vozes">Nenhuma voz cadastrada.</p>
        ) : (
          <ul className="divide-y">
            {g.vozes.map((v) => (
              <LinhaVoz
                key={v.id} voz={v} editando={g.editando === v.id} nome_editado={g.nome_editado} salvando_nome={g.salvando_nome}
                tocando={g.tocando === v.id} on_nome_editado={g.set_nome_editado} on_salvar_nome={() => void g.salvar_renomear()}
                on_cancelar_nome={g.cancelar_renomear} on_ouvir={() => void g.ouvir(v.id)}
                on_renomear={() => g.abrir_renomear(v)} on_excluir={() => g.set_a_excluir(v)}
              />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button" variant="secondary" size="sm" disabled={g.faltam_padrao === 0 || g.restaurando}
            data-testid="btn-restaurar-vozes-padrao" onClick={() => void g.restaurar()}
          >
            {g.restaurando && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            Restaurar vozes padrão
          </Button>
          {g.faltam_padrao === 0 ? (
            <span className="text-xs text-muted-foreground" data-testid="padrao-completas">Todas as vozes padrão estão instaladas.</span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {g.faltam_padrao === 1 ? 'Falta 1 voz padrão.' : `Faltam ${g.faltam_padrao} vozes padrão.`}
            </span>
          )}
        </div>
        <DialogoConfirmar
          aberto={g.a_excluir !== null} titulo={`Apagar a voz "${g.a_excluir?.nome ?? ''}"?`}
          descricao={`A voz sai da lista. Se ela estiver em uso num projeto, o app avisa e não apaga.${g.a_excluir?.padrao ? ' Uma voz padrão pode voltar com "Restaurar vozes padrão".' : ''}`}
          texto_confirmar="Apagar" destrutivo ocupado={g.excluindo} testid="confirmar-exclusao"
          testid_confirmar="confirmar-exclusao-sim" testid_cancelar="confirmar-exclusao-nao"
          on_confirmar={() => void g.confirmar_exclusao()} on_cancelar={() => g.set_a_excluir(null)}
        />
      </DialogContent>
    </Dialog>
  )
}
