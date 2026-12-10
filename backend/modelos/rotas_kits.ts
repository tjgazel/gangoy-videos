// kits-e-motores · 1.4 (D1/D3) · Rotas de kits: lista com estado, instalação em segundo plano
// (202; arquivos ausentes em série com `instalar_modelo`, depois os nós ausentes com `instalar_no`;
// progresso pelo evento SSE `modelo_progresso`), remoção dos arquivos que só o kit usa e GET /api/visuais.
// Kits, catálogo, raiz, disco e executor dos nós são injetáveis pelo contexto (testes).
import type { Express } from 'express'
import { mkdir, rm, stat, statfs } from 'node:fs/promises'
import path from 'node:path'
import type { BarramentoEventos } from '../nucleo/barramento_eventos'
import { ErroOperacional } from '../nucleo/erros'
import { config_padrao } from '../nucleo/config'
import { CATALOGO, FOLGA_DISCO_BYTES, instalar_modelo, obter_modelo, pasta_modelo, type DepsModelos } from './catalogo_modelos'
import { estado_kits, formatar_bytes, KITS, type Kit, type NoCustomizado } from './kits'
import { instalar_no, type ExecutorComandos } from './no_customizado'
import { listar_visuais } from './visuais'
import type { KitComEstado, ListaKits, ModeloProgresso, RespostaInstalarModelo } from '../../compartilhado/contratos/modelos'

export interface DepsKits {
  kits?: readonly Kit[]
  executar?: ExecutorComandos
  // Chamado depois de cada nó instalado com sucesso. Ponto do reinício do ComfyUI (tarefa 3.7):
  // o texto devolvido (ex.: instância de fora que precisa de reinício manual) vira o `aviso`
  // do evento `concluido` do kit.
  apos_instalar_no?: (no: NoCustomizado) => Promise<string | void | undefined> | string | void | undefined
}

export interface ContextoRotasKits {
  barramento: BarramentoEventos
  deps_modelos?: DepsModelos
  deps_kits?: DepsKits
}

export interface RespostaRemoverKit {
  kit: KitComEstado
  bytes_liberados: number
}

async function espaco_livre_real(pasta: string): Promise<number> {
  const info = await statfs(pasta)
  return Number(info.bavail) * Number(info.bsize)
}

export function registrar_rotas_kits(app: Express, ctx: ContextoRotasKits): void {
  const deps = ctx.deps_modelos ?? {}
  const catalogo = deps.catalogo ?? CATALOGO
  const raiz = deps.raiz ?? config_padrao().raiz_app
  const kits = ctx.deps_kits?.kits ?? KITS
  const opcoes = { raiz, catalogo, kits }
  const em_andamento = new Set<string>()
  const emitir = (p: ModeloProgresso): void => {
    try { ctx.barramento.emitir('modelo_progresso', p) } catch { /* ouvinte com falha não derruba a instalação */ }
  }

  function kit_ou_404(id: string): Kit {
    const kit = kits.find((k) => k.id === id)
    if (!kit) {
      throw new ErroOperacional(`Kit "${id}" não existe.`, 'Use um id listado em GET /api/kits.', 404)
    }
    return kit
  }

  async function estado_de(id: string): Promise<KitComEstado> {
    return (await estado_kits(opcoes)).find((k) => k.id === id)!
  }

  // Em série: um arquivo por vez; erro num arquivo para a fila (o evento `erro` já foi emitido).
  async function instalar_em_segundo_plano(kit: Kit, estado: KitComEstado): Promise<void> {
    try {
      for (const arquivo of estado.arquivos) {
        if (arquivo.estado === 'instalado') continue
        const final = await instalar_modelo(arquivo.id, deps, emitir)
        if (final.fase === 'erro') return
      }
      let instalados = 0
      const avisos: string[] = []
      for (const no of kit.nos) {
        if (estado.nos.find((n) => n.nome === no.nome)?.estado === 'instalado') continue
        const r = await instalar_no(no, { raiz, executar: ctx.deps_kits?.executar })
        if (!r.ok) {
          emitir({ id: kit.id, fase: 'erro', erro: r.erro ?? `Falha ao instalar o nó ${no.nome}.`, sugestao: 'Tente instalar o kit de novo.' })
          return
        }
        instalados++
        const aviso = await ctx.deps_kits?.apos_instalar_no?.(no)
        if (aviso) avisos.push(aviso)
      }
      // kits-e-motores · 3.7 · Com nó instalado nesta rodada, o kit fecha com `concluido` e o aviso do reinício.
      if (instalados > 0) emitir(avisos.length > 0 ? { id: kit.id, fase: 'concluido', aviso: avisos.join(' ') } : { id: kit.id, fase: 'concluido' })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      emitir({ id: kit.id, fase: 'erro', erro: `Falha ao instalar o kit ${kit.nome}: ${msg}`, sugestao: 'Tente de novo.' })
    } finally {
      em_andamento.delete(kit.id)
    }
  }

  app.get('/api/kits', async (_req, res) => {
    const corpo: ListaKits = { kits: await estado_kits(opcoes) }
    res.json(corpo)
  })

  app.post('/api/kits/:id/instalar', async (req, res) => {
    const kit = kit_ou_404(req.params.id)
    if (em_andamento.has(kit.id)) {
      const corpo: RespostaInstalarModelo = { id: kit.id, estado: 'baixando' }
      res.status(202).json(corpo)
      return
    }
    const estado = await estado_de(kit.id)
    if (estado.estado === 'instalado') {
      const corpo: RespostaInstalarModelo = { id: kit.id, estado: 'instalado' }
      res.status(200).json(corpo)
      return
    }
    // Disco antes de tudo: o que falta baixar mais a folga de 1 GB.
    const pasta_modelos = path.join(raiz, 'ferramentas', 'comfyui', 'models')
    await mkdir(pasta_modelos, { recursive: true })
    const livre = await (deps.espaco_livre ?? espaco_livre_real)(pasta_modelos)
    const necessario = estado.faltam_bytes + FOLGA_DISCO_BYTES
    if (livre < necessario) {
      throw new ErroOperacional(
        `Espaço em disco insuficiente para o kit ${kit.nome}: faltam ${formatar_bytes(necessario - livre)}.`,
        `Libere espaço no disco do projeto (o kit precisa de ${formatar_bytes(necessario)} livres, com 1 GB de folga) e tente de novo.`,
        507,
      )
    }
    em_andamento.add(kit.id)
    void instalar_em_segundo_plano(kit, estado)
    const corpo: RespostaInstalarModelo = { id: kit.id, estado: 'baixando' }
    res.status(202).json(corpo)
  })

  // Apaga só os arquivos do kit que nenhum outro kit instalado, parcial ou baixando usa.
  // Nunca apaga nós customizados nem arquivos fora do catálogo.
  app.post('/api/kits/:id/remover', async (req, res) => {
    const kit = kit_ou_404(req.params.id)
    const todos = await estado_kits(opcoes)
    const usados = new Set<string>()
    for (const outro of todos) {
      if (outro.id === kit.id || outro.estado === 'ausente') continue
      for (const a of outro.arquivos) usados.add(a.id)
    }
    let bytes_liberados = 0
    for (const id of kit.modelos) {
      if (usados.has(id)) continue
      const modelo = obter_modelo(id, catalogo)
      const arquivo = path.join(pasta_modelo(modelo, raiz), modelo.arquivo)
      try {
        const info = await stat(arquivo)
        if (!info.isFile()) continue
        await rm(arquivo, { force: true })
        bytes_liberados += info.size
      } catch {
        // ausente: nada a liberar
      }
    }
    const corpo: RespostaRemoverKit = { kit: await estado_de(kit.id), bytes_liberados }
    res.json(corpo)
  })

  // Visuais prontos com os kits que faltam instalar (a tela de nova série e a de configurações).
  app.get('/api/visuais', async (_req, res) => {
    res.json({ visuais: await listar_visuais({ raiz, catalogo }) })
  })
}
