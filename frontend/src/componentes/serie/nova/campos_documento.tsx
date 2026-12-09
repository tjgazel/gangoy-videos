// Documento da história (opcional): arquivo, modo de uso, nível do resumo e, para PDF, o intervalo
// de páginas com a prévia (começo, fim, caracteres e episódios estimados).
import { CampoArquivo } from '@/componentes/comum/campo_arquivo'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { calcular_intervalo } from './intervalo_paginas'
import type { Ideia, ModoDocumento, NivelResumo } from './tipos'
import { eh_pdf, type EstadoAnalise } from './use_analise_documento'

const MODOS_DOCUMENTO: Array<{ valor: ModoDocumento; rotulo: string; ajuda: string }> = [
  { valor: 'integral', rotulo: 'Integral', ajuda: 'narra o trecho inteiro' },
  { valor: 'resumo', rotulo: 'Resumo fiel', ajuda: 'conta só os fatos relevantes, sem inventar' },
  { valor: 'inspiracao', rotulo: 'Inspiração', ajuda: 'usa o documento como base e pode adaptar' },
]
const NIVEIS_RESUMO: Array<{ valor: NivelResumo; rotulo: string }> = [
  { valor: 'essencial', rotulo: 'Essencial' },
  { valor: 'equilibrado', rotulo: 'Equilibrado' },
  { valor: 'detalhado', rotulo: 'Detalhado' },
]

export interface CamposDocumentoProps {
  valor: Ideia
  minutos?: number
  estado: EstadoAnalise
  on_change: (valor: Ideia) => void
}

/** O intervalo é válido sem PDF analisado ou quando início e fim existem e cabem no limite. */
export function intervalo_valido(valor: Ideia, estado: EstadoAnalise): boolean {
  if (!estado.analise) return true
  const i = calcular_intervalo(estado.analise, valor.pagina_inicio, valor.pagina_fim)
  return !i.erro_inicio && !i.erro_fim
}

export function CamposDocumento({ valor, minutos, estado, on_change }: CamposDocumentoProps) {
  const { analise, analisando, erro } = estado
  const documento = valor.documento
  const modo = valor.modo_documento ?? 'resumo'
  const intervalo = analise ? calcular_intervalo(analise, valor.pagina_inicio, valor.pagina_fim, minutos) : null
  const ajuda_pagina =
    analise?.numeracao === 'posicao'
      ? 'Posição da página no arquivo, não o número impresso'
      : 'Numeração do PDF (a que o leitor de PDF mostra)'
  const atualizar = (parcial: Partial<Ideia>): void => on_change({ ...valor, ...parcial })

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CampoArquivo
            aceitar=".txt,.md,.pdf"
            rotulo="Documento com a história (opcional)"
            texto_botao={documento ? 'Trocar documento' : 'Escolher documento (opcional)'}
            on_escolher={(arquivo) => atualizar({ documento: arquivo })}
          />
          {documento && (
            <>
              <span className="text-sm" data-testid="nome-documento">{documento.name}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => atualizar({ documento: null })}>
                Remover documento
              </Button>
            </>
          )}
          {analisando && <span className="text-sm text-muted-foreground" role="status">Analisando o PDF...</span>}
        </div>
        <p className="text-sm text-muted-foreground">O modelo divide o texto em cenas sem mudar a história.</p>
        {erro && <p className="text-sm text-destructive">{erro}</p>}
      </div>

      {documento && (
        <>
          <div className="grid gap-2">
            <Label id="rotulo-modo-documento">Como usar o documento</Label>
            <RadioGroup
              aria-labelledby="rotulo-modo-documento"
              value={modo}
              data-testid="seletor-modo-documento"
              onValueChange={(v) => atualizar({ modo_documento: v as ModoDocumento })}
            >
              {MODOS_DOCUMENTO.map((m) => (
                <div key={m.valor} className="flex items-center gap-2">
                  <RadioGroupItem id={`modo-${m.valor}`} value={m.valor} />
                  <Label htmlFor={`modo-${m.valor}`}>{`${m.rotulo} (${m.ajuda})`}</Label>
                </div>
              ))}
            </RadioGroup>
          </div>
          {modo === 'resumo' && (
            <div className="grid gap-2">
              <Label id="rotulo-nivel-resumo">Nível do resumo</Label>
              <RadioGroup
                aria-labelledby="rotulo-nivel-resumo"
                className="flex flex-wrap gap-4"
                value={valor.nivel_resumo ?? 'equilibrado'}
                data-testid="seletor-nivel-resumo"
                onValueChange={(v) => atualizar({ nivel_resumo: v as NivelResumo })}
              >
                {NIVEIS_RESUMO.map((n) => (
                  <div key={n.valor} className="flex items-center gap-2">
                    <RadioGroupItem id={`nivel-${n.valor}`} value={n.valor} />
                    <Label htmlFor={`nivel-${n.valor}`}>{n.rotulo}</Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
          )}

          {eh_pdf(documento) && analise && (
            <div className="grid gap-2">
              <p className="text-sm" data-testid="previa-total">
                {`${analise.paginas} páginas · ${analise.numeracao === 'rotulos' ? 'numeração do PDF' : 'posição no arquivo'}`}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div data-testid="campo-pagina-inicio">
                  <CampoFormulario rotulo="Da página" id="campo-pagina-inicio-entrada" ajuda={ajuda_pagina} erro={intervalo?.erro_inicio ?? undefined}>
                    <Input value={valor.pagina_inicio} onChange={(e) => atualizar({ pagina_inicio: e.target.value })} />
                  </CampoFormulario>
                </div>
                <div data-testid="campo-pagina-fim">
                  <CampoFormulario rotulo="Até a página" id="campo-pagina-fim-entrada" ajuda={ajuda_pagina} erro={intervalo?.erro_fim ?? undefined}>
                    <Input value={valor.pagina_fim} onChange={(e) => atualizar({ pagina_fim: e.target.value })} />
                  </CampoFormulario>
                </div>
              </div>
              {intervalo?.dados && (
                <div className="text-sm" data-testid="previa-intervalo">
                  <div>Começa em: {intervalo.dados.comeco_inicio}</div>
                  <div>Termina em: {intervalo.dados.comeco_fim}</div>
                  <div>
                    {intervalo.dados.caracteres} caracteres · cerca de {intervalo.dados.episodios}{' '}
                    {intervalo.dados.episodios === 1 ? 'episódio' : 'episódios'}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
