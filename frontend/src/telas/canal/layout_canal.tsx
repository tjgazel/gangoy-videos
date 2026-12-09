// Layout do canal: carrega o canal pela store, mostra o cabeçalho com a marca e as abas
// na URL (/canais/<id>/<aba>). O router tem uma rota por aba, todas com este layout e SEM rotas filhas; por isso não
// há <Outlet/> aqui: a aba é escolhida pelo último segmento da URL e o canal carregado vai por props (mais simples
// que contexto de Outlet ou ler a store em cada aba, e igual ao original).
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ArrowLeft, CircleAlert, RotateCw } from 'lucide-react'
import { CabecalhoCanal } from '@/componentes/canal/cabecalho_canal'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useCanaisStore } from '@/stores/canais'
import Identidade from './identidade'
import { AbasNavegacao } from '@/componentes/comum/abas_navegacao'
import ReferenciasCanal from './referencias_canal'
import Series from './series'
import VisaoGeral from './visao_geral'

// Mesma lista de `ABAS_CANAL` do router (não importamos de lá para não criar import circular).
const ABAS = [
  { valor: 'visao-geral', rotulo: 'Visão geral' },
  { valor: 'series', rotulo: 'Séries' },
  { valor: 'identidade', rotulo: 'Identidade' },
  { valor: 'referencias', rotulo: 'Referências' },
] as const

function Carregando() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="overflow-hidden rounded-xl border bg-card">
        <Skeleton className="h-1.5 w-full rounded-none" />
        <div className="flex items-center gap-5 p-6">
          <Skeleton className="size-20 rounded-xl" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-7 w-1/3" />
            <Skeleton className="h-4 w-1/5" />
          </div>
        </div>
      </div>
      <Skeleton className="h-9 w-96 max-w-full" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  )
}

export default function LayoutCanal() {
  const id = String(useParams().id ?? '')
  const aba = useLocation().pathname.split('/').filter(Boolean).at(-1) ?? 'visao-geral'
  const atual = useCanaisStore((s) => s.atual)
  const store_carregando = useCanaisStore((s) => s.carregando)
  const erro = useCanaisStore((s) => s.erro)
  const abrir = useCanaisStore((s) => s.abrir)
  const [carregado_id, setCarregadoId] = useState<string | null>(null)

  // Rota atual: a resposta de um alvo antigo não grava `carregado_id` (senão o layout fica preso no esqueleto).
  const id_atual = useRef(id)
  id_atual.current = id

  async function carregar(alvo: string) {
    setCarregadoId(null)
    await abrir(alvo)
    if (id_atual.current === alvo) setCarregadoId(alvo)
  }

  useEffect(() => {
    void carregar(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Só vale o canal da store se for o desta rota (evita mostrar o anterior ao trocar de canal).
  const canal = atual?.id === id ? atual : null
  const carregando = carregado_id !== id || (store_carregando && !canal)

  return (
    <div className="estudio mx-auto flex w-full max-w-7xl flex-col gap-6 p-6 md:p-8" data-testid="tela-canal">
      {carregando ? (
        <Carregando />
      ) : !canal ? (
        <EstadoVazio role="alert" icone={CircleAlert} titulo="Canal não encontrado" texto={erro ?? undefined}>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/canais" className={cn(buttonVariants({ variant: 'default' }))}>
              <ArrowLeft aria-hidden="true" />
              Voltar para Canais
            </Link>
            <Button variant="outline" onClick={() => void carregar(id)}>
              <RotateCw aria-hidden="true" />
              Tentar de novo
            </Button>
          </div>
        </EstadoVazio>
      ) : (
        <>
          <CabecalhoCanal canal={canal} />

          <AbasNavegacao
            rotulo="Seções do canal" como_abas ativa={aba}
            abas={ABAS.map((a) => ({ chave: a.valor, to: `/canais/${canal.id}/${a.valor}`, rotulo: a.rotulo }))}
          />

          <section role="tabpanel" aria-label={ABAS.find((a) => a.valor === aba)?.rotulo}>
            {aba === 'visao-geral' && <VisaoGeral canal={canal} />}
            {aba === 'series' && <Series />}
            {aba === 'identidade' && <Identidade key={canal.id} canal={canal} />}
            {aba === 'referencias' && <ReferenciasCanal key={canal.id} />}
          </section>
        </>
      )}
    </div>
  )
}
