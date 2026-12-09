// "Informações do projeto" da aba Configurações: documento só leitura; com documento, o modo de uso
// (e o nível do resumo) continuam editáveis.
import type { Projeto } from '@/api'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { ModoDocumento, NivelResumo } from './use_form_configuracoes'

const MODOS_DOCUMENTO: Array<{ valor: ModoDocumento; rotulo: string }> = [
  { valor: 'integral', rotulo: 'Integral (narra o trecho inteiro)' },
  { valor: 'resumo', rotulo: 'Resumo fiel (conta só os fatos relevantes, sem inventar)' },
  { valor: 'inspiracao', rotulo: 'Inspiração (usa o documento como base e pode adaptar)' },
]
const NIVEIS_RESUMO: Array<{ valor: NivelResumo; rotulo: string }> = [
  { valor: 'essencial', rotulo: 'Essencial' },
  { valor: 'equilibrado', rotulo: 'Equilibrado' },
  { valor: 'detalhado', rotulo: 'Detalhado' },
]

export interface InformacoesProjetoProps {
  projeto: Projeto | null
  tem_documento: boolean
  modo_documento: ModoDocumento
  nivel_resumo: NivelResumo
  on_modo_documento: (v: ModoDocumento) => void
  on_nivel_resumo: (v: NivelResumo) => void
}

export function InformacoesProjeto({ projeto, tem_documento, modo_documento, nivel_resumo, on_modo_documento, on_nivel_resumo }: InformacoesProjetoProps) {
  return (
    <Card className="mb-4" data-testid="config-somente-leitura">
      <CardContent className="text-sm">
        <div className="mb-2 text-sm font-medium">Informações do projeto</div>
        <div data-testid="config-documento">
          Documento: {projeto?.documento_nome ?? 'nenhum'}
          {!!projeto?.documento_paginas_total && (
            <span>
              {' '}· Páginas: {projeto.documento_pagina_inicio}–{projeto.documento_pagina_fim} de {projeto.documento_paginas_total}
            </span>
          )}
        </div>
        {tem_documento && (
          <>
            <div className="mt-3 grid gap-2" data-testid="seletor-modo-documento">
              <span className="text-sm font-medium" id="rotulo-modo-documento">Como usar o documento</span>
              <RadioGroup value={modo_documento} aria-labelledby="rotulo-modo-documento" onValueChange={(v) => on_modo_documento(v as ModoDocumento)}>
                {MODOS_DOCUMENTO.map((m) => (
                  <div key={m.valor} className="flex items-center gap-2">
                    <RadioGroupItem value={m.valor} id={`modo-doc-${m.valor}`} />
                    <Label htmlFor={`modo-doc-${m.valor}`}>{m.rotulo}</Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
            {modo_documento === 'resumo' && (
              <div className="mt-3 grid gap-2" data-testid="seletor-nivel-resumo">
                <span className="text-sm font-medium" id="rotulo-nivel-resumo">Nível do resumo</span>
                <RadioGroup value={nivel_resumo} className="flex gap-4" aria-labelledby="rotulo-nivel-resumo" onValueChange={(v) => on_nivel_resumo(v as NivelResumo)}>
                  {NIVEIS_RESUMO.map((n) => (
                    <div key={n.valor} className="flex items-center gap-2">
                      <RadioGroupItem value={n.valor} id={`nivel-resumo-${n.valor}`} />
                      <Label htmlFor={`nivel-resumo-${n.valor}`}>{n.rotulo}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
