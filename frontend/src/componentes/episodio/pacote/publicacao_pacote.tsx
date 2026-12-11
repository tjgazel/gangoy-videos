// pacote-publicacao · 6.5 · Descrição e tags na seção Pacote: gerar, editar com contadores (5.000 e 500), salvar e copiar.
// Sem cenas no episódio, o bloco só avisa "Disponível depois do roteiro".
import { useState } from 'react'
import { MAX_DESCRICAO, MAX_SOMA_TAGS, soma_tags } from '@compartilhado/contratos/pacote'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { use_pacote } from './use_pacote'

export interface PublicacaoPacoteProps {
  pacote: ReturnType<typeof use_pacote>
  tem_cenas: boolean
}

const tags_de = (texto: string): string[] => texto.split(',').map((t) => t.trim()).filter(Boolean)

export function PublicacaoPacote({ pacote: p, tem_cenas }: PublicacaoPacoteProps) {
  const salvo = p.dados?.pacote
  if (!salvo) return null
  if (!tem_cenas) {
    return (
      <div className="mt-4" data-testid="publicacao-pacote">
        <h4 className="text-sm font-semibold">Descrição e tags</h4>
        <p className="text-sm text-muted-foreground">Disponível depois do roteiro</p>
      </div>
    )
  }
  // `key` recria o formulário quando a descrição ou as tags mudam no servidor (job concluído ou salvamento).
  return <Formulario key={`${salvo.atualizado_em}|${salvo.descricao}|${salvo.tags.join(',')}`} p={p} />
}

function Formulario({ p }: { p: ReturnType<typeof use_pacote> }) {
  const salvo = p.dados!.pacote!
  const [descricao, set_descricao] = useState(salvo.descricao)
  const [texto_tags, set_texto_tags] = useState(salvo.tags.join(', '))
  const tags = tags_de(texto_tags)
  const soma = soma_tags(tags)
  const estourou_tags = soma > MAX_SOMA_TAGS
  const estourou_descricao = descricao.length > MAX_DESCRICAO
  const tem_texto = salvo.descricao.trim() !== '' || salvo.tags.length > 0
  const gerando = p.descricao_ativa
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t) }

  return (
    <div className="mt-4 grid gap-2" data-testid="publicacao-pacote">
      <h4 className="text-sm font-semibold">Descrição e tags</h4>
      {gerando && p.job_descricao ? (
        <div data-testid="descricao-gerando"><ProgressoJob job={p.job_descricao} /></div>
      ) : (
        <div>
          <Button type="button" variant="secondary" size="sm" disabled={p.ocupado} onClick={() => void p.descricao()}>
            {tem_texto ? 'Gerar de novo' : 'Gerar descrição e tags'}
          </Button>
        </div>
      )}
      {p.job_descricao?.status === 'erro' && !gerando && (
        <p className="text-sm text-destructive" data-testid="descricao-erro-job">
          {p.job_descricao.mensagem ?? 'Não foi possível gerar a descrição.'}{p.job_descricao.sugestao ? ` ${p.job_descricao.sugestao}` : ''}
        </p>
      )}
      <div className="flex items-center justify-between">
        <Label htmlFor="pacote-descricao">Descrição</Label>
        <span className={estourou_descricao ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{descricao.length}/{MAX_DESCRICAO}</span>
      </div>
      <Textarea id="pacote-descricao" rows={6} value={descricao} onChange={(e) => set_descricao(e.target.value)} />
      <div className="flex items-center justify-between">
        <Label htmlFor="pacote-tags">Tags (separadas por vírgula)</Label>
        <span className={estourou_tags ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{soma}/{MAX_SOMA_TAGS}</span>
      </div>
      <Textarea id="pacote-tags" rows={2} value={texto_tags} onChange={(e) => set_texto_tags(e.target.value)} />
      {estourou_tags && <p className="text-sm text-destructive">As tags somam mais de {MAX_SOMA_TAGS} caracteres.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={p.ocupado || gerando || estourou_tags || estourou_descricao} onClick={() => void p.salvar({ descricao, tags })}>Salvar</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => copiar(salvo.titulo ?? '')}>Copiar título</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => copiar(descricao)}>Copiar descrição</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => copiar(tags.join(', '))}>Copiar tags</Button>
      </div>
    </div>
  )
}
