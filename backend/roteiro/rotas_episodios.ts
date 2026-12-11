// episodios-e-documento · 4.5 · Rotas de episódios (spec episodios): listagem com o estado de cada um
// e "gerar de novo a partir do episódio N" (apaga as cenas com `episodio >= N` e enfileira N).
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { z } from 'zod'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { validar_plano_edicao } from './esquema_plano_edicao'
import { ErroOperacional } from '../nucleo/erros'
import { obter_projeto } from '../projetos/projetos'
import { episodio_com_linha_desatualizada } from '../linha_do_tempo/linhas_do_tempo'
import { agrupar_episodios, audio_exigido, criar_sonda_com_cache, estado_final_episodio } from '../montagem/montagem'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import { listar_cenas } from './enredo'
import { montar_legendas, type CenaLegenda } from '../montagem/legenda'
import { texto_falado } from '../midia/assinatura_cena'
import { duracao_wav_s } from '../midia/duracao_clipe'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { enfileirar_episodio } from './job_enredo'
import { exigir_pacote_aprovado } from './pacote_do_roteiro'
import { sincronizar_titulo_do_pacote } from '../pacote/pacotes'
import { montar_legenda_palavras, type PalavraFala } from '../linha_do_tempo/legenda_palavras'
import { ler_palavras_cena } from '../voz/palavras_cena'

export interface ContextoRotasEpisodios {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  sondar?: FuncaoSondar
}

// Estados: 'pendente' (sem job nem cenas), 'andamento' (job pendente OU executando; a fila não
// distingue na UI), 'pronto' (job concluído, ou sem job mas com cenas) e 'erro' (com `motivo`).
export type EstadoEpisodio = 'pendente' | 'andamento' | 'pronto' | 'erro'

export interface ItemEpisodio {
  numero: number
  titulo: string
  resumo: string
  cenas: number
  duracao_s: number
  estado: EstadoEpisodio
  motivo?: string
  paginas: string | null
  frases_faltando: number
  // resumo-fiel-documento · 3.4: nomes e números sem fonte no recorte (modo resumo).
  termos_sem_fonte: number
  // resumo-geral-aprovado 1.3: blocos do episódio (momentos do plano) sem documento; [] com documento.
  momentos: string[]
  // episodio-concluido-e-continuacao 1.2: conclusão, memória e vídeo final do episódio.
  concluido: boolean
  memoria: string | null
  final: { existe: boolean; desatualizado: boolean }
}

function exigir_projeto(banco: DatabaseSync, id: string): void {
  if (!obter_projeto(banco, id)) {
    throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
  }
}

// documento-por-paginas · 1.8 · spec episodios: intervalo na numeração do documento, com o rótulo
// de cada posição quando o PDF tem um ("17–23"), ou só o número quando início = fim; nulo sem páginas.
function formatar_paginas(inicio: number | null, fim: number | null, rotulos: Map<number, string | null>): string | null {
  if (inicio === null || fim === null) return null
  const ref = (posicao: number): string => rotulos.get(posicao) ?? String(posicao)
  return inicio === fim ? ref(inicio) : `${ref(inicio)}–${ref(fim)}`
}

function ler_momentos(blocos: string | null): string[] {
  try {
    const lista = JSON.parse(blocos ?? 'null') as unknown
    return Array.isArray(lista) ? lista.filter((b): b is string => typeof b === 'string') : []
  } catch {
    return []
  }
}

// "Documento" = algum episódio com texto_fonte ou páginas gravadas em documento_paginas.
function projeto_tem_documento(banco: DatabaseSync, projeto_id: string): boolean {
  const fonte = banco.prepare('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ? AND texto_fonte IS NOT NULL').get(projeto_id) as { n: number }
  const paginas = banco.prepare('SELECT COUNT(*) AS n FROM documento_paginas WHERE projeto_id = ?').get(projeto_id) as { n: number }
  return fonte.n > 0 || paginas.n > 0
}

function listar_episodios(banco: DatabaseSync, projeto_id: string, workspace: string): ItemEpisodio[] {
  const plano = banco
    .prepare('SELECT numero, titulo, resumo, pagina_inicio, pagina_fim, frases_faltando, termos_sem_fonte, blocos, texto_fonte, concluido_em, memoria FROM episodios WHERE projeto_id = ? ORDER BY numero')
    .all(projeto_id) as Array<{ numero: number; titulo: string; resumo: string; pagina_inicio: number | null; pagina_fim: number | null; frases_faltando: number; termos_sem_fonte: number; blocos: string | null; texto_fonte: string | null; concluido_em: number | null; memoria: string | null }>
  const base = plano.length > 0 ? plano : [{ numero: 1, titulo: '', resumo: '', pagina_inicio: null, pagina_fim: null, frases_faltando: 0, termos_sem_fonte: 0, blocos: null, texto_fonte: null, concluido_em: null, memoria: null }]
  const tem_documento = projeto_tem_documento(banco, projeto_id)
  // 1.8: os rótulos das páginas do projeto saem numa consulta só, e não uma por episódio.
  const rotulos = new Map(
    (banco.prepare('SELECT numero, rotulo FROM documento_paginas WHERE projeto_id = ?').all(projeto_id) as Array<{ numero: number; rotulo: string | null }>).map(
      (l) => [l.numero, l.rotulo] as const,
    ),
  )
  const totais = banco
    .prepare('SELECT episodio, COUNT(*) AS n, COALESCE(SUM(duracao_s), 0) AS d FROM cenas WHERE projeto_id = ? GROUP BY episodio')
    .all(projeto_id) as Array<{ episodio: number; n: number; d: number }>
  const jobs = banco
    .prepare('SELECT referencia, status, mensagem FROM jobs WHERE referencia LIKE ? ORDER BY criado_em ASC, rowid ASC')
    .all(`enredo:${projeto_id}:ep_%`) as Array<{ referencia: string; status: string; mensagem: string | null }>
  // 4.10 · D9: o estado do episódio é o do último job dos blocos dele (`ep_<n>_b<k>`, ou o antigo
  // `ep_<n>`); a âncora `$` evita confundir ep_1 com ep_10.
  const formato = new RegExp(`^enredo:${projeto_id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:ep_(\\d+)(?:_b\\d+)?$`)
  const ultimo_job = new Map<number, (typeof jobs)[number]>()
  for (const j of jobs) {
    const m = formato.exec(j.referencia)
    if (m) ultimo_job.set(Number(m[1]), j)
  }
  // 1.2 · D8: vídeo final de cada episódio (mesmo cálculo da rota da montagem).
  const projeto = obter_projeto(banco, projeto_id)
  const { por_episodio, multi } = agrupar_episodios(banco, projeto_id, projeto?.num_cenas ?? 0)
  const pasta = projeto ? pasta_projeto(workspace, projeto.alias) : ''
  const total_sem_plano = totais.reduce((s, t) => s + t.n, 0)
  const duracao_sem_plano = totais.reduce((s, t) => s + t.d, 0)

  return base.map(({ numero, titulo, resumo, pagina_inicio, pagina_fim, frases_faltando, termos_sem_fonte, blocos, concluido_em, memoria }) => {
    const total = plano.length > 0 ? totais.find((t) => t.episodio === numero) : undefined
    const cenas = plano.length > 0 ? (total?.n ?? 0) : total_sem_plano
    const duracao_s = plano.length > 0 ? (total?.d ?? 0) : duracao_sem_plano
    const job = ultimo_job.get(numero)
    let estado: EstadoEpisodio
    let motivo: string | undefined
    if (job?.status === 'pendente' || job?.status === 'executando') estado = 'andamento'
    else if (job?.status === 'erro') {
      estado = 'erro'
      motivo = job.mensagem || 'A geração do episódio falhou.'
    } else estado = cenas > 0 ? 'pronto' : 'pendente'
    const paginas = formatar_paginas(pagina_inicio, pagina_fim, rotulos)
    const est = estado_final_episodio(banco, pasta, projeto_id, numero, por_episodio.get(numero) ?? [], multi, projeto ? episodio_com_linha_desatualizada(banco, workspace, projeto, numero, por_episodio.get(numero) ?? []) : false)
    return {
      numero, titulo, resumo, cenas, duracao_s, estado, ...(motivo ? { motivo } : {}), paginas, frases_faltando,
      termos_sem_fonte: termos_sem_fonte ?? 0,
      momentos: tem_documento ? [] : ler_momentos(blocos),
      concluido: concluido_em !== null,
      memoria,
      final: { existe: est.presente, desatualizado: est.desatualizado },
    }
  })
}

function plano_aprovado(banco: DatabaseSync, projeto_id: string): boolean {
  const l = banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(projeto_id) as { plano_aprovado_em: number | null } | undefined
  return l?.plano_aprovado_em !== null && l?.plano_aprovado_em !== undefined
}

// Palavras da fala gravadas na cena, só se forem da voz atual (assinatura igual); senão null.
function palavras_da_cena(banco: DatabaseSync, projeto_id: string, ordem: number): PalavraFala[] | null {
  const l = banco
    .prepare('SELECT assinatura_voz, voz_palavras, voz_palavras_assinatura FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto_id, ordem) as { assinatura_voz: string | null; voz_palavras: string | null; voz_palavras_assinatura: string | null } | undefined
  return ler_palavras_cena(l?.voz_palavras ?? null, l?.voz_palavras_assinatura ?? null, l?.assinatura_voz ?? null)
}

export function registrar_rotas_episodios(app: Express, ctx: ContextoRotasEpisodios): void {
  const { banco, executor, resolver_workspace } = ctx
  const sondar_cache = criar_sonda_com_cache(ctx.sondar)

  // episodio-editavel · 1.6 · Prévia do episódio: mídia e legendas de cada cena (tempos relativos à cena),
  // com as mesmas regras de duração e de fala da exportação, para a prévia ser igual ao `.srt`.
  app.get('/api/projetos/:id/episodios/:n/previa', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
    const ordens = agrupar_episodios(banco, projeto.id, projeto.num_cenas).por_episodio.get(Number(req.params.n))
    if (!ordens) throw new ErroOperacional('Episódio não encontrado.', 'Verifique o número do episódio.', 404)
    const workspace = resolver_workspace()
    const por_ordem = new Map(listar_cenas(banco, projeto.id).map((c) => [c.ordem, c]))
    const id_url = encodeURIComponent(projeto.id)
    const cenas = []
    for (const ordem of ordens) {
      const cena = por_ordem.get(ordem)
      const dir = pasta_cena(workspace, projeto.alias, ordem)
      const url_de = (arquivo: string): string | null => (existsSync(path.join(dir, arquivo)) ? `/api/midia/${id_url}/cena_${ordem}/${arquivo}` : null)
      const sondado = async (arquivo: string): Promise<number | null> => {
        if (!existsSync(path.join(dir, arquivo))) return null
        try {
          const d = await sondar_cache(path.join(dir, arquivo))
          return d !== null && Number.isFinite(d) && d > 0 ? d : null
        } catch {
          return null
        }
      }
      const duracao_s = (await sondado('completo.mp4')) ?? (await sondado('video.mp4')) ?? cena?.duracao_s ?? 0
      const wav = path.join(dir, 'audio.wav')
      let legendas: Array<{ inicio: number; fim: number; texto: string }> = []
      // narracao-primeiro · 4.6 · Com palavras da voz atual, as legendas são os blocos por palavra da linha
      // do tempo (tempos relativos à cena); sem elas, vale a regra antiga pelo tamanho do texto.
      const palavras = cena ? palavras_da_cena(banco, projeto.id, ordem) : null
      if (cena && palavras) {
        legendas = montar_legenda_palavras([{ cena_id: cena.id, inicio_s: 0, palavras }], 4).map((b) => ({
          inicio: b.inicio_s,
          fim: b.fim_s,
          texto: b.palavras.map((w) => w.texto).join(' '),
        }))
      } else if (cena && audio_exigido(cena) && existsSync(wav)) {
        const duracao_audio_s = duracao_wav_s(readFileSync(wav).subarray(0, 64 * 1024))
        if (duracao_audio_s !== null) {
          const item: CenaLegenda = { inicio_s: 0, duracao_audio_s, duracao_clipe_s: duracao_s, texto: texto_falado(cena) }
          legendas = montar_legendas([item]).map((l) => ({ inicio: l.inicio_s, fim: l.fim_s, texto: l.linhas.join('\n') }))
        }
      }
      cenas.push({ ordem, duracao_s, video_url: url_de('video.mp4'), imagem_url: url_de('imagem.png'), audio_url: url_de('audio.wav'), legendas })
    }
    res.json({ cenas })
  })

  app.get('/api/projetos/:id/episodios', (req, res) => {
    exigir_projeto(banco, req.params.id)
    res.json({ plano_aprovado: plano_aprovado(banco, req.params.id), episodios: listar_episodios(banco, req.params.id, resolver_workspace()) })
  })

  // resumo-geral-aprovado 1.4: edita enredo, títulos, resumos e (sem documento) os momentos. A lista só
  // muda sem documento e preservando os episódios com cenas (1..k); depois de k a tabela é refeita.
  // As cenas nunca são tocadas.
  app.put('/api/projetos/:id/plano', (req, res) => {
    const projeto_id = req.params.id
    const validado = validar_plano_edicao(req.body ?? {})
    if (!validado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: validado.problemas })
      return
    }
    const { enredo, episodios } = validado.valor
    exigir_projeto(banco, projeto_id)
    const atuais = (banco.prepare('SELECT numero FROM episodios WHERE projeto_id = ? ORDER BY numero').all(projeto_id) as Array<{ numero: number }>).map((l) => l.numero)
    if (atuais.length === 0) {
      throw new ErroOperacional('O projeto ainda não tem plano de episódios.', 'Gere o enredo primeiro (etapa Roteiro).', 422)
    }
    const documento = projeto_tem_documento(banco, projeto_id)
    const enviados = episodios.map((e) => e.numero).sort((a, b) => a - b)
    const lista_mudou = enviados.length !== atuais.length || enviados.some((n, i) => n !== atuais[i])
    const agora = Date.now()
    banco.exec('BEGIN')
    try {
      if (lista_mudou) {
        if (documento) {
          throw new ErroOperacional('A lista de episódios é fixa porque o projeto segue um documento.', 'Edite só título e resumo dos episódios existentes.', 409)
        }
        // episodio-concluido-e-continuacao 1.7 · D7: os episódios com cenas (1..k) mantêm número e posição.
        const k = (banco.prepare('SELECT COALESCE(MAX(episodio), 0) AS k FROM cenas WHERE projeto_id = ?').get(projeto_id) as { k: number }).k
        if (episodios.length < k || episodios.slice(0, k).some((e, i) => e.numero !== i + 1)) {
          throw new ErroOperacional('Os episódios já gerados não podem sair nem mudar de lugar.', 'Mude só os episódios depois do último gerado.', 409)
        }
        if (episodios.slice(k).some((e) => !e.momentos)) {
          throw new ErroOperacional('Todo episódio novo precisa de momentos.', 'Informe de 1 a 8 momentos em cada episódio.', 400)
        }
        banco.prepare('DELETE FROM episodios WHERE projeto_id = ? AND numero > ?').run(projeto_id, k)
        const editar_antigo = banco.prepare('UPDATE episodios SET titulo = ?, resumo = ? WHERE projeto_id = ? AND numero = ?')
        const editar_blocos_antigo = banco.prepare('UPDATE episodios SET blocos = ? WHERE projeto_id = ? AND numero = ?')
        episodios.slice(0, k).forEach((e, i) => {
          editar_antigo.run(e.titulo, e.resumo, projeto_id, i + 1)
          sincronizar_titulo_do_pacote(banco, projeto_id, i + 1, e.titulo)
          if (e.momentos) editar_blocos_antigo.run(JSON.stringify(e.momentos.map((m) => m.trim())), projeto_id, i + 1)
        })
        const inserir = banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES (?, ?, ?, ?, ?)')
        episodios.slice(k).forEach((e, i) => inserir.run(projeto_id, k + i + 1, e.titulo, e.resumo, JSON.stringify((e.momentos ?? []).map((m) => m.trim()))))
      } else {
        const editar = banco.prepare('UPDATE episodios SET titulo = ?, resumo = ? WHERE projeto_id = ? AND numero = ?')
        const editar_blocos = banco.prepare('UPDATE episodios SET blocos = ? WHERE projeto_id = ? AND numero = ?')
        for (const e of episodios) {
          editar.run(e.titulo, e.resumo, projeto_id, e.numero)
          sincronizar_titulo_do_pacote(banco, projeto_id, e.numero, e.titulo)
          if (!documento && e.momentos) editar_blocos.run(JSON.stringify(e.momentos.map((m) => m.trim())), projeto_id, e.numero)
        }
      }
      banco.prepare('UPDATE projetos SET enredo = ?, atualizado_em = ? WHERE id = ?').run(enredo, agora, projeto_id)
      banco.exec('COMMIT')
    } catch (erro) {
      banco.exec('ROLLBACK')
      throw erro
    }
    res.json({ plano_aprovado: plano_aprovado(banco, projeto_id), episodios: listar_episodios(banco, projeto_id, resolver_workspace()) })
  })

  // resumo-geral-aprovado 1.3 · pacote-publicacao 3.2: aprova o plano e enfileira só o pacote do episódio 1.
  app.post('/api/projetos/:id/plano/aprovar', (req, res) => {
    const projeto_id = req.params.id
    exigir_projeto(banco, projeto_id)
    const { n } = banco.prepare('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ?').get(projeto_id) as { n: number }
    if (n === 0) {
      throw new ErroOperacional('O projeto ainda não tem plano de episódios.', 'Gere o enredo primeiro (etapa Roteiro).', 422)
    }
    const ativo = banco
      .prepare("SELECT 1 AS x FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1")
      .get(`enredo:${projeto_id}:final`)
    if (ativo) {
      throw new ErroOperacional('O plano ainda está sendo gerado.', 'Aguarde o fim da geração do enredo para aprovar.', 409)
    }
    if (plano_aprovado(banco, projeto_id)) {
      res.status(200).json({ jobs: [] })
      return
    }
    banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(Date.now(), projeto_id)
    // pacote-publicacao · 3.2 · D4: aprovar o plano só gera o pacote do episódio 1; as cenas esperam o pacote aprovado.
    const job = executor.enfileirar({
      nome: 'gerar_pacote',
      prioridade: 'interativo',
      projeto_id,
      referencia: `pacote:${projeto_id}:ep_1`,
      parametros: { projeto_id, numero: 1 },
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  // episodio-concluido-e-continuacao 1.3 · D2: concluir exige cenas, vídeo final em dia e o anterior concluído.
  function exigir_episodio(projeto_id: string, valor: string): number {
    exigir_projeto(banco, projeto_id)
    const n = Number(valor)
    const existe = Number.isInteger(n) && banco.prepare('SELECT 1 AS x FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, n)
    if (!existe) {
      throw new ErroOperacional(`O episódio ${valor} não existe neste projeto.`, 'Escolha um dos episódios do projeto.', 404)
    }
    return n
  }

  function contar_cenas(projeto_id: string, n: number): number {
    return (banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND episodio = ?').get(projeto_id, n) as { n: number }).n
  }

  app.post('/api/projetos/:id/episodios/:n/concluir', (req, res) => {
    const projeto_id = req.params.id
    const n = exigir_episodio(projeto_id, req.params.n)
    const atual = listar_episodios(banco, projeto_id, resolver_workspace()).find((e) => e.numero === n)
    if (atual?.concluido) {
      res.status(200).json({ jobs: [] })
      return
    }
    if (contar_cenas(projeto_id, n) === 0) {
      throw new ErroOperacional(`O episódio ${n} ainda não tem cenas.`, `Gere o episódio ${n} antes de concluí-lo.`, 409)
    }
    if (!atual?.final.existe) {
      throw new ErroOperacional('O vídeo final do episódio não existe.', 'Exporte o vídeo final do episódio na Montagem antes de concluir.', 409)
    }
    if (atual.final.desatualizado) {
      throw new ErroOperacional('O vídeo final está desatualizado: exporte o episódio de novo.', 'Exporte o vídeo final do episódio na Montagem e conclua em seguida.', 409)
    }
    if (n > 1) {
      const anterior = banco.prepare('SELECT concluido_em FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, n - 1) as { concluido_em: number | null } | undefined
      if (!anterior || anterior.concluido_em === null) {
        throw new ErroOperacional(`O episódio ${n - 1} ainda não foi concluído.`, `Conclua o episódio ${n - 1} antes de concluir o episódio ${n}.`, 409)
      }
    }
    banco.prepare('UPDATE episodios SET concluido_em = ? WHERE projeto_id = ? AND numero = ?').run(Date.now(), projeto_id, n)
    const job = executor.enfileirar({
      nome: 'memoria_episodio',
      prioridade: 'interativo',
      projeto_id,
      referencia: `memoria:${projeto_id}:ep_${n}`,
      parametros: { projeto_id, numero: n },
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  // episodio-concluido-e-continuacao 1.5 · A memória do episódio é editável: texto aparado, até 2.000, vazio vira null.
  const esquema_memoria = z.strictObject({ memoria: z.string().trim().max(2000) })
  app.patch('/api/projetos/:id/episodios/:n', (req, res) => {
    const projeto_id = req.params.id
    const corpo = esquema_memoria.safeParse(req.body ?? {})
    if (!corpo.success) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: corpo.error.issues.map((i) => `${i.path.join('.') || 'corpo'}: ${i.message}`) })
      return
    }
    const n = exigir_episodio(projeto_id, req.params.n)
    banco.prepare('UPDATE episodios SET memoria = ? WHERE projeto_id = ? AND numero = ?').run(corpo.data.memoria === '' ? null : corpo.data.memoria, projeto_id, n)
    const episodio = listar_episodios(banco, projeto_id, resolver_workspace()).find((e) => e.numero === n)
    res.json({ episodio })
  })

  app.delete('/api/projetos/:id/episodios/:n/concluir', (req, res) => {
    const projeto_id = req.params.id
    const n = exigir_episodio(projeto_id, req.params.n)
    if (contar_cenas(projeto_id, n + 1) > 0) {
      throw new ErroOperacional(
        `O episódio ${n + 1} já foi gerado; gere-o de novo a partir deste episódio para mudar este.`,
        `Gere o episódio ${n} de novo (apaga os seguintes) se quiser alterá-lo.`,
        409,
      )
    }
    banco.prepare('UPDATE episodios SET concluido_em = NULL WHERE projeto_id = ? AND numero = ?').run(projeto_id, n)
    res.json({ ok: true })
  })

  // episodio-concluido-e-continuacao 1.8 · D6: replaneja só os episódios depois do último com cenas.
  const esquema_replano = z.strictObject({ instrucao: z.string().trim().max(1000).optional() })
  app.post('/api/projetos/:id/plano/replanejar', (req, res) => {
    const projeto_id = req.params.id
    const corpo = esquema_replano.safeParse(req.body ?? {})
    if (!corpo.success) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: corpo.error.issues.map((i) => `${i.path.join('.') || 'corpo'}: ${i.message}`) })
      return
    }
    exigir_projeto(banco, projeto_id)
    if (projeto_tem_documento(banco, projeto_id)) {
      throw new ErroOperacional('O plano é fixo porque o projeto segue um documento.', 'Só projetos sem documento podem replanejar os episódios.', 409)
    }
    if (!plano_aprovado(banco, projeto_id)) {
      throw new ErroOperacional('O plano de episódios ainda não foi aprovado.', 'Aprove o plano antes de replanejar.', 409)
    }
    const k = (banco.prepare('SELECT COALESCE(MAX(episodio), 0) AS k FROM cenas WHERE projeto_id = ?').get(projeto_id) as { k: number }).k
    if (k === 0) {
      throw new ErroOperacional('Nenhum episódio foi gerado ainda.', 'Use "Gerar o plano de novo".', 409)
    }
    const aberto = banco
      .prepare('SELECT e.numero FROM episodios e WHERE e.projeto_id = ? AND e.concluido_em IS NULL AND EXISTS (SELECT 1 FROM cenas c WHERE c.projeto_id = e.projeto_id AND c.episodio = e.numero) ORDER BY e.numero LIMIT 1')
      .get(projeto_id) as { numero: number } | undefined
    if (aberto) {
      throw new ErroOperacional(`Conclua o episódio ${aberto.numero} antes de replanejar.`, 'Exporte o vídeo final e conclua o episódio na etapa Roteiro.', 409)
    }
    const ativo = banco
      .prepare("SELECT 1 AS x FROM jobs WHERE referencia LIKE ? AND status IN ('pendente', 'executando') LIMIT 1")
      .get(`enredo:${projeto_id}:%`)
    if (ativo) {
      throw new ErroOperacional('O roteiro ainda está sendo gerado.', 'Aguarde o fim do trabalho em andamento.', 409)
    }
    const instrucao = corpo.data.instrucao
    const job = executor.enfileirar({
      nome: 'replanejar_plano',
      prioridade: 'interativo',
      projeto_id,
      referencia: `enredo:${projeto_id}:replanejar`,
      parametros: { projeto_id, ...(instrucao ? { instrucao } : {}) },
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  app.post('/api/projetos/:id/gerar-enredo/episodio/:n', (req, res) => {
    const projeto_id = req.params.id
    exigir_projeto(banco, projeto_id)
    const n = Number(req.params.n)
    const numeros = (banco.prepare('SELECT numero FROM episodios WHERE projeto_id = ?').all(projeto_id) as Array<{ numero: number }>).map((l) => l.numero)
    if (numeros.length === 0) {
      throw new ErroOperacional('O projeto ainda não tem plano de episódios.', 'Gere o enredo primeiro (etapa Roteiro).', 422)
    }
    if (!Number.isInteger(n) || !numeros.includes(n)) {
      throw new ErroOperacional(`O episódio ${req.params.n} não existe neste projeto.`, `Escolha um dos episódios do projeto (${numeros.sort((a, b) => a - b).join(', ')}).`, 404)
    }
    if (!plano_aprovado(banco, projeto_id)) {
      throw new ErroOperacional('O plano de episódios ainda não foi aprovado.', 'Aprove o plano antes de gerar os episódios.', 409)
    }
    if (n > 1) {
      // episodio-concluido-e-continuacao 1.4 · D3: a ordem vale pela conclusão do anterior.
      const anterior = banco.prepare('SELECT concluido_em FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, n - 1) as { concluido_em: number | null } | undefined
      if (!anterior || anterior.concluido_em === null) {
        throw new ErroOperacional(`Conclua o episódio ${n - 1} antes de gerar o episódio ${n}.`, `Exporte o vídeo final do episódio ${n - 1} e conclua-o na etapa Roteiro.`, 409)
      }
    }
    // pacote-publicacao · 3.2 · D4: sem pacote aprovado nada é apagado.
    exigir_pacote_aprovado(banco, projeto_id, n)
    // Recomeçar de N: cenas, conclusão e memória dos episódios N em diante saem, `num_cenas` acompanha o que sobrou.
    banco.exec('BEGIN')
    try {
      banco.prepare('DELETE FROM cenas WHERE projeto_id = ? AND episodio >= ?').run(projeto_id, n)
      banco.prepare('UPDATE episodios SET concluido_em = NULL, memoria = NULL WHERE projeto_id = ? AND numero >= ?').run(projeto_id, n)
      banco
        .prepare('UPDATE projetos SET num_cenas = (SELECT COUNT(*) FROM cenas WHERE projeto_id = ?), atualizado_em = ? WHERE id = ?')
        .run(projeto_id, Date.now(), projeto_id)
      banco.exec('COMMIT')
    } catch (erro) {
      banco.exec('ROLLBACK')
      throw erro
    }
    const job = enfileirar_episodio(executor, projeto_id, n)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })
}
