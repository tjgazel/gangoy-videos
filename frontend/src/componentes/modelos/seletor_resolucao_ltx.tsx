// Seletor da resolução do vídeo com movimento (LTX): fica no cartão do LTX-Video.
// A leitura e a gravação chegam por props (o cliente único `@/api` é quem fala com a API).
import { useEffect, useRef, useState } from 'react'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { AlertaErro } from '@/componentes/comum/alerta_erro'

export interface EstadoResolucaoLtx {
  resolucao_ltx: string
  opcoes: string[]
}

export interface SeletorResolucaoLtxProps {
  carregar: () => Promise<EstadoResolucaoLtx>
  gravar: (valor: string) => Promise<EstadoResolucaoLtx>
}

const ROTULOS: Record<string, string> = {
  '832x480': '832x480 (leve)',
  '960x544': '960x544 (padrão)',
  '1216x704': '1216x704 (melhor; exige mais VRAM)',
}

export function SeletorResolucaoLtx({ carregar, gravar }: SeletorResolucaoLtxProps) {
  const [opcoes, set_opcoes] = useState<string[]>([])
  const [atual, set_atual] = useState('')
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState('')
  const carregar_ref = useRef(carregar)
  carregar_ref.current = carregar

  useEffect(() => {
    let ativo = true
    carregar_ref
      .current()
      .then((dados) => {
        if (!ativo) return
        set_opcoes(dados.opcoes)
        set_atual(dados.resolucao_ltx)
      })
      .catch(() => {
        if (ativo) set_erro('Não foi possível ler a resolução. Confira se o app está aberto.')
      })
    return () => {
      ativo = false
    }
  }, [])

  async function trocar(valor: string): Promise<void> {
    if (valor === atual) return
    set_salvando(true)
    set_erro('')
    try {
      const dados = await gravar(valor)
      set_atual(dados.resolucao_ltx)
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Falha ao salvar a resolução.')
    } finally {
      set_salvando(false)
    }
  }

  return (
    <section data-testid="seletor-resolucao-ltx" className="space-y-2">
      <h3 className="text-sm font-semibold">Resolução do vídeo</h3>
      <p className="text-sm text-muted-foreground">Vale para os próximos vídeos gerados com LTX.</p>
      <AlertaErro erro={erro || null} testid="resolucao-erro" />
      <RadioGroup value={atual} disabled={salvando} onValueChange={(v) => void trocar(v)} aria-label="Resolução do vídeo">
        {opcoes.map((o) => (
          <div key={o} className="flex items-center gap-2">
            <RadioGroupItem value={o} id={`resolucao-ltx-${o}`} />
            <Label htmlFor={`resolucao-ltx-${o}`}>{ROTULOS[o] ?? o}</Label>
          </div>
        ))}
      </RadioGroup>
    </section>
  )
}
