// pacote-publicacao · 6.2 · Rascunho do pacote: título (variações ou à mão), promessa, conceito e texto da capa, prompt da
// imagem em "Avançado" e os exemplos das referências. "Aprovar e escrever o roteiro" salva o que foi editado e aprova.
import { useState } from 'react'
import { MAX_CAPA_TEXTO, type ExemplosPacote, type Pacote, type PedidoAtualizarPacote } from '@compartilhado/contratos/pacote'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TitulosPacote } from './titulos_pacote'

export interface RascunhoPacoteProps {
  pacote: Pacote
  exemplos: ExemplosPacote
  ocupado?: boolean
  on_salvar: (campos: PedidoAtualizarPacote) => Promise<boolean>
  on_aprovar: () => Promise<boolean>
  /** Editando um pacote já aprovado: o botão só salva (a aprovação não se desfaz ao editar). */
  aprovado?: boolean
}

/** O que falta para aprovar; vazio quando pode. */
export function faltas_para_aprovar(c: { titulo: string; promessa: string; capa_conceito: string; capa_texto: string }): string[] {
  const faltas: string[] = []
  if (!c.titulo.trim()) faltas.push('o título')
  if (!c.promessa.trim()) faltas.push('a promessa')
  if (!c.capa_conceito.trim()) faltas.push('o conceito da capa')
  if (!c.capa_texto.trim()) faltas.push('o texto da capa')
  return faltas
}

export function RascunhoPacote({ pacote, exemplos, ocupado, on_salvar, on_aprovar, aprovado }: RascunhoPacoteProps) {
  const [titulo, set_titulo] = useState(pacote.titulo ?? '')
  const [promessa, set_promessa] = useState(pacote.promessa)
  const [conceito, set_conceito] = useState(pacote.capa_conceito)
  const [texto, set_texto] = useState(pacote.capa_texto)
  const [prompt, set_prompt] = useState(pacote.capa_prompt)
  const campos = { titulo: titulo.trim(), promessa, capa_conceito: conceito, capa_texto: texto, capa_prompt: prompt }
  const faltas = faltas_para_aprovar({ titulo, promessa, capa_conceito: conceito, capa_texto: texto })
  const motivo = faltas.length ? `Falta preencher ${faltas.join(', ')}.` : null
  const tem_exemplos = exemplos.titulos.length > 0 || exemplos.ganchos.length > 0

  async function aprovar() {
    if (!(await on_salvar(campos))) return
    if (!aprovado) await on_aprovar()
  }

  return (
    <div className="grid gap-4" data-testid="rascunho-pacote">
      <TitulosPacote variacoes={pacote.titulos} titulo={titulo} on_mudar={set_titulo} desabilitado={ocupado} />

      <div className="grid gap-1.5">
        <Label htmlFor="pacote-promessa">Promessa do episódio</Label>
        <Textarea id="pacote-promessa" rows={2} maxLength={200} value={promessa} disabled={ocupado} data-testid="pacote-promessa" onChange={(e) => set_promessa(e.target.value)} />
        <span className="text-xs text-muted-foreground">{promessa.length}/200</span>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="pacote-conceito">Conceito da capa</Label>
        <Textarea id="pacote-conceito" rows={2} maxLength={300} value={conceito} disabled={ocupado} data-testid="pacote-conceito" onChange={(e) => set_conceito(e.target.value)} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="pacote-capa-texto">Texto da capa</Label>
        <Input id="pacote-capa-texto" maxLength={MAX_CAPA_TEXTO} value={texto} disabled={ocupado} data-testid="pacote-capa-texto" onChange={(e) => set_texto(e.target.value)} />
        <span className="text-xs text-muted-foreground" data-testid="capa-texto-contador">{texto.length}/{MAX_CAPA_TEXTO}</span>
      </div>

      <SecaoRecolhivel titulo="Avançado" testid="pacote-avancado" forcar_montagem>
        <div className="grid gap-1.5">
          <Label htmlFor="pacote-capa-prompt">Prompt da imagem da capa (em inglês)</Label>
          <Textarea id="pacote-capa-prompt" rows={3} maxLength={600} value={prompt} disabled={ocupado} data-testid="pacote-capa-prompt" onChange={(e) => set_prompt(e.target.value)} />
        </div>
      </SecaoRecolhivel>

      {tem_exemplos && (
        <SecaoRecolhivel titulo="Exemplos das referências" testid="pacote-exemplos" forcar_montagem>
          <ul className="list-disc pl-5 text-sm" data-testid="exemplos-titulos">
            {exemplos.titulos.map((t, i) => <li key={`t${i}`}>{t}</li>)}
          </ul>
          {exemplos.ganchos.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-muted-foreground" data-testid="exemplos-ganchos">
              {exemplos.ganchos.map((g, i) => <li key={`g${i}`}>{g}</li>)}
            </ul>
          )}
        </SecaoRecolhivel>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={ocupado || !!motivo} data-testid="aprovar-pacote" onClick={() => void aprovar()}>
          {aprovado ? 'Salvar e manter aprovado' : 'Aprovar e escrever o roteiro'}
        </Button>
        <Button type="button" variant="outline" disabled={ocupado} data-testid="salvar-rascunho-pacote" onClick={() => void on_salvar(campos)}>
          Salvar rascunho
        </Button>
        {motivo && <span className="text-sm text-muted-foreground" data-testid="aprovar-motivo">{motivo}</span>}
      </div>
    </div>
  )
}
