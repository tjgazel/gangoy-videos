// pacote-publicacao · 6.3 e 6.4/6.5 · Seção "Pacote" no topo da tela do episódio: sem pacote, "Gerar pacote"; gerando, o progresso;
// rascunho, o formulário aberto; aprovado, um resumo recolhido com "Editar". No fim vêm a capa e, com pacote aprovado, a descrição e as tags.
import { useState } from 'react'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { use_geracao_episodio } from '@/componentes/episodio/tela/use_geracao_episodio'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { url_capa } from '@/api_pacote'
import { CapaPacote } from './capa_pacote'
import { PublicacaoPacote } from './publicacao_pacote'
import { RascunhoPacote } from './rascunho_pacote'
import type { use_pacote } from './use_pacote'

export interface SecaoPacoteProps {
  projeto_id: string
  numero: number
  /** Retorno de `use_pacote`; fica na tela para o cabeçalho saber se o pacote já foi aprovado. */
  pacote: ReturnType<typeof use_pacote>
  /** O episódio já tem cenas (libera a descrição e as tags, em 6.5). */
  tem_cenas: boolean
}

export function SecaoPacote({ projeto_id, numero, pacote: p, tem_cenas }: SecaoPacoteProps) {
  const g = use_geracao_episodio(projeto_id, numero)
  const [instrucao, set_instrucao] = useState('')
  const [editando, set_editando] = useState(false)
  const [confirmando, set_confirmando] = useState<'pacote' | 'episodio' | null>(null)
  const dados = p.dados
  const aprovado = dados?.estado === 'aprovado'
  const pacote = dados?.pacote ?? null
  const job_erro = p.job_pacote?.status === 'erro' ? p.job_pacote : null

  async function gerar(com_instrucao?: string) {
    set_confirmando(null)
    set_editando(false)
    if (await p.gerar(com_instrucao)) set_instrucao('')
  }

  const erro_de_chamada = p.erro ?? (g.erro ? { mensagem: g.erro } : null)

  return (
    <section className="my-4 rounded-lg border p-4" data-testid="secao-pacote" aria-label="Pacote">
      <h3 className="mb-3 text-base font-semibold">Pacote</h3>

      {erro_de_chamada && (
        <AlertaErro erro={erro_de_chamada.mensagem} testid="pacote-erro" className="mb-3">
          {'sugestao' in erro_de_chamada && erro_de_chamada.sugestao && <p className="mt-1 text-sm">{erro_de_chamada.sugestao}</p>}
        </AlertaErro>
      )}
      {p.erro_carga && <AlertaErro erro={p.erro_carga.mensagem} testid="pacote-erro-carga" className="mb-3" />}
      {p.carregando && <ProgressoIndeterminado aria-label="Carregando o pacote" />}

      {p.pacote_ativo && p.job_pacote ? (
        <div data-testid="pacote-gerando"><ProgressoJob job={p.job_pacote} /></div>
      ) : (
        <>
          {job_erro && (
            <p className="mb-3 text-sm text-destructive" data-testid="pacote-erro-job">
              {job_erro.mensagem ?? 'Não foi possível gerar o pacote.'}
              {job_erro.sugestao ? ` ${job_erro.sugestao}` : ''}
            </p>
          )}

          {dados && !pacote && (
            <div className="grid gap-2" data-testid="pacote-sem">
              <p className="text-sm text-muted-foreground">
                O pacote reúne o título, a promessa e a capa do episódio. Gere uma proposta, ajuste e aprove antes de escrever o roteiro.
              </p>
              <Label htmlFor="pacote-instrucao">Instrução (opcional)</Label>
              <Textarea
                id="pacote-instrucao" rows={2} value={instrucao} placeholder="Ex.: títulos mais curtos, com tom de mistério"
                onChange={(e) => set_instrucao(e.target.value)}
              />
              <div>
                <Button type="button" disabled={p.ocupado} data-testid="gerar-pacote" onClick={() => void gerar(instrucao)}>
                  {job_erro ? 'Gerar de novo' : 'Gerar pacote'}
                </Button>
              </div>
            </div>
          )}

          {pacote && dados && aprovado && !editando && (
            <div className="flex flex-wrap items-start gap-4" data-testid="pacote-resumo">
              {dados.capa.existe && (
                <img
                  src={url_capa(projeto_id, numero, pacote.capa_assinatura ?? pacote.atualizado_em)} alt="Capa do episódio"
                  className="h-24 w-auto rounded-md border" data-testid="pacote-miniatura"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium" data-testid="pacote-resumo-titulo">{pacote.titulo}</p>
                <p className="text-sm text-muted-foreground" data-testid="pacote-resumo-promessa">{pacote.promessa}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={p.ocupado} onClick={() => set_editando(true)}>Editar</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={p.ocupado} onClick={() => set_confirmando('pacote')}>Gerar de novo</Button>
                </div>
              </div>
            </div>
          )}

          {pacote && dados && (!aprovado || editando) && (
            <div className="grid gap-3">
              <RascunhoPacote
                key={pacote.atualizado_em} pacote={pacote} exemplos={dados.exemplos} ocupado={p.ocupado}
                aprovado={aprovado} on_salvar={p.salvar} on_aprovar={p.aprovar}
              />
              <div className="flex flex-wrap gap-2">
                {aprovado && <Button type="button" variant="secondary" size="sm" onClick={() => set_editando(false)}>Recolher</Button>}
                <Button type="button" variant="ghost" size="sm" disabled={p.ocupado} onClick={() => set_confirmando('pacote')}>Gerar de novo</Button>
              </div>
            </div>
          )}

          {dados?.roteiro_desatualizado && (
            <div className="mt-3 rounded-md border border-amber-500/50 p-3 text-sm" data-testid="pacote-roteiro-desatualizado">
              <p>O roteiro foi escrito com outro título ou promessa. Gere o episódio de novo para o roteiro seguir o pacote aprovado.</p>
              <Button type="button" variant="secondary" size="sm" className="mt-2" disabled={g.ocupado} onClick={() => set_confirmando('episodio')}>
                Gerar de novo este episódio
              </Button>
            </div>
          )}

          {pacote && dados && <CapaPacote projeto_id={projeto_id} numero={numero} pacote={p} />}
          {pacote && dados && aprovado && <PublicacaoPacote pacote={p} tem_cenas={tem_cenas} />}
        </>
      )}

      <DialogoConfirmar
        aberto={confirmando === 'pacote'} titulo="Gerar o pacote de novo?"
        descricao={aprovado ? 'O pacote atual será substituído e a aprovação será desfeita; você aprova de novo depois de revisar.' : 'O rascunho atual será substituído pelo novo.'}
        texto_confirmar="Gerar de novo" testid_confirmar="confirmar-regerar-pacote"
        on_confirmar={() => void gerar(undefined)} on_cancelar={() => set_confirmando(null)}
      />
      <DialogoConfirmar
        aberto={confirmando === 'episodio'} titulo="Gerar de novo este episódio?"
        descricao="As cenas deste episódio e dos seguintes serão apagadas; os episódios seguintes voltam a pendentes e perdem a conclusão."
        texto_confirmar="Gerar de novo" testid_confirmar="confirmar-regerar-episodio-pacote"
        on_confirmar={() => { set_confirmando(null); void g.gerar_cenas() }} on_cancelar={() => set_confirmando(null)}
      />
    </section>
  )
}
