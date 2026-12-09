// Tela Modelos: reaproveita a seção de modelos do ComfyUI (a mesma da tela Sistema).
import { SecaoModelos } from '@/componentes/modelos/secao_modelos'

export default function Modelos() {
  return (
    <div className="mx-auto max-w-5xl p-6" data-testid="tela-modelos">
      <h1 className="mb-4 text-2xl font-semibold">Modelos</h1>
      <SecaoModelos />
    </div>
  )
}
