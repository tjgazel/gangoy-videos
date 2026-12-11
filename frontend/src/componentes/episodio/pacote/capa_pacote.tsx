// pacote-publicacao · 6.4 · Capa na seção Pacote: prévia da capa composta (pela rota de mídia) ou espaço vazio com "Gerar capa";
// "Outra versão" (imagem nova), "Atualizar texto" (só recompõe, com a capa desatualizada) e "Abrir pasta" (só no Electron).
import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { Button } from '@/components/ui/button'
import { url_capa } from '@/api_pacote'
import type { use_pacote } from './use_pacote'

export interface CapaPacoteProps {
  projeto_id: string
  numero: number
  /** Retorno de `use_pacote`. */
  pacote: ReturnType<typeof use_pacote>
}

export function CapaPacote({ projeto_id, numero, pacote: p }: CapaPacoteProps) {
  const [erro_pasta, set_erro_pasta] = useState<string | null>(null)
  const dados = p.dados
  const pacote = dados?.pacote
  if (!dados || !pacote) return null

  const existe = dados.capa.existe
  const falta = !pacote.capa_prompt.trim() ? 'Falta o prompt da capa.' : !pacote.capa_texto.trim() ? 'Falta o texto da capa.' : null
  const parado = p.ocupado || p.capa_ativa
  const pode_abrir = typeof window.gangoy?.abrir_pasta === 'function'
  // O `?v=` muda a cada nova versão ou recomposição: sem isso o navegador mostra a capa antiga.
  const versao = `${pacote.capa_variacao}-${pacote.capa_assinatura ?? pacote.atualizado_em}`

  async function abrir_pasta() {
    set_erro_pasta(null)
    if (!dados?.pasta) { set_erro_pasta('Não foi possível achar a pasta do episódio.'); return }
    try {
      const r = await window.gangoy?.abrir_pasta?.(dados.pasta)
      if (r && !r.ok) set_erro_pasta(r.erro ?? 'Não foi possível abrir a pasta.')
    } catch {
      set_erro_pasta('Não foi possível abrir a pasta.')
    }
  }

  return (
    <div className="mt-4 grid gap-2" data-testid="capa-pacote">
      <h4 className="text-sm font-semibold">Capa</h4>
      {p.capa_ativa && p.job_capa ? (
        <div data-testid="capa-gerando"><ProgressoJob job={p.job_capa} /></div>
      ) : existe ? (
        <img src={url_capa(projeto_id, numero, versao)} alt="Capa do episódio" className="w-full max-w-md rounded-md border" data-testid="capa-previa" />
      ) : (
        <div className="flex aspect-video w-full max-w-md items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground" data-testid="capa-vazia">
          Ainda não há capa.
        </div>
      )}
      {p.job_capa?.status === 'erro' && !p.capa_ativa && (
        <p className="text-sm text-destructive" data-testid="capa-erro-job">
          {p.job_capa.mensagem ?? 'Não foi possível gerar a capa.'}{p.job_capa.sugestao ? ` ${p.job_capa.sugestao}` : ''}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!existe ? (
          <Button type="button" size="sm" disabled={parado || !!falta} onClick={() => void p.capa('imagem')}>Gerar capa</Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" disabled={parado || !!falta} onClick={() => void p.capa('imagem', true)}>Outra versão</Button>
        )}
        {existe && dados.capa.desatualizada && (
          <Button type="button" size="sm" disabled={parado || !!falta} onClick={() => void p.capa('texto')}>Atualizar texto</Button>
        )}
        {existe && pode_abrir && (
          <Button type="button" variant="ghost" size="sm" onClick={() => void abrir_pasta()}><FolderOpen />Abrir pasta</Button>
        )}
      </div>
      {falta && <p className="text-sm text-muted-foreground" data-testid="capa-motivo">{falta}</p>}
      {existe && dados.capa.desatualizada && (
        <p className="text-sm text-muted-foreground">O texto ou o prompt mudou depois da última capa.</p>
      )}
      {erro_pasta && <p className="text-sm text-destructive" data-testid="capa-erro-pasta">{erro_pasta}</p>}
    </div>
  )
}
