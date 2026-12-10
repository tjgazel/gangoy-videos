// Seletor da GPU da voz (cartão do VoxCPM2 na tela Sistema): "Automática" ou uma GPU detectada.
// Lê o estado com `carregar` (GET /api/recursos) e grava com `gravar` (PUT /api/recursos/gpu-voz).
// Quando a GPU escolhida é uma das placas do ComfyUI, avisa que as duas tarefas dividem a placa.
import { useEffect, useState } from 'react'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { use_carregar } from '@/hooks/use_carregar'
export interface GpuItem { nome: string; vram_total_gb: number }
export interface EstadoGpuVoz { gpus: GpuItem[]; gpu_voz: string; gpus_comfyui: string[] }

export interface SeletorGpuVozProps {
  /** Lê as GPUs, a escolha da voz e as placas do ComfyUI. */
  carregar: () => Promise<EstadoGpuVoz>
  /** Grava a GPU escolhida ("auto" ou o índice como texto). */
  gravar: (gpu: string) => Promise<void>
}

export function SeletorGpuVoz({ carregar, gravar }: SeletorGpuVozProps) {
  const { dados, carregando, erro: erro_carga } = use_carregar(() => carregar(), [])
  const [atual, set_atual] = useState('auto')
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState('')

  useEffect(() => {
    if (dados) set_atual(dados.gpu_voz)
  }, [dados])

  const gpus = dados?.gpus ?? []
  const gpus_comfyui = dados?.gpus_comfyui ?? ['0']
  // Só a GPU escolhida explicitamente conta: a automática evita a "0" quando há outra placa.
  const divide_placa = atual !== 'auto' && gpus_comfyui.includes(atual)
  const mensagem_erro = erro || (erro_carga ? 'Não foi possível ler as GPUs. Confira se o app está aberto.' : '')

  async function trocar(gpu: string): Promise<void> {
    if (gpu === atual) return
    set_salvando(true)
    set_erro('')
    try {
      await gravar(gpu)
      set_atual(gpu)
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Falha ao salvar a GPU.')
    } finally {
      set_salvando(false)
    }
  }

  return (
    <section data-testid="seletor-gpu-voz" className="grid gap-2">
      <h3 className="text-sm font-medium">GPU da voz</h3>
      <p className="text-sm text-muted-foreground">
        Voz local (VoxCPM2) e checagem rodam na GPU escolhida. A troca vale na próxima síntese.
      </p>

      {mensagem_erro ? (
        <AlertaErro erro={mensagem_erro} testid="gpu-voz-erro" />
      ) : gpus.length === 0 && !carregando ? (
        <p className="text-sm text-muted-foreground">Nenhuma GPU detectada nesta máquina.</p>
      ) : (
        <RadioGroup value={atual} disabled={salvando} onValueChange={(v) => void trocar(v)}>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="auto" id="gpu-voz-auto" />
            <Label htmlFor="gpu-voz-auto">Automática (recomendada)</Label>
          </div>
          {gpus.map((gpu, i) => (
            <div key={i} className="flex items-center gap-2">
              <RadioGroupItem value={String(i)} id={`gpu-voz-${i}`} />
              <Label htmlFor={`gpu-voz-${i}`}>{`${i} · ${gpu.nome} (${gpu.vram_total_gb} GB)`}</Label>
            </div>
          ))}
        </RadioGroup>
      )}

      {divide_placa && (
        <Alert variant="aviso" data-testid="gpu-voz-aviso">
          <AlertDescription>
            A voz vai dividir a placa com o ComfyUI; gerar imagem e voz ao mesmo tempo pode faltar memória.
          </AlertDescription>
        </Alert>
      )}
    </section>
  )
}
