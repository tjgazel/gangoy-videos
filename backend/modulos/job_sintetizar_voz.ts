// F3 · T-3.3 · Job sintetizar_voz (spec voz-tts — 'Síntese de voz por cena'):
// sintetiza a fala de UMA cena e grava em projetos/<alias>/cena_<ordem>/audio.wav
// no workspace (mesma pasta do PNG da F2, padrão de caminho da fila).
// executor-jobs: o ciclo de vida (executando → concluído/erro/interrompido) é do
// `executar_como_job`; aqui fica só o manipulador `sintetizar_voz`.
// Texto da cena: `texto_fala` (F3); linha pré-F3 (NULL) cai na `descricao` (spec).
// Voz: `resolver_voz` (F3 T-1) — modo do projeto + personagens + falante da cena.
// O motor (Kokoro-TTS) é a ponte injetável de `servico_tts`; mensagens de falha
// já vêm prontas em pt-BR (ERRO_AUSENTE/SUGESTAO_AUSENTE) e são propagadas.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from './ciclo_job'
import { ErroOperacional } from './erros'
import { obter_projeto } from './projetos'
import { listar_personagens } from './personagens'
import { listar_cenas } from './enredo'
import { resolver_voz, separar_provedor } from './voz'
import { sintetizar, pesos_padrao, tts_real, type FuncaoSintetizar } from './servico_tts'
import { MODELO_POR_PROVEDOR, registrar_consumo_voz } from './consumo_voz'
import { pasta_cena } from '../caminhos'
import { gravar_atomico } from './gravacao_atomica'
import { erro_de_permissao } from './permissoes'
import { audio_exigido } from './montagem'
import { assinatura_voz, texto_falado } from './assinatura_cena'

// executor-jobs · D-5 · Dependências do manipulador (o workspace vai nos parâmetros do job,
// porque o usuário pode trocá-lo entre enfileirar e executar).
export interface DepsManipuladorVoz {
  banco: DatabaseSync
  pesos?: string
  funcao_sintetizar?: FuncaoSintetizar
}

// Parâmetros gravados no job `sintetizar_voz`.
export interface ParametrosSintetizarVoz {
  projeto_id: string
  ordem: number
  workspace: string
}

// Falhas de entrada (padrão F0 C-8): mensagem + sugestao em pt-BR.
const ERRO_PROJETO = 'Projeto não encontrado.'
const SUGESTAO_PROJETO = 'Verifique o ID do projeto e tente de novo.'
const ERRO_CENA = 'Cena não encontrada neste projeto.'
const SUGESTAO_CENA = 'Verifique o número da cena (ordem) dentro do projeto.'
// Último recuso: `sintetizar` nunca devolve null na falha (tem defaults),
// mas o tipo é `string | null` — o fallback satisfaz o `ErroOperacional`.
const ERRO_PADRAO = 'Falha ao sintetizar a voz.'
const SUGESTAO_PADRAO = 'Confira o Kokoro-TTS no painel Ferramentas e tente de novo.'

function ler_parametros(parametros: unknown): ParametrosSintetizarVoz {
  const dados = parametros as Partial<ParametrosSintetizarVoz> | null
  if (
    !dados ||
    typeof dados.projeto_id !== 'string' ||
    typeof dados.workspace !== 'string' ||
    typeof dados.ordem !== 'number'
  ) {
    throw new ErroOperacional('O job de voz não trouxe os dados da cena.', SUGESTAO_CENA)
  }
  return dados as ParametrosSintetizarVoz
}

// executor-jobs · D-5/D-9 · Manipulador `sintetizar_voz` (uma cena por job).
// Etapas: "Sintetizando fala" (10) → "Gravando áudio" (90). O abort mata o processo do Kokoro.
export function criar_manipulador_sintetizar_voz(deps: DepsManipuladorVoz): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { banco } = deps
    const { projeto_id, ordem, workspace } = ler_parametros(parametros)

    // Projeto ou cena ausente → falha orientando (ordem fora do enredo do projeto).
    const projeto = obter_projeto(banco, projeto_id)
    if (!projeto) throw new ErroOperacional(ERRO_PROJETO, SUGESTAO_PROJETO)
    const cena = listar_cenas(banco, projeto_id).find((c) => c.ordem === ordem)
    if (!cena) throw new ErroOperacional(ERRO_CENA, SUGESTAO_CENA)

    // Texto: falas da cena (F3); linhas pré-F3 (texto_fala NULL) usam a descricao.
    const texto = texto_falado(cena)

    // Cena sem fala (só visual): sai em silêncio — conclui sem TTS e sem gravar áudio (não é erro).
    if (!audio_exigido(cena)) {
      reportar(100, 'Cena sem fala')
      return
    }

    // Voz: modo do projeto + personagens + falante da cena (resolver_voz não lança).
    const personagens = listar_personagens(banco, projeto_id)
    const voz = resolver_voz(
      { modo_voz: projeto.modo_voz, voz_narrador: projeto.voz_narrador },
      personagens.map((p) => ({ nome: p.nome, voz: p.voz })),
      { falante: cena.falante },
    )

    // Saída: projetos/<alias>/cena_<ordem>/audio.wav (o diretório precisa existir antes).
    const saida = path.join(pasta_cena(workspace, projeto.alias, ordem), 'audio.wav')
    mkdirSync(path.dirname(saida), { recursive: true })

    reportar(10, 'Sintetizando fala')
    // D1: o Kokoro grava audio.tmp.wav na pasta da cena e o Node renomeia para audio.wav;
    // falha ou abort apagam o .tmp e preservam o audio.wav anterior.
    await gravar_atomico(saida, async (caminho_tmp) => {
      const resultado = await sintetizar(
        { texto, voz, saida: caminho_tmp, pesos: deps.pesos ?? pesos_padrao() },
        deps.funcao_sintetizar ?? tts_real,
        signal,
      )
      if (!resultado.ok) {
        // D4: "PermissionError" do Python vira o erro de permissão padronizado.
        throw erro_de_permissao(`${resultado.erro ?? ''} ${resultado.sugestao ?? ''}`) ??
          new ErroOperacional(resultado.erro ?? ERRO_PADRAO, resultado.sugestao ?? SUGESTAO_PADRAO)
      }
    }, signal)
    reportar(90, 'Gravando áudio')
    // episodio-editavel 1.3: grava a assinatura das entradas exatas (texto e voz) só no sucesso.
    if (signal.aborted) return
    banco
      .prepare('UPDATE cenas SET assinatura_voz = ?, voz_audio = ? WHERE projeto_id = ? AND ordem = ?')
      .run(assinatura_voz(texto, voz), voz, projeto_id, ordem)
    // voz-provedores · 1.8 · Só no sucesso: uma linha no ledger com o provedor da voz
    // resolvida, o modelo do adaptador e os caracteres falados (Kokoro a 0 crédito).
    const { provedor } = separar_provedor(voz)
    registrar_consumo_voz(banco, {
      projeto_id,
      ordem,
      provedor,
      modelo: MODELO_POR_PROVEDOR[provedor],
      caracteres: texto.length,
      creditos: provedor === 'eleven' ? texto.length : 0,
    })
  }
}
