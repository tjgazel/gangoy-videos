// Tela Modelos: um card por kit de modelos do ComfyUI (kits-e-motores · D9).
import { SecaoKits } from '@/componentes/modelos/secao_kits'

export default function Modelos() {
  return (
    <div className="mx-auto max-w-5xl p-6" data-testid="tela-modelos">
      <h1 className="mb-4 text-2xl font-semibold">Modelos</h1>
      <SecaoKits />
    </div>
  )
}
