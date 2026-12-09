// Análise do PDF escolhido no passo Ideia (páginas, numeração, começo e tamanho de cada página).
// Outros formatos (.txt, .md) não são analisados. Resultado de análise antiga é descartado.
import { useEffect, useState } from 'react'
import { analisar_documento, type AnaliseDocumento } from '@/api'

export interface EstadoAnalise {
  analise: AnaliseDocumento | null
  analisando: boolean
  erro: string | null
}

export function eh_pdf(documento: File | null): boolean {
  return !!documento && documento.name.toLowerCase().endsWith('.pdf')
}

export function use_analise_documento(documento: File | null): EstadoAnalise {
  const [estado, set_estado] = useState<EstadoAnalise>({ analise: null, analisando: false, erro: null })

  useEffect(() => {
    if (!documento || !eh_pdf(documento)) {
      set_estado({ analise: null, analisando: false, erro: null })
      return
    }
    let atual = true
    set_estado({ analise: null, analisando: true, erro: null })
    analisar_documento(documento)
      .then((analise) => {
        if (atual) set_estado({ analise, analisando: false, erro: null })
      })
      .catch((e: unknown) => {
        if (atual) set_estado({ analise: null, analisando: false, erro: e instanceof Error ? e.message : 'Erro ao analisar o PDF.' })
      })
    return () => {
      atual = false
    }
  }, [documento])

  return estado
}
