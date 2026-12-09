// Aba "Desenhar" do CriarVoz: descrição, modelo de tradução, gênero/faixa, frase de teste e variações.
import { Info } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { CamposGeneroFaixa } from './campos_genero_faixa'
import type { ModeloTraducao } from './use_modelo_traducao'
import { LETRAS, type DesenharVoz } from './use_desenhar_voz'
import { VariacoesVoz } from './variacoes_voz'

export interface AbaDesenharVozProps {
  voz: DesenharVoz
  modelo: ModeloTraducao
}

export function AbaDesenharVoz({ voz: d, modelo }: AbaDesenharVozProps) {
  const v = d.variacoes
  return (
    <div className="grid gap-3">
      <Alert variant="info" data-testid="ajuda-desenhar">
        <Info aria-hidden="true" />
        <AlertDescription>
          Descreva com clareza, por exemplo 'voz feminina suave e acolhedora, narradora de documentário'.
          Se não gostar, peça outra variação. Evite 'grave' para voz de mulher.
        </AlertDescription>
      </Alert>
      <CampoFormulario rotulo="Nome" id="desenhar-nome">
        <Input value={d.nome} onChange={(e) => d.set_nome(e.target.value)} data-testid="nome-voz-desenhada" />
      </CampoFormulario>
      <CampoFormulario rotulo="Descrição da voz" id="desenhar-descricao">
        <Textarea rows={2} value={d.descricao} onChange={(e) => d.set_descricao(e.target.value)} data-testid="descricao-voz" />
      </CampoFormulario>
      {modelo.usa_campo && modelo.modelos && (
        modelo.modelos.length > 0 ? (
          <CampoSelecao
            id="desenhar-modelo" rotulo="Modelo para traduzir" valor={modelo.escolhido}
            opcoes={modelo.modelos.map((m) => ({ valor: m, titulo: m }))}
            on_change={modelo.set_escolhido} data-testid="modelo-traducao"
          />
        ) : (
          <span className="text-xs text-muted-foreground" data-testid="aviso-sem-ollama">
            Sem Ollama: escreva a descrição em inglês.
          </span>
        )
      )}
      <CamposGeneroFaixa prefixo="desenhar" genero={d.genero} faixa={d.faixa} on_genero={d.set_genero} on_faixa={d.set_faixa} />
      <CampoFormulario rotulo="Frase de teste" id="desenhar-frase">
        <Input maxLength={300} value={d.frase} onChange={(e) => d.set_frase(e.target.value)} data-testid="frase-voz" />
      </CampoFormulario>
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" disabled={!d.pode_ouvir} data-testid="btn-ouvir" onClick={() => void d.pedir_previa(false)}>
          Gerar 3 variações
        </Button>
        <Button type="button" variant="ghost" disabled={!d.pode_ouvir || !d.ouvida_vale} data-testid="btn-outra-variacao" onClick={() => void d.pedir_previa(true)}>
          Outras variações
        </Button>
      </div>
      {v && v.itens.length > 0 && <VariacoesVoz itens={v.itens} escolhida={d.escolhida} on_escolher={d.set_escolhida} />}
      {v?.descricao_modelo && v.descricao_modelo !== v.descricao && (
        <span className="text-xs text-muted-foreground" data-testid="descricao-modelo">Enviado ao modelo: {v.descricao_modelo}</span>
      )}
      {d.ocupado && v && (
        <span className="text-xs text-muted-foreground">Gerando variação {Math.min(v.itens.length + 1, LETRAS.length)} de 3…</span>
      )}
    </div>
  )
}
