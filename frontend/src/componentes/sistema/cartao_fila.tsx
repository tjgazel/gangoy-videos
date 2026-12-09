// Cartão "Fila de trabalhos" da tela Sistema: contagem de jobs por status.
import { useShallow } from 'zustand/react/shallow'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { concluidos, com_erro, ativos, pendentes, useFilaStore } from '@/stores/fila'

export function CartaoFila() {
  const total = useFilaStore(
    useShallow((s) => [pendentes(s).length, ativos(s).length, concluidos(s).length, com_erro(s).length]),
  )
  const contagens = [
    { status: 'pendente', total: total[0] },
    { status: 'executando', total: total[1] },
    { status: 'concluido', total: total[2] },
    { status: 'erro', total: total[3] },
  ]
  return (
    <Card className="mb-8" data-testid="cartao-fila">
      <CardHeader><CardTitle className="text-base">Fila de trabalhos</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {contagens.map((item) => (
            <div key={item.status}>
              <div className="text-2xl">{item.total}</div>
              <ChipStatus status={item.status} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
