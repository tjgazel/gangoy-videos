// episodio-editavel · 1.2 · Edição de uma cena (PATCH /api/projetos/:id/cenas/:ordem).
// Só altera colunas de texto/duração; a mídia da cena (arquivos) não é tocada.
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express, Request, Response } from 'express'
import { validar_cena_edicao } from '../contratos/esquema_cena_edicao'
import { listar_cenas } from '../modulos/enredo'
import { faixa_duracao } from '../modulos/visuais'
import { listar_personagens } from '../modulos/personagens'
import { obter_projeto } from '../modulos/projetos'
import type { ExecutorJobs } from '../modulos/executor_jobs'
import { enfileirar_reescrita } from '../modulos/reescrever_cena'
import { resolver_voz } from '../modulos/voz'
import { pasta_cena } from '../caminhos'
import { cenas_voz_do_plano, enfileirar_plano_midia, type TipoMidia } from '../modulos/plano_midia_cena'
import { trava_custo_voz, type OpcoesCustoVoz } from '../modulos/consumo_voz'
import type { ConfigEleven } from '../modulos/provedores'
import type { DepsModelos } from '../modulos/catalogo_modelos'
import { z } from 'zod'
import { enfileirar_traducao_projeto, exigir_ingles } from '../modulos/traduzir_prompts'
import { enfileirar_traducao, ler_lados, type ParametrosTraduzirCampo } from '../modulos/traduzir_campo'

// Corpo opcional da geração de mídia do episódio: ausente, vazio ou `{}` = voz, imagem e vídeo.
const esquema_midia_episodio = z.object({
  tipos: z.array(z.enum(['voz', 'imagem', 'video'])).min(1)
    .refine((t) => new Set(t).size === t.length, 'Os tipos não podem se repetir.').optional(),
  // voz-provedores · 2.5 · Confirma o custo da voz paga (ElevenLabs) do lote.
  confirmar_custo: z.boolean().optional(),
})

const esquema_midia_cena = z.object({ refazer: z.boolean().optional() })

const esquema_reescrita = z.object({
  alvo: z.enum(['fala', 'imagem']),
  instrucao: z.string().trim().min(1).max(1000),
})

const esquema_traducao = z.object({
  alvo: z.enum(['cena', 'personagem']),
  chave: z.union([z.string().min(1), z.number().int().min(0)]),
  campo: z.enum(['visual', 'movimento']),
  direcao: z.enum(['pt_en', 'en_pt']),
}).strict()

export function registrar_rotas_cenas(
  app: Express,
  ctx: {
    banco: DatabaseSync; executor: ExecutorJobs; resolver_workspace: () => string; deps_modelos?: DepsModelos
    // voz-provedores · 2.5 · Cota, preço e câmbio da trava de custo (ausente: padrão do ambiente).
    config?: OpcoesCustoVoz['config']
    // configuracao-provedores · 1.4 · D4 · Origem única lida a cada requisição; vence `config`.
    config_eleven?: () => Promise<ConfigEleven>
  },
): void {
  const { banco, executor, resolver_workspace, deps_modelos, config, config_eleven } = ctx

  // Projeto e cena existentes; responde 404 e devolve null quando faltar um dos dois.
  function ordem_valida(req: Request<{ id: string; ordem: string }>, res: Response): number | null {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return null
    }
    const ordem = /^\d+$/.test(req.params.ordem) ? Number(req.params.ordem) : NaN
    if (!listar_cenas(banco, req.params.id).some((c) => c.ordem === ordem)) {
      res.status(404).json({ erro: 'Cena não encontrada.', sugestao: 'Atualize a lista de cenas.' })
      return null
    }
    return ordem
  }

  // episodio-editavel · 2.1 · Pede a reescrita (fala/imagem) como job; a sugestão fica em sugestoes_cena.
  app.post('/api/projetos/:id/cenas/:ordem/reescrever', (req, res) => {
    const ordem = ordem_valida(req, res)
    if (ordem === null) return
    const r = esquema_reescrita.safeParse(req.body ?? {})
    if (!r.success) {
      res.status(400).json({
        erro: 'Dados inválidos.',
        problemas: r.error.issues.map((i) => ({ campo: i.path.join('.') || '(raiz)', mensagem: i.message })),
      })
      return
    }
    const job = enfileirar_reescrita(executor, req.params.id, ordem, r.data.alvo, r.data.instrucao)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  // Completa as traduções que faltam no projeto inteiro (só lados vazios) como um job.
  app.post('/api/projetos/:id/traduzir-prompts', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const job = enfileirar_traducao_projeto(executor, req.params.id)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  // Traduz um campo de prompt (par pt/en) como job; só grava o lado de destino e o `sinc_*` do par.
  app.post('/api/projetos/:id/traduzir', (req, res) => {
    if (!obter_projeto(banco, req.params.id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const r = esquema_traducao.safeParse(req.body ?? {})
    if (!r.success || (r.data.alvo === 'personagem' && r.data.campo === 'movimento')) {
      res.status(400).json({
        erro: 'Dados inválidos.',
        problemas: r.success
          ? [{ campo: 'campo', mensagem: 'Personagem só tem o campo visual.' }]
          : r.error.issues.map((i) => ({ campo: i.path.join('.') || '(raiz)', mensagem: i.message })),
      })
      return
    }
    const chave_cena = typeof r.data.chave === 'number' ? r.data.chave : /^\d+$/.test(r.data.chave) ? Number(r.data.chave) : NaN
    if (r.data.alvo === 'cena' && Number.isNaN(chave_cena)) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: [{ campo: 'chave', mensagem: 'A chave da cena é a ordem (número).' }] })
      return
    }
    const p: ParametrosTraduzirCampo = {
      projeto_id: req.params.id, ...r.data, chave: r.data.alvo === 'cena' ? chave_cena : String(r.data.chave),
    }
    const lados = ler_lados(banco, p)
    if (!lados) {
      res.status(404).json({
        erro: r.data.alvo === 'cena' ? 'Cena não encontrada.' : 'Personagem não encontrado.',
        sugestao: 'Atualize a lista.',
      })
      return
    }
    if (!(r.data.direcao === 'pt_en' ? lados.pt : lados.en).trim()) {
      res.status(400).json({ erro: 'O texto de origem está vazio.', sugestao: 'Escreva o texto antes de traduzir.' })
      return
    }
    const job = enfileirar_traducao(executor, p)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  function ler_alvo(req: Request, res: Response): 'fala' | 'imagem' | null {
    const alvo = req.query.alvo
    if (alvo !== 'fala' && alvo !== 'imagem') {
      res.status(400).json({ erro: 'Alvo inválido.', sugestao: 'Use alvo=fala ou alvo=imagem.' })
      return null
    }
    return alvo
  }

  app.get('/api/projetos/:id/cenas/:ordem/sugestao', (req, res) => {
    const ordem = ordem_valida(req, res)
    if (ordem === null) return
    const alvo = ler_alvo(req, res)
    if (alvo === null) return
    const linha = banco
      .prepare('SELECT conteudo, criado_em FROM sugestoes_cena WHERE projeto_id = ? AND ordem = ? AND alvo = ?')
      .get(req.params.id, ordem, alvo) as { conteudo: string; criado_em: number } | undefined
    if (!linha) {
      res.status(404).json({ erro: 'Não há sugestão para esta cena.', sugestao: 'Peça uma reescrita.' })
      return
    }
    res.json({ sugestao: { alvo, ...(JSON.parse(linha.conteudo) as Record<string, unknown>), criado_em: linha.criado_em } })
  })

  app.delete('/api/projetos/:id/cenas/:ordem/sugestao', (req, res) => {
    const ordem = ordem_valida(req, res)
    if (ordem === null) return
    const alvo = ler_alvo(req, res)
    if (alvo === null) return
    banco.prepare('DELETE FROM sugestoes_cena WHERE projeto_id = ? AND ordem = ? AND alvo = ?').run(req.params.id, ordem, alvo)
    res.status(204).end()
  })

  // episodio-editavel · 2.3 · Vozes em uso no projeto: uma entrada por dono (narrador ou personagem
  // que fala) com a voz e os episódios cujas cenas já têm audio.wav. Cena sem fala não conta.
  app.get('/api/projetos/:id/vozes/uso', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const personagens = listar_personagens(banco, projeto.id)
    const workspace = resolver_workspace()
    const donos = new Map<string, { dono: string; nome: string; voz: string; episodios: Set<number>; vozes_audio: Set<string> }>()
    const voz_audio_por_ordem = new Map(
      (banco.prepare('SELECT ordem, voz_audio FROM cenas WHERE projeto_id = ?').all(projeto.id) as { ordem: number; voz_audio: string | null }[]).map((c) => [c.ordem, c.voz_audio]),
    )
    for (const cena of listar_cenas(banco, projeto.id)) {
      if ((cena.texto_fala ?? cena.descricao).trim() === '') continue
      const voz = resolver_voz(
        { modo_voz: projeto.modo_voz, voz_narrador: projeto.voz_narrador },
        personagens.map((p) => ({ nome: p.nome, voz: p.voz })),
        { falante: cena.falante },
      )
      // Dono: o personagem só quando a voz dele é a que a cena usa; senão, o narrador.
      const falante = (cena.falante ?? '').trim()
      const personagem = projeto.modo_voz === 'personagens' && falante !== '' && falante !== 'narrador'
        ? personagens.find((p) => p.nome.trim() === falante && (p.voz ?? '').trim() !== '')
        : undefined
      const dono = personagem ? personagem.id : 'narrador'
      if (!donos.has(dono)) {
        donos.set(dono, {
          dono,
          nome: personagem ? personagem.nome.trim() : 'Narrador',
          voz: personagem ? (personagem.voz as string) : projeto.voz_narrador,
          episodios: new Set(),
          vozes_audio: new Set(),
        })
      }
      if (existsSync(path.join(pasta_cena(workspace, projeto.alias, cena.ordem), 'audio.wav'))) {
        donos.get(dono)?.episodios.add(cena.episodio)
        const gravada = voz_audio_por_ordem.get(cena.ordem)
        if (gravada) donos.get(dono)?.vozes_audio.add(gravada)
      }
    }
    const itens = [...donos.values()]
      .sort((a, b) => (a.dono === 'narrador' ? -1 : b.dono === 'narrador' ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')))
      .map((d) => ({ dono: d.dono, nome: d.nome, voz: d.voz, episodios_com_audio: [...d.episodios].sort((x, y) => x - y),
        vozes_do_audio: [...d.vozes_audio].sort(),
      }))
    res.json({ vozes: itens })
  })

  // episodio-editavel · 2.4 · Gera a mídia que falta ou está desatualizada nas cenas do episódio, em
  // ordem: voz (batch) → imagem (batch, com vídeo ao fim) → vídeo já, se a imagem está em dia.
  app.post('/api/projetos/:id/episodios/:n/midia', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const n = /^\d+$/.test(req.params.n) ? Number(req.params.n) : NaN
    const cenas = listar_cenas(banco, projeto.id).filter((c) => c.episodio === n)
    if (cenas.length === 0) {
      res.status(404).json({ erro: 'Episódio não encontrado.', sugestao: 'Atualize a lista de episódios.' })
      return
    }
    const corpo = esquema_midia_episodio.safeParse(req.body ?? {})
    if (!corpo.success) {
      res.status(400).json({
        erro: 'Tipos de mídia inválidos.',
        sugestao: 'Informe "tipos" como uma lista não vazia, sem repetição, com valores entre "voz", "imagem" e "video".',
      })
      return
    }
    const tipos = new Set<TipoMidia>(corpo.data.tipos ?? ['voz', 'imagem', 'video'])
    const plano = { banco, executor, projeto, workspace: resolver_workspace(), deps_modelos, cenas, tipos }
    // voz-provedores · 2.5 · D6: voz ElevenLabs a sintetizar exige `confirmar_custo: true`; sem isso,
    // 422 com o resumo de custo e nenhum job (nem de imagem ou vídeo).
    const trava = trava_custo_voz(banco, projeto, cenas_voz_do_plano(plano), corpo.data.confirmar_custo,
      config_eleven ? await config_eleven() : config)
    if (trava) {
      res.status(422).json(trava)
      return
    }
    const jobs = enfileirar_plano_midia(plano)
    res.status(jobs.length > 0 ? 202 : 200).json({ jobs })
  })

  // episodio-editavel · 1.5 · Mídia de uma cena só: o mesmo plano do episódio, restrito a ela.
  // `refazer: true` refaz voz e imagem (vídeo encadeado) mesmo em dia.
  app.post('/api/projetos/:id/cenas/:ordem/midia', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const ordem = /^\d+$/.test(req.params.ordem) ? Number(req.params.ordem) : NaN
    const cenas = listar_cenas(banco, projeto.id).filter((c) => c.ordem === ordem)
    if (cenas.length === 0) {
      res.status(404).json({ erro: 'Cena não encontrada.', sugestao: 'Atualize a lista de cenas.' })
      return
    }
    const corpo = esquema_midia_cena.safeParse(req.body ?? {})
    if (!corpo.success) {
      res.status(400).json({ erro: 'Dados inválidos.', sugestao: 'Informe "refazer" como verdadeiro ou falso.' })
      return
    }
    const jobs = enfileirar_plano_midia({
      banco, executor, projeto, workspace: resolver_workspace(), deps_modelos, cenas, refazer: corpo.data.refazer === true,
    })
    res.status(jobs.length > 0 ? 202 : 200).json({ jobs })
  })

  app.patch('/api/projetos/:id/cenas/:ordem', (req, res) => {
    const projeto_id = req.params.id
    if (!obter_projeto(banco, projeto_id)) {
      res.status(404).json({ erro: 'Projeto não encontrado.', sugestao: 'Atualize a lista de projetos.' })
      return
    }
    const ordem = /^\d+$/.test(req.params.ordem) ? Number(req.params.ordem) : NaN
    if (!listar_cenas(banco, projeto_id).some((c) => c.ordem === ordem)) {
      res.status(404).json({ erro: 'Cena não encontrada.', sugestao: 'Atualize a lista de cenas.' })
      return
    }
    const resultado = validar_cena_edicao(req.body ?? {})
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    const dados = { ...resultado.valor }
    if (dados.duracao_s !== undefined) {
      const faixa = faixa_duracao(obter_projeto(banco, projeto_id)!.modo_video)
      if (dados.duracao_s < faixa.min || dados.duracao_s > faixa.max) {
        res.status(400).json({
          erro: 'Dados inválidos.',
          problemas: [{ campo: 'duracao_s', mensagem: `A duração deve ficar entre ${faixa.min} e ${faixa.max} s.` }],
        })
        return
      }
    }
    if (dados.falante !== undefined) {
      // Mesma comparação do resto do código: trim + minúsculas; grava o nome canônico.
      const chave = dados.falante.trim().toLowerCase()
      const nome = chave === 'narrador'
        ? 'narrador'
        : listar_personagens(banco, projeto_id).find((p) => p.nome.trim().toLowerCase() === chave)?.nome.trim()
      if (nome === undefined) {
        res.status(400).json({
          erro: 'Dados inválidos.',
          problemas: [{ campo: 'falante', mensagem: 'Falante deve ser "narrador" ou um personagem do projeto.' }],
        })
        return
      }
      dados.falante = nome
    }
    const colunas = Object.keys(dados) as Array<keyof typeof dados>
    banco
      .prepare(`UPDATE cenas SET ${colunas.map((c) => `${c} = ?`).join(', ')} WHERE projeto_id = ? AND ordem = ?`)
      .run(...colunas.map((c) => dados[c] as string | number | null), projeto_id, ordem)
    const cena = listar_cenas(banco, projeto_id).find((c) => c.ordem === ordem)
    res.json({ cena })
  })
}
