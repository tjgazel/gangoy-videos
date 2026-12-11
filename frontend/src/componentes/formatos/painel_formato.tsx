// formatos · 5.3 · Painel do formato aberto: nome, descrição, editor por seções e ações.
// Prontos: só leitura, com Duplicar. Os demais: Salvar, Duplicar e Apagar. Rascunho (`novo`): só Salvar.
import { useState } from 'react'
import type { DadosFormato, OrigemCampos } from '@compartilhado/contratos/formato'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { EditorFormato } from './editor_formato'

export interface EdicaoFormato { nome: string; descricao: string; dados: DadosFormato; origem_campos: OrigemCampos }

export interface PainelFormatoProps {
  inicial: EdicaoFormato
  /** Pronto: campos só leitura, sem Salvar nem Apagar. */
  pronto?: boolean
  /** Rascunho ainda não gravado: só Salvar. */
  novo?: boolean
  ao_salvar: (e: EdicaoFormato) => void
  ao_duplicar?: () => void
  ao_apagar?: () => void
}

// O pai troca a `key` (id + atualizado_em) para reiniciar a edição ao abrir outro formato ou depois de salvar.
export function PainelFormato({ inicial, pronto = false, novo = false, ao_salvar, ao_duplicar, ao_apagar }: PainelFormatoProps) {
  const [edicao, set_edicao] = useState<EdicaoFormato>(inicial)
  const sujo = edicao !== inicial
  return (
    <div className="flex flex-col gap-4" data-testid="painel-formato">
      <div className="grid gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="formato-nome" className="text-sm font-medium">Nome</label>
          <Input id="formato-nome" value={edicao.nome} maxLength={80} disabled={pronto} onChange={(e) => set_edicao({ ...edicao, nome: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="formato-descricao" className="text-sm font-medium">Descrição</label>
          <Textarea id="formato-descricao" value={edicao.descricao} maxLength={300} disabled={pronto} onChange={(e) => set_edicao({ ...edicao, descricao: e.target.value })} />
        </div>
      </div>
      {pronto ? <p className="text-sm text-muted-foreground">Formato pronto: não se edita. Duplique para ajustar uma cópia.</p> : null}
      <EditorFormato
        dados={edicao.dados}
        origem_campos={edicao.origem_campos}
        somente_leitura={pronto}
        ao_mudar={(dados, origem_campos) => set_edicao({ ...edicao, dados, origem_campos })}
      />
      <div className="flex flex-wrap gap-2">
        {pronto ? null : (
          <Button type="button" disabled={edicao.nome.trim() === '' || (!novo && !sujo)} onClick={() => ao_salvar(edicao)}>Salvar</Button>
        )}
        {novo || !ao_duplicar ? null : <Button type="button" variant="outline" onClick={ao_duplicar}>Duplicar</Button>}
        {pronto || novo || !ao_apagar ? null : <Button type="button" variant="destructive" onClick={ao_apagar}>Apagar</Button>}
      </div>
    </div>
  )
}
