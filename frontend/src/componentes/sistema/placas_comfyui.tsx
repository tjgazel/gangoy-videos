// kits-e-motores · 4.2 (D9) · Placas do ComfyUI (cartão do ComfyUI na tela Sistema): uma linha por GPU
// com nome, VRAM, chave liga/desliga, porta, estado da instância e tempo médio de imagem e de vídeo de IA.
// Lê com `carregar` (GET /api/recursos/placas) e `carregar_config` (GET /api/recursos: se a env fixa a
// lista) e grava a lista com `gravar` (PUT /api/recursos/gpus-comfyui); o cliente `@/api` fica com a tela.
// Enquanto alguma placa estiver `iniciando`, recarrega de tempos em tempos até sair desse estado.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EstadoPlaca, GpusComfyuiApi, PlacaApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CLASSE_POR_COR } from '@/lib/cores_status'

export interface PlacasComfyuiProps {
  /** Lê as placas (linha por GPU). */
  carregar: () => Promise<PlacaApi[]>
  /** Lê a lista ligada e se a variável de ambiente a fixa. */
  carregar_config: () => Promise<GpusComfyuiApi>
  /** Grava a lista de placas com o ComfyUI ligado (índices como texto). */
  gravar: (gpus: string[]) => Promise<unknown>
  /** Intervalo da recarga enquanto alguma placa está iniciando (ms). */
  intervalo_ms?: number
}

const COR_ESTADO: Record<EstadoPlaca, string> = {
  ativo: 'success',
  iniciando: 'info',
  erro: 'error',
  parado: 'grey',
}

// Milissegundos em segundos no formato pt-BR (12400 → "12,4 s"); sem histórico, "—".
export function formatar_media(ms: number | null): string {
  if (ms === null) return '—'
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`
}

export function PlacasComfyui({ carregar, carregar_config, gravar, intervalo_ms = 2000 }: PlacasComfyuiProps) {
  const [placas, set_placas] = useState<PlacaApi[] | null>(null)
  const [fixa, set_fixa] = useState(false)
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState('')
  const montado = useRef(true)

  const recarregar = useCallback(async () => {
    try {
      const lista = await carregar()
      if (montado.current) set_placas(lista)
    } catch {
      if (montado.current) set_erro('Não foi possível ler as placas. Confira se o app está aberto.')
    }
  }, [carregar])

  useEffect(() => {
    montado.current = true
    void (async () => {
      try {
        const [lista, config] = await Promise.all([carregar(), carregar_config()])
        if (!montado.current) return
        set_placas(lista)
        set_fixa(config.gpus_comfyui_fixa)
      } catch {
        if (montado.current) set_erro('Não foi possível ler as placas. Confira se o app está aberto.')
      }
    })()
    return () => {
      montado.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Subida em segundo plano: acompanha até a placa sair de `iniciando`.
  const iniciando = placas?.some((p) => p.estado === 'iniciando') ?? false
  useEffect(() => {
    if (!iniciando) return
    const timer = setTimeout(() => void recarregar(), intervalo_ms)
    return () => clearTimeout(timer)
  }, [placas, iniciando, intervalo_ms, recarregar])

  const ligadas = (placas ?? []).filter((p) => p.comfyui).map((p) => p.indice)

  async function trocar(indice: string, ligar: boolean): Promise<void> {
    const nova = ligar
      ? [...ligadas, indice].sort((a, b) => Number(a) - Number(b))
      : ligadas.filter((i) => i !== indice)
    set_salvando(true)
    set_erro('')
    try {
      await gravar(nova)
      await recarregar()
    } catch (e) {
      if (montado.current) set_erro(e instanceof Error ? e.message : 'Falha ao salvar as placas.')
    } finally {
      if (montado.current) set_salvando(false)
    }
  }

  return (
    <section data-testid="placas-comfyui" className="grid gap-2">
      <h3 className="text-sm font-medium">Placas do ComfyUI</h3>
      <p className="text-sm text-muted-foreground">
        Cada placa ligada tem a sua instância do ComfyUI; imagem e vídeo de IA se dividem entre elas.
      </p>

      <AlertaErro erro={erro || null} testid="placas-erro" />

      {placas && placas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma GPU detectada nesta máquina.</p>
      ) : placas ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>GPU</TableHead>
              <TableHead>VRAM</TableHead>
              <TableHead>ComfyUI</TableHead>
              <TableHead>Porta</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Imagem (média)</TableHead>
              <TableHead>Vídeo de IA (média)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {placas.map((p) => {
              const ultima = p.comfyui && ligadas.length === 1
              return (
                <TableRow key={p.indice} data-testid={`placa-${p.indice}`}>
                  <TableCell className="font-medium">{`${p.indice} · ${p.nome}`}</TableCell>
                  <TableCell>{p.vram_total_gb} GB</TableCell>
                  <TableCell>
                    <Switch
                      checked={p.comfyui}
                      disabled={fixa || salvando || ultima}
                      aria-label={`ComfyUI na placa ${p.indice}`}
                      onCheckedChange={(v) => void trocar(p.indice, v)}
                    />
                  </TableCell>
                  <TableCell>{p.porta ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant="ghost" className={CLASSE_POR_COR[COR_ESTADO[p.estado] ?? 'grey']}>
                      {p.estado}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatar_media(p.tempo_medio_ms.render_imagem)}</TableCell>
                  <TableCell>{formatar_media(p.tempo_medio_ms.render_movimento)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : null}

      {fixa ? (
        <p className="text-xs text-muted-foreground" data-testid="placas-fixa">
          Definidas pela variável de ambiente GANGOY_GPU_COMFYUI; remova-a para escolher aqui.
        </p>
      ) : (
        ligadas.length === 1 && (
          <p className="text-xs text-muted-foreground" data-testid="placas-minimo">
            Ao menos uma placa precisa ficar com o ComfyUI ligado.
          </p>
        )
      )}
    </section>
  )
}
