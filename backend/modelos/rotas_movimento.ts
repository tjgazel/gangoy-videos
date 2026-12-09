// movimento-real-comfyui · 2.3 (D11) · Pacotes de pesos de movimento: estado e instalação
// em segundo plano (202). Baixa em sequência só os arquivos ausentes, com `modelo_progresso`.
import type { Express } from 'express'
import type { BarramentoEventos } from '../modulos/barramento_eventos'
import { instalar_modelo, type DepsModelos } from '../modulos/catalogo_modelos'
import { ErroOperacional } from '../modulos/erros'
import { PACOTES, estado_pacote, obter_pacote, type ResumoPacote } from '../modulos/pacotes_movimento'
import { config_padrao } from '../config'
import type {
  ListaPacotesMovimento,
  PacoteMovimentoApi,
  RespostaInstalarPacote,
} from '../../compartilhado/contratos/movimento'

export interface ContextoRotasMovimento {
  barramento: BarramentoEventos
  deps_modelos?: DepsModelos
}

export function registrar_rotas_movimento(app: Express, ctx: ContextoRotasMovimento): void {
  const deps = ctx.deps_modelos ?? {}
  const raiz = deps.raiz ?? config_padrao().raiz_app
  // Pacotes com a sequência de downloads em curso (cobre o intervalo entre um arquivo e o próximo).
  const instalando = new Set<string>()

  async function resumo_de(id: 'ltx' | 'wan'): Promise<ResumoPacote> {
    const r = await estado_pacote(id, { raiz, catalogo: deps.catalogo })
    if (instalando.has(id) && r.estado !== 'instalado') return { ...r, estado: 'baixando' }
    return r
  }

  async function instalar_ausentes(id: 'ltx' | 'wan'): Promise<void> {
    try {
      const r = await estado_pacote(id, { raiz, catalogo: deps.catalogo })
      for (const arquivo of r.arquivos) {
        if (arquivo.estado !== 'ausente') continue
        const final = await instalar_modelo(arquivo.id, deps, (p) => ctx.barramento.emitir('modelo_progresso', p))
        if (final.fase === 'erro') return // o erro já foi emitido; o usuário tenta de novo
      }
    } finally {
      instalando.delete(id)
    }
  }

  app.get('/api/movimento/pacotes', async (_req, res) => {
    const pacotes: PacoteMovimentoApi[] = []
    for (const def of Object.values(PACOTES)) {
      const r = await resumo_de(def.id)
      pacotes.push({
        id: def.id,
        nome: def.nome,
        estado: r.estado,
        tamanho_bytes: r.tamanho_bytes,
        faltam_bytes: r.faltam_bytes,
        vram_min_gb: def.vram_min_gb,
        arquivos: r.arquivos,
      })
    }
    const corpo: ListaPacotesMovimento = { pacotes }
    res.json(corpo)
  })

  app.post('/api/movimento/pacotes/:id/instalar', async (req, res) => {
    const def = obter_pacote(req.params.id)
    if (!def) {
      throw new ErroOperacional(
        `Pacote de movimento "${req.params.id}" não existe.`,
        'Use um id listado em GET /api/movimento/pacotes.',
        404,
      )
    }
    const r = await resumo_de(def.id)
    if (r.estado === 'instalado') {
      const corpo: RespostaInstalarPacote = { id: def.id, estado: 'instalado' }
      res.status(200).json(corpo)
      return
    }
    if (r.estado !== 'baixando') {
      instalando.add(def.id)
      void instalar_ausentes(def.id)
    }
    const corpo: RespostaInstalarPacote = { id: def.id, estado: 'baixando' }
    res.status(202).json(corpo)
  })
}
