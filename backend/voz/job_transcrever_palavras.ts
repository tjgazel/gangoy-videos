// narracao-primeiro · 3.4 · D2 · Job `transcrever_palavras` (uma cena por job): transcreve o
// audio.wav JÁ existente com tempo por palavra e grava as palavras alinhadas ao roteiro, sem
// nova síntese. Roda na CPU (o agendador não dá GPU a este nome de job).
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_cena } from '../nucleo/caminhos'
import { obter_projeto } from '../projetos/projetos'
import { listar_cenas } from '../roteiro/enredo'
import { assinatura_voz, texto_falado } from '../midia/assinatura_cena'
import { colunas_palavras, idioma_do_projeto } from './palavras_cena'
import type { Transcritor } from './transcritor'

export interface DepsManipuladorPalavras {
  banco: DatabaseSync
  // Ausente = transcritor não instalado (o job falha orientando).
  transcritor?: Transcritor
}

export interface ParametrosTranscreverPalavras {
  projeto_id: string
  ordem: number
  workspace: string
}

const SUGESTAO_CENA = 'Verifique o número da cena (ordem) dentro do projeto.'

function ler_parametros(parametros: unknown): ParametrosTranscreverPalavras {
  const d = parametros as Partial<ParametrosTranscreverPalavras> | null
  if (!d || typeof d.projeto_id !== 'string' || typeof d.workspace !== 'string' || typeof d.ordem !== 'number') {
    throw new ErroOperacional('O job de palavras não trouxe os dados da cena.', SUGESTAO_CENA)
  }
  return d as ParametrosTranscreverPalavras
}

export function criar_manipulador_transcrever_palavras(deps: DepsManipuladorPalavras): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { banco } = deps
    const { projeto_id, ordem, workspace } = ler_parametros(parametros)

    const projeto = obter_projeto(banco, projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto e tente de novo.')
    const cena = listar_cenas(banco, projeto_id).find((c) => c.ordem === ordem)
    if (!cena) throw new ErroOperacional('Cena não encontrada neste projeto.', SUGESTAO_CENA)

    const wav = path.join(pasta_cena(workspace, projeto.alias, ordem), 'audio.wav')
    if (!existsSync(wav)) {
      throw new ErroOperacional(`A cena ${ordem} não tem áudio para transcrever.`, 'Sintetize a voz da cena primeiro.')
    }
    if (!deps.transcritor) {
      throw new ErroOperacional('O transcritor não está instalado.', 'Instale a voz local no painel Ferramentas e tente de novo.')
    }

    // Assinatura do áudio transcrito: a gravada na síntese; áudio antigo sem ela usa a voz gravada.
    const linha = banco.prepare('SELECT assinatura_voz, voz_audio FROM cenas WHERE projeto_id = ? AND ordem = ?')
      .get(projeto_id, ordem) as { assinatura_voz: string | null; voz_audio: string | null }
    const texto = texto_falado(cena)
    const assinatura = linha.assinatura_voz ?? (linha.voz_audio ? assinatura_voz(texto, linha.voz_audio) : null)
    if (!assinatura) {
      throw new ErroOperacional(`A cena ${ordem} não tem a voz da síntese registrada.`, 'Sintetize a voz da cena de novo.')
    }

    reportar(10, 'Transcrevendo a fala')
    const ouvido = await deps.transcritor.transcrever_palavras(wav, idioma_do_projeto(banco, projeto.canal_id), signal)
    if (signal.aborted) return
    if (ouvido.estado !== 'ok') {
      throw new ErroOperacional(
        ouvido.estado === 'erro' ? ouvido.mensagem : 'O transcritor não está instalado.',
        'Confira a voz local no painel Ferramentas e tente de novo.',
      )
    }

    reportar(90, 'Gravando as palavras')
    const c = colunas_palavras(texto, ouvido.palavras, assinatura)
    // `assinatura_voz` junto: áudio legado (coluna NULL) deixa de ficar pendente para sempre.
    banco.prepare('UPDATE cenas SET voz_palavras = ?, voz_palavras_assinatura = ?, assinatura_voz = ? WHERE projeto_id = ? AND ordem = ?')
      .run(c.voz_palavras, c.voz_palavras_assinatura, assinatura, projeto_id, ordem)
  }
}
