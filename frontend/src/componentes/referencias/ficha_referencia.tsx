// Ficha do canal e fichas dos vídeos estudados. Os quadros vêm de
// GET /api/referencias/:id/quadros/:video/:arquivo, com o token de sessão em `?t=` porque <img> não
// manda header. Sem ficha nenhuma, nada renderiza.
import { useState } from 'react'
import type { Referencia, VideoReferencia } from '@compartilhado/contratos/referencias'
import { API_BASE, obter_token } from '@/config'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { FichaCanalCartao } from './ficha_canal'
import { FichaVideoPainel } from './ficha_video'

// Mesmo padrão de `url_api_midia` (api.ts): API_BASE + token em `?t=` quando houver.
function url_quadro(referencia_id: string, v: VideoReferencia, arquivo: string): string {
  const caminho = ['api', 'referencias', referencia_id, 'quadros', v.video_id, arquivo]
    .map((s, i) => (i < 2 ? s : encodeURIComponent(s)))
    .join('/')
  const token = obter_token()
  return `${API_BASE}/${caminho}${token ? `?t=${encodeURIComponent(token)}` : ''}`
}
const alt_quadro = (v: VideoReferencia, i: number) => `Quadro ${i + 1} do vídeo "${v.titulo}"`

export function FichaReferencia({ referencia }: { referencia: Referencia }) {
  const [ampliado, set_ampliado] = useState<{ src: string; alt: string } | null>(null)
  const com_ficha = referencia.videos.filter((v) => v.ficha !== null)
  if (!referencia.ficha_canal && com_ficha.length === 0) return null
  return (
    <div className="space-y-3">
      {referencia.ficha_canal && <FichaCanalCartao ficha={referencia.ficha_canal} />}
      {com_ficha.length > 0 && (
        <div className="space-y-2">
          {com_ficha.map((v) => (
            <FichaVideoPainel
              key={v.id}
              video={v}
              ficha={v.ficha!}
              url_quadro={(q) => url_quadro(referencia.id, v, q)}
              alt_quadro={(i) => alt_quadro(v, i)}
              on_ampliar={set_ampliado}
            />
          ))}
        </div>
      )}
      <Dialog open={ampliado !== null} onOpenChange={(aberto) => { if (!aberto) set_ampliado(null) }}>
        <DialogContent className="sm:max-w-4xl" showCloseButton={false}>
          <DialogTitle className="sr-only">Quadro ampliado</DialogTitle>
          <DialogDescription className="sr-only">{ampliado?.alt}</DialogDescription>
          {ampliado && <img src={ampliado.src} alt={ampliado.alt} className="w-full" data-testid="quadro-ampliado" />}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => set_ampliado(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
