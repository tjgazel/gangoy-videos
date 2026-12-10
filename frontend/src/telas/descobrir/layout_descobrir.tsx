// Layout de Descobrir: abas Radar (/descobrir/radar) e Biblioteca (/descobrir/biblioteca) sobre a rota filha.
// As abas são links de rota (AbasNavegacao), como nas seções do canal; a aba ativa sai da URL.
import { Outlet } from 'react-router'
import { AbasNavegacao } from '@/componentes/comum/abas_navegacao'

const ABAS = [
  { chave: 'radar', to: '/descobrir/radar', rotulo: 'Radar' },
  { chave: 'biblioteca', to: '/descobrir/biblioteca', rotulo: 'Biblioteca' },
]

export default function LayoutDescobrir() {
  return (
    <div className="mx-auto max-w-7xl px-6 pt-6">
      <AbasNavegacao rotulo="Seções de Descobrir" como_abas abas={ABAS} className="mb-6" />
      <Outlet />
    </div>
  )
}
