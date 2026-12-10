// Seção de kits da tela Modelos (kits-e-motores · D9): um `CardKit` por kit de GET /api/kits.
// O progresso vem do evento SSE `modelo_progresso` (store da fila, por id de arquivo; o id do kit
// chega no fim de um kit com nó, com `aviso` opcional).
//
// Uso: `<SecaoKits />` — sem props. Autônoma: carrega os kits sozinha e lê a fila (Zustand).
import { useEffect, useState } from 'react'
import type { EstadoKit, KitComEstado, ModeloProgresso } from '@compartilhado/contratos'
import { instalar_kit, listar_kits, remover_kit } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { use_carregar } from '@/hooks/use_carregar'
import { useFilaStore } from '@/stores/fila'
import { CardKit } from './card_kit'
import { estado_do_item } from './util_modelos'

type Progressos = Record<string, ModeloProgresso>

// O último evento SSE manda; sem evento, vale o estado do pedido ou o da API.
function estado_efetivo(kit: KitComEstado, prog: Progressos, pedido: EstadoKit | undefined): EstadoKit {
  const fim = prog[kit.id]?.fase
  if (fim === 'concluido') return 'instalado'
  if (fim === 'erro') return kit.estado
  const ps = kit.arquivos.map((a) => prog[a.id])
  if (ps.some((p) => p?.fase === 'erro')) return kit.estado
  if (ps.some((p) => p?.fase === 'baixando' || p?.fase === 'verificando')) return 'baixando'
  if (pedido === 'baixando') {
    const arquivos_ok = kit.arquivos.every((a, i) => estado_do_item(ps[i], a.estado) === 'instalado')
    return arquivos_ok && kit.nos.every((n) => n.estado === 'instalado') ? 'instalado' : 'baixando'
  }
  return pedido ?? kit.estado
}

// Arquivos instalados do kit que nenhum outro kit instalado, parcial ou baixando usa.
function bytes_liberados(kit: KitComEstado, kits: KitComEstado[]): number {
  const usados = new Set(
    kits.filter((k) => k.id !== kit.id && k.estado !== 'ausente').flatMap((k) => k.arquivos.map((a) => a.id)),
  )
  return kit.arquivos
    .filter((a) => a.estado === 'instalado' && !usados.has(a.id))
    .reduce((soma, a) => soma + a.tamanho_bytes, 0)
}

function limpar_progresso(ids: string[]): void {
  useFilaStore.setState((s) => {
    const resto = { ...s.progresso_modelos }
    for (const id of ids) delete resto[id]
    return { progresso_modelos: resto }
  })
}

export function SecaoKits() {
  const { dados, erro, recarregar } = use_carregar(() => listar_kits(), [])
  const progresso_modelos = useFilaStore((s) => s.progresso_modelos)
  const [pedindo, set_pedindo] = useState<string | null>(null)
  // Kits devolvidos pela remoção, estado devolvido pelo pedido de instalação e erros dos pedidos, por id.
  const [atualizados, set_atualizados] = useState<Record<string, KitComEstado>>({})
  const [estados_pedido, set_estados_pedido] = useState<Record<string, EstadoKit>>({})
  const [erros_pedido, set_erros_pedido] = useState<Record<string, string>>({})

  const kits = (dados ?? []).map((k) => atualizados[k.id] ?? k)
  const estados = Object.fromEntries(kits.map((k) => [k.id, estado_efetivo(k, progresso_modelos, estados_pedido[k.id])]))

  // Kit que terminou de instalar pelos eventos: recarrega a lista para atualizar arquivos e tamanhos.
  const terminados = kits.filter((k) => estados[k.id] === 'instalado' && k.estado !== 'instalado').map((k) => k.id).join(',')
  useEffect(() => {
    if (!terminados) return
    set_atualizados({})
    void recarregar()
  }, [terminados, recarregar])

  function mensagem_erro(k: KitComEstado): string | null {
    const p = [progresso_modelos[k.id], ...k.arquivos.map((a) => progresso_modelos[a.id])].find((x) => x?.fase === 'erro')
    if (p) return p.erro ?? 'Não foi possível instalar o kit.'
    return erros_pedido[k.id] ?? null
  }

  async function pedir(k: KitComEstado, acao: () => Promise<void>, erro_padrao: string): Promise<void> {
    set_pedindo(k.id)
    set_erros_pedido(({ [k.id]: _, ...resto }) => resto)
    limpar_progresso([k.id, ...k.arquivos.map((a) => a.id)])
    try {
      await acao()
    } catch (e) {
      const texto = e instanceof Error ? e.message : erro_padrao
      set_erros_pedido((er) => ({ ...er, [k.id]: texto }))
    } finally {
      set_pedindo(null)
    }
  }

  const instalar = (k: KitComEstado) =>
    pedir(k, async () => {
      const resposta = await instalar_kit(k.id)
      set_estados_pedido((e) => ({ ...e, [k.id]: resposta.estado }))
    }, 'Não foi possível instalar o kit.')

  const remover = (k: KitComEstado) =>
    pedir(k, async () => {
      const resposta = await remover_kit(k.id)
      set_estados_pedido(({ [k.id]: _, ...resto }) => resto)
      set_atualizados((a) => ({ ...a, [k.id]: resposta.kit }))
    }, 'Não foi possível remover o kit.')

  return (
    <section data-testid="secao-kits">
      <p className="mb-4 text-sm text-muted-foreground">
        Cada kit reúne os arquivos que o ComfyUI usa para um tipo de geração. Instale só o que for usar: o download é
        grande e pode levar um tempo.
      </p>
      {erro != null && <AlertaErro erro="Não foi possível carregar os kits de modelos." className="mb-4" testid="kits-erro" />}
      {kits.map((k) => (
        <CardKit
          key={k.id}
          kit={k}
          estado={estados[k.id]}
          progresso_modelos={progresso_modelos}
          bytes_liberados={bytes_liberados(k, kits)}
          pedindo={pedindo === k.id}
          mensagem_erro={mensagem_erro(k)}
          aviso={progresso_modelos[k.id]?.aviso ?? null}
          on_instalar={() => void instalar(k)}
          on_remover={() => void remover(k)}
        />
      ))}
    </section>
  )
}
