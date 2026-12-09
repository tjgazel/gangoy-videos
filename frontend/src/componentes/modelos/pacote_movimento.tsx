// Pacote de pesos de movimento (`ltx` ou `wan`): chip de estado, botão "Instalar pesos (X GB)" e uma
// barra por arquivo. O progresso vem do evento SSE `modelo_progresso` (`progresso_modelos` da fila,
// por id de arquivo). `on_instalado` dispara quando o último arquivo termina; `children` é a área
// extra do cartão (ex.: seletor de resolução do LTX).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ArquivoPacoteApi } from '@compartilhado/contratos'
import { instalar_pacote_movimento, listar_pacotes_movimento } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { use_carregar } from '@/hooks/use_carregar'
import { useFilaStore } from '@/stores/fila'
import { BarraProgressoModelo } from './barra_progresso_modelo'
import { estado_do_item, tamanho_legivel } from './util_modelos'

export interface PacoteMovimentoProps {
  pacote_id: string
  on_instalado?: () => void
  children?: ReactNode
}

export function PacoteMovimento({ pacote_id, on_instalado, children }: PacoteMovimentoProps) {
  const { dados, erro } = use_carregar(async () => {
    const todos = await listar_pacotes_movimento()
    const achado = todos.find((p) => p.id === pacote_id)
    if (!achado) throw new Error('Pacote de movimento não encontrado.')
    return achado
  }, [pacote_id])
  const progresso_modelos = useFilaStore((s) => s.progresso_modelos)
  const [pedindo, set_pedindo] = useState(false)
  // Do clique até o último arquivo concluir (ou um erro): cobre o intervalo entre um arquivo e o seguinte.
  const [instalando, set_instalando] = useState(false)
  const [erro_pedido, set_erro_pedido] = useState<string | null>(null)

  const arquivos = dados?.arquivos ?? []
  const estado_arquivo = (a: ArquivoPacoteApi) => estado_do_item(progresso_modelos[a.id], a.estado)
  const estados = arquivos.map(estado_arquivo)
  const faltam_bytes = arquivos.reduce((s, a) => (estado_arquivo(a) === 'instalado' ? s : s + a.tamanho_bytes), 0)
  const todos_instalados = estados.length > 0 && estados.every((e) => e === 'instalado')
  const arquivo_com_erro = arquivos.find((a) => progresso_modelos[a.id]?.fase === 'erro')
  const com_erro = Boolean(arquivo_com_erro)

  let estado_pacote: 'instalado' | 'parcial' | 'ausente' | 'baixando' = estados.includes('instalado') ? 'parcial' : 'ausente'
  if (todos_instalados) estado_pacote = 'instalado'
  else if (instalando || estados.includes('baixando')) estado_pacote = 'baixando'

  const p_erro = arquivo_com_erro ? progresso_modelos[arquivo_com_erro.id] : undefined
  const mensagem_erro = p_erro ? (p_erro.erro ?? 'Não foi possível instalar o pacote.') : erro_pedido

  // Termina a instalação: tudo instalado (avisa) ou erro em algum arquivo (libera o botão).
  const completo_antes = useRef(false)
  const on_instalado_ref = useRef(on_instalado)
  on_instalado_ref.current = on_instalado
  useEffect(() => {
    if (todos_instalados && !completo_antes.current) {
      set_instalando(false)
      on_instalado_ref.current?.()
    } else if (com_erro) {
      set_instalando(false)
    }
    completo_antes.current = todos_instalados
  }, [todos_instalados, com_erro])

  useEffect(() => {
    if (dados?.estado === 'baixando') set_instalando(true)
  }, [dados])

  async function instalar(): Promise<void> {
    if (!dados) return
    set_pedindo(true)
    set_erro_pedido(null)
    useFilaStore.setState((s) => {
      const resto = { ...s.progresso_modelos }
      for (const a of dados.arquivos) delete resto[a.id]
      return { progresso_modelos: resto }
    })
    try {
      const resposta = await instalar_pacote_movimento(dados.id)
      set_instalando(resposta.estado === 'baixando')
    } catch (e) {
      set_erro_pedido(e instanceof Error ? e.message : 'Não foi possível instalar o pacote.')
    } finally {
      set_pedindo(false)
    }
  }

  if (!dados) {
    if (!erro) return null
    const mensagem = erro instanceof Error && erro.message === 'Pacote de movimento não encontrado.'
      ? erro.message
      : 'Não foi possível carregar o pacote de movimento.'
    return (
      <AlertaErro erro={mensagem} className="mb-3" testid="pacote-erro-carga" />
    )
  }

  const pode_instalar = (estado_pacote === 'ausente' || estado_pacote === 'parcial') && !instalando
  return (
    <Card className="mb-3 p-4" data-testid={`pacote-${dados.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base">{dados.nome}</span>
        <span className="text-xs text-muted-foreground">{tamanho_legivel(dados.tamanho_bytes)}</span>
        <ChipStatus status={estado_pacote} />
        <span className="grow" />
        {pode_instalar && (
          <Button size="sm" variant="secondary" disabled={pedindo} data-testid="pacote-instalar" onClick={() => void instalar()}>
            Instalar pesos ({tamanho_legivel(faltam_bytes)})
          </Button>
        )}
      </div>

      {arquivos.map((arquivo, i) => (
        <div key={arquivo.id} className="mt-3">
          <div className="text-xs">
            {arquivo.nome} · {tamanho_legivel(arquivo.tamanho_bytes)}
            {estados[i] === 'instalado' && <span className="text-sucesso"> · instalado</span>}
          </div>
          {estados[i] === 'baixando' && (
            <BarraProgressoModelo
              progresso={progresso_modelos[arquivo.id]}
              testid_progresso={`pacote-progresso-${arquivo.id}`}
              testid_percentual={`pacote-percentual-${arquivo.id}`}
            />
          )}
        </div>
      ))}

      {mensagem_erro && (
        <AlertaErro erro={mensagem_erro} className="mt-3" testid="pacote-erro">
          {p_erro?.sugestao && <p className="mt-1 text-xs">{p_erro.sugestao}</p>}
        </AlertaErro>
      )}
      {children && (
        <div className="mt-3" data-testid="pacote-extra">
          {children}
        </div>
      )}
    </Card>
  )
}
