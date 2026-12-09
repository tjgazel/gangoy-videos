// Aba Vídeos: só os episódios com vídeo final existente. Cada cartão traz o player, o aviso de final
// desatualizado, os nomes dos arquivos ao lado (.srt, .vtt, .m4a), o link para o episódio e, no Electron,
// "Abrir pasta". O nome do final segue a etapa Montagem: `video_final_ep<n>` (vários episódios) ou `video_final`.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FolderOpen, TriangleAlert } from 'lucide-react'
import { listar_episodios, obter_montagem, url_midia, type EpisodioApi } from '@/api'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export default function AbaVideos() {
  const id = useProjetoAtualStore((s) => s.id)
  const [episodios, set_episodios] = useState<EpisodioApi[]>([])
  const [carregado, set_carregado] = useState(false)
  const [erro_abrir, set_erro_abrir] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let ativo = true
    listar_episodios(id)
      .then((r) => { if (ativo) set_episodios(r.episodios) })
      .catch(() => {
        // sem listagem: a aba fica no estado vazio
      })
      .finally(() => { if (ativo) set_carregado(true) })
    return () => { ativo = false }
  }, [id])

  const com_final = episodios.filter((e) => e.final.existe)
  const por_episodio = episodios.length > 1
  const pode_abrir = typeof window.gangoy?.abrir_pasta === 'function'
  const base_arquivo = (n: number) => (por_episodio ? `video_final_ep${n}` : 'video_final')

  async function abrir_pasta(n: number): Promise<void> {
    set_erro_abrir(null)
    if (!id) return
    try {
      const caminho = (await obter_montagem(id)).final.caminho
      if (!caminho) throw new Error('sem caminho')
      const dir = caminho.replace(/[^\\/]*$/, '')
      const r = await window.gangoy?.abrir_pasta?.(`${dir}${base_arquivo(n)}.mp4`)
      if (r && !r.ok) set_erro_abrir(r.erro ?? 'Não foi possível abrir a pasta.')
    } catch {
      set_erro_abrir('Não foi possível abrir a pasta.')
    }
  }

  return (
    <section data-testid="aba-videos" className="mx-auto max-w-5xl">
      {carregado && com_final.length === 0 ? (
        <p className="text-base text-muted-foreground" data-testid="videos-vazio">
          Nenhum vídeo final ainda. O vídeo de cada episódio é exportado na tela do episódio.
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(420px,1fr))] gap-4">
          {com_final.map((e) => (
            <Card key={e.numero} data-testid={`video-ep-${e.numero}`}>
              <CardHeader><CardTitle className="text-base">Episódio {e.numero} · {e.titulo}</CardTitle></CardHeader>
              <CardContent>
                {e.final.desatualizado && (
                  <Alert variant="aviso" className="mb-3" data-testid="aviso-desatualizado">
                    <TriangleAlert />
                    <div className="col-start-2 text-sm">Desatualizado: exporte de novo na tela do episódio</div>
                  </Alert>
                )}
                <video controls preload="none" className="w-full" src={url_midia(id ?? '', `${base_arquivo(e.numero)}.mp4`)} />
                <div className="mt-2 flex flex-wrap gap-3 font-mono text-sm" data-testid="arquivos-ao-lado">
                  <span>{base_arquivo(e.numero)}.srt</span>
                  <span>{base_arquivo(e.numero)}.vtt</span>
                  <span>{base_arquivo(e.numero)}.m4a</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild variant="secondary" size="sm">
                    <Link to={`/projetos/${id}/episodios/${e.numero}`} data-testid="link-abrir-episodio">Abrir episódio</Link>
                  </Button>
                  {pode_abrir && (
                    <Button variant="secondary" size="sm" data-testid="btn-abrir-pasta" onClick={() => void abrir_pasta(e.numero)}>
                      <FolderOpen aria-hidden="true" />
                      Abrir pasta
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {erro_abrir && <p className="mt-2 text-sm text-destructive" data-testid="erro-abrir-pasta">{erro_abrir}</p>}
    </section>
  )
}
