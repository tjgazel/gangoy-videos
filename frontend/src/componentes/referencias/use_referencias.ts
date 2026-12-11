// Estado e ações da tela Referências: lista, referência aberta (lembrada no localStorage), seleção
// editável, cadastro, envio, estudo, exclusão e recarga a cada 3 s das que estão em andamento.
// Estado espelhado em refs para que as ações assíncronas e o relógio sempre vejam o valor atual.
import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_SELECAO, MIN_SELECAO } from '@compartilhado/contratos/referencias'
import type { Referencia } from '@compartilhado/contratos/referencias'
import {
  cadastrar_referencia,
  definir_selecao_referencia,
  enviar_arquivo_referencia,
  estudar_referencia,
  excluir_referencia,
  listar_referencias,
  obter_referencia,
} from '@/api'
import { use_carregar } from '@/hooks/use_carregar'
import type { ErroReferencia } from './alerta_erro_referencia'
import { selecao_mudou, selecao_salva } from './formatacao'

const INTERVALO_MS = 3000
// A referência aberta sobrevive ao recarregar a página (Ctrl+R).
const CHAVE_ABERTA = 'gangoy.referencias.aberta'
function lembrar_aberta(id: string | null) {
  try {
    if (id) localStorage.setItem(CHAVE_ABERTA, id)
    else localStorage.removeItem(CHAVE_ABERTA)
  } catch {
    // armazenamento indisponível: só não lembra
  }
}
function aberta_salva(): string | null {
  try {
    return localStorage.getItem(CHAVE_ABERTA)
  } catch {
    return null
  }
}

function erro_de(e: unknown): ErroReferencia {
  const x = e as { message?: string; sugestao?: string }
  return { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

export function use_referencias() {
  const carga = use_carregar(() => listar_referencias(), [])
  const [referencias, set_referencias] = useState<Referencia[]>([])
  const [aberta, set_aberta] = useState<string | null>(null)
  const [selecao, set_selecao] = useState<string[]>([])
  const [erro, set_erro] = useState<ErroReferencia | null>(null)
  const [adicionando, set_adicionando] = useState(false)
  const [enviando, set_enviando] = useState(false)
  const [progresso_envio, set_progresso_envio] = useState(0)
  const [estudando, set_estudando] = useState(false)
  const lista_ref = useRef<Referencia[]>([])
  const aberta_ref = useRef<string | null>(null)
  const selecao_ref = useRef<string[]>([])

  const aplicar_lista = (nova: Referencia[]) => { lista_ref.current = nova; set_referencias(nova) }
  const aplicar_aberta = (id: string | null) => { aberta_ref.current = id; set_aberta(id) }
  const aplicar_selecao = (s: string[]) => { selecao_ref.current = s; set_selecao(s) }

  const guardar = useCallback((r: Referencia) => {
    const atual = lista_ref.current
    const i = atual.findIndex((x) => x.id === r.id)
    const sem_mudanca = aberta_ref.current === r.id && i !== -1 && !selecao_mudou(atual[i], selecao_ref.current)
    aplicar_lista(i === -1 ? [r, ...atual] : atual.map((x, j) => (j === i ? r : x)))
    // Seleção não editada acompanha o servidor (ex.: pré-seleção ao terminar a listagem).
    if (sem_mudanca) aplicar_selecao(selecao_salva(r))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const alternar = useCallback(async (id: string) => {
    if (aberta_ref.current === id) {
      aplicar_aberta(null)
      lembrar_aberta(null)
      return
    }
    aplicar_aberta(id)
    lembrar_aberta(id)
    const atual = lista_ref.current.find((r) => r.id === id)
    if (atual) aplicar_selecao(selecao_salva(atual))
    try {
      const r = await obter_referencia(id)
      guardar(r)
      if (aberta_ref.current === id) aplicar_selecao(selecao_salva(r))
    } catch (e) {
      set_erro(erro_de(e))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guardar])

  // Lista carregada: reabre a última aberta; com uma referência só, abre ela.
  const iniciou = useRef(false)
  useEffect(() => {
    if (carga.carregando || iniciou.current) return
    iniciou.current = true
    if (carga.erro) { set_erro(erro_de(carga.erro)); return }
    const lista = carga.dados ?? []
    aplicar_lista(lista)
    const salva = aberta_salva()
    const alvo = lista.find((r) => r.id === salva) ?? (lista.length === 1 ? lista[0] : null)
    if (alvo) void alternar(alvo.id)
  }, [carga.carregando, carga.erro, carga.dados, alternar])

  useEffect(() => {
    const relogio = setInterval(() => {
      void (async () => {
        const ativas = lista_ref.current.filter((r) => r.estado === 'listando' || r.estado === 'estudando')
        for (const r of ativas) {
          try {
            guardar(await obter_referencia(r.id))
          } catch {
            /* a próxima volta tenta de novo */
          }
        }
      })()
    }, INTERVALO_MS)
    return () => clearInterval(relogio)
  }, [guardar])

  async function adicionar(url: string): Promise<boolean> {
    if (adicionando) return false
    set_adicionando(true)
    set_erro(null)
    try {
      const nova = await cadastrar_referencia(url)
      guardar(nova)
      if (aberta_ref.current !== nova.id) await alternar(nova.id)
      return true
    } catch (e) {
      set_erro(erro_de(e))
      return false
    } finally {
      set_adicionando(false)
    }
  }

  async function enviar_arquivo(arquivo: File) {
    set_enviando(true)
    set_progresso_envio(0)
    set_erro(null)
    try {
      const nova = await enviar_arquivo_referencia(arquivo, (p) => set_progresso_envio(p))
      guardar(nova)
      if (aberta_ref.current !== nova.id) await alternar(nova.id)
    } catch (e) {
      set_erro(erro_de(e))
    } finally {
      set_enviando(false)
    }
  }

  function marcar(video_id: string, marcado: boolean) {
    const sem = selecao_ref.current.filter((x) => x !== video_id)
    aplicar_selecao(marcado ? [...sem, video_id] : sem)
  }

  // Salva a seleção (PUT) só se mudou e depois enfileira o estudo.
  async function estudar(r: Referencia) {
    const sel = selecao_ref.current
    const pode = r.estado !== 'listando' && sel.length >= MIN_SELECAO && sel.length <= MAX_SELECAO
    if (estudando || !pode) return
    set_estudando(true)
    set_erro(null)
    try {
      if (selecao_mudou(r, sel)) guardar(await definir_selecao_referencia(r.id, [...sel]))
      await estudar_referencia(r.id)
      guardar(await obter_referencia(r.id))
    } catch (e) {
      set_erro(erro_de(e))
    } finally {
      set_estudando(false)
    }
  }

  // "Estudar de novo": refaz todos os vídeos da seleção já salva, com ou sem ficha (a API usa a seleção guardada).
  async function estudar_de_novo(r: Referencia) {
    if (estudando || r.estado === 'listando') return
    set_estudando(true)
    set_erro(null)
    try {
      await estudar_referencia(r.id, { refazer: true })
      guardar(await obter_referencia(r.id))
    } catch (e) {
      set_erro(erro_de(e))
    } finally {
      set_estudando(false)
    }
  }

  async function excluir(alvo: Referencia) {
    try {
      await excluir_referencia(alvo.id)
      aplicar_lista(lista_ref.current.filter((r) => r.id !== alvo.id))
      if (aberta_ref.current === alvo.id) {
        aplicar_aberta(null)
        lembrar_aberta(null)
      }
    } catch (e) {
      set_erro(erro_de(e))
    }
  }

  return {
    referencias, carregando: carga.carregando, erro, fechar_erro: () => set_erro(null),
    aberta, selecao, adicionando, enviando, progresso_envio, estudando,
    adicionar, enviar_arquivo, alternar, marcar, estudar, estudar_de_novo, excluir,
  }
}
