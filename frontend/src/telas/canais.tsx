// Tela Canais: cabeçalho com "Novo canal", grade de cards e os estados de carregamento, vazio e erro.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AlertCircle, Plus, RotateCw, Tv } from 'lucide-react'
import type { Canal } from '@/api'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { CardCanal } from '@/componentes/canal/card_canal'
import { DialogoNovoCanal } from '@/componentes/canal/dialogo_novo_canal'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCanaisStore } from '@/stores/canais'

export default function Canais() {
  const lista = useCanaisStore((s) => s.lista)
  const carregando = useCanaisStore((s) => s.carregando)
  const erro = useCanaisStore((s) => s.erro)
  const carregar_lista = useCanaisStore((s) => s.carregar_lista)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [dialogo, setDialogo] = useState(false)
  const [carregou, setCarregou] = useState(false)

  // `?novo=1` (vindo do "Criar primeiro canal" do Início) abre o diálogo de novo canal;
  // a query sai da URL para o diálogo não reabrir ao voltar.
  useEffect(() => {
    if (params.get('novo') !== '1') return
    setDialogo(true)
    const resto = new URLSearchParams(params)
    resto.delete('novo')
    setParams(resto, { replace: true })
  }, [params, setParams])

  async function carregar(): Promise<void> {
    await carregar_lista()
    setCarregou(true)
  }

  useEffect(() => {
    void carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function abrir_canal(canal: Canal): void {
    void navigate(`/canais/${canal.id}`)
  }

  const abrir_dialogo = () => setDialogo(true)

  return (
    <div className="estudio mx-auto flex w-full max-w-7xl flex-col gap-8 p-6 md:p-8" data-testid="tela-canais">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Canais</h1>
          <p className="text-sm text-muted-foreground">Um canal por público. Cada série vira uma playlist.</p>
        </div>
        <Button onClick={abrir_dialogo}>
          <Plus aria-hidden="true" />
          Novo canal
        </Button>
      </header>

      {!carregou || (carregando && lista.length === 0) ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
              <Skeleton className="size-14 rounded-lg" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : erro && lista.length === 0 ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-12 text-center"
        >
          <AlertCircle className="size-8 text-destructive" aria-hidden="true" />
          <p className="text-sm">{erro}</p>
          <Button variant="outline" onClick={() => void carregar()}>
            <RotateCw aria-hidden="true" />
            Tentar de novo
          </Button>
        </div>
      ) : lista.length === 0 ? (
        <EstadoVazio
          icone={Tv} titulo="Nenhum canal ainda"
          texto="Crie um canal para cada público. As séries do canal viram playlists no YouTube."
        >
          <Button onClick={abrir_dialogo}>
            <Plus aria-hidden="true" />
            Criar primeiro canal
          </Button>
        </EstadoVazio>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {lista.map((canal) => (
            <CardCanal key={canal.id} canal={canal} />
          ))}
        </div>
      )}

      <DialogoNovoCanal open={dialogo} on_open_change={setDialogo} on_criado={abrir_canal} />
    </div>
  )
}
