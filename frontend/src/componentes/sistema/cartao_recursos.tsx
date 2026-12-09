// Cartão "Computação" da tela Sistema: GPUs (ou aviso de que não há) e resumo de CPU e RAM.
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { TabelaGpus } from '@/componentes/sistema/tabela_gpus'
import { useRecursosStore } from '@/stores/recursos'

export function CartaoRecursos() {
  const perfil = useRecursosStore((s) => s.perfil)
  const gpus = perfil?.gpus ?? []
  return (
    <Card className="mb-4" data-testid="cartao-recursos">
      <CardHeader><CardTitle className="text-base">Computação</CardTitle></CardHeader>
      <CardContent>
        {gpus.length > 0 ? (
          <TabelaGpus gpus={gpus} />
        ) : (
          <p className="text-sm" data-testid="sem-gpu">
            Nenhuma placa de vídeo detectada. Os recursos de processador e memória aparecem abaixo.
          </p>
        )}
        {perfil && (
          <p className="mt-3 text-sm" data-testid="cpu-ram">
            CPU: {perfil.cpu.nome} ({perfil.cpu.nucleos} núcleos) · RAM: {perfil.ram.total_gb} GB ({perfil.ram.livre_gb} GB livres)
          </p>
        )}
      </CardContent>
    </Card>
  )
}
