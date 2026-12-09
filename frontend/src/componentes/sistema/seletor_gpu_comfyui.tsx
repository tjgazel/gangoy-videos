// Seletor da GPU do ComfyUI (cartão do ComfyUI na tela Sistema). Lê o estado com `carregar`
// (GET /api/recursos) e grava com `gravar` (PUT /api/recursos/gpu-comfyui); o cliente único
// `@/api` fica com a tela. Desabilitado quando a GPU vem de GANGOY_GPU_COMFYUI; depois de
// trocar, avisa para reiniciar o ComfyUI.
import { useEffect, useState } from 'react'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { use_carregar } from '@/hooks/use_carregar'

export interface GpuItem { nome: string; vram_total_gb: number }
export interface EstadoGpuComfyui { gpus: GpuItem[]; gpu_comfyui: string; gpu_comfyui_fixa: boolean }

export interface SeletorGpuComfyuiProps {
  /** Lê as GPUs e a escolha atual. */
  carregar: () => Promise<EstadoGpuComfyui>
  /** Grava a GPU escolhida (índice como texto). */
  gravar: (gpu: string) => Promise<void>
}

export function SeletorGpuComfyui({ carregar, gravar }: SeletorGpuComfyuiProps) {
  const { dados, carregando, erro: erro_carga } = use_carregar(() => carregar(), [])
  const [atual, set_atual] = useState('0')
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState('')
  const [avisar_reinicio, set_avisar_reinicio] = useState(false)

  useEffect(() => {
    if (dados) set_atual(dados.gpu_comfyui)
  }, [dados])

  const gpus = dados?.gpus ?? []
  const fixa = dados?.gpu_comfyui_fixa ?? false
  const mensagem_erro = erro || (erro_carga ? 'Não foi possível ler as GPUs. Confira se o app está aberto.' : '')

  async function trocar(gpu: string): Promise<void> {
    if (gpu === atual) return
    set_salvando(true)
    set_erro('')
    try {
      await gravar(gpu)
      set_atual(gpu)
      set_avisar_reinicio(true)
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Falha ao salvar a GPU.')
    } finally {
      set_salvando(false)
    }
  }

  return (
    <section data-testid="seletor-gpu-comfyui" className="grid gap-2">
      <h3 className="text-sm font-medium">GPU do ComfyUI</h3>
      <p className="text-sm text-muted-foreground">
        Imagem e movimento rodam na GPU escolhida. A troca vale na próxima vez que o ComfyUI abrir.
      </p>

      {mensagem_erro ? (
        <AlertaErro erro={mensagem_erro} testid="gpu-erro" />
      ) : gpus.length === 0 && !carregando ? (
        <p className="text-sm text-muted-foreground">Nenhuma GPU detectada nesta máquina.</p>
      ) : (
        <RadioGroup value={atual} disabled={fixa || salvando} onValueChange={(v) => void trocar(v)}>
          {gpus.map((gpu, i) => (
            <div key={i} className="flex items-center gap-2">
              <RadioGroupItem value={String(i)} id={`gpu-comfyui-${i}`} />
              <Label htmlFor={`gpu-comfyui-${i}`}>{`${i} · ${gpu.nome} (${gpu.vram_total_gb} GB)`}</Label>
            </div>
          ))}
        </RadioGroup>
      )}

      {fixa && (
        <p className="text-xs text-muted-foreground" data-testid="gpu-fixa">
          Definida pela variável de ambiente GANGOY_GPU_COMFYUI; remova-a para escolher aqui.
        </p>
      )}
      {avisar_reinicio && (
        <Alert variant="info" data-testid="gpu-reiniciar">
          <AlertDescription>Reinicie o ComfyUI para usar a GPU nova.</AlertDescription>
        </Alert>
      )}
    </section>
  )
}
