// narracao-primeiro · 5.3 · Composição única do episódio (D5): trilhas `cenas`, `narracao` e `legenda`.
// Props `{ linha_do_tempo, urls }`: cada lado (Player no renderer, render na API) resolve as URLs da mídia.
import { AbsoluteFill, Audio, Sequence, type CalculateMetadataFunction } from 'remotion'
import {
  ALTURA_LINHA_DO_TEMPO,
  FPS_LINHA_DO_TEMPO,
  LARGURA_LINHA_DO_TEMPO,
  type ItemCena,
  type ItemLegenda,
  type ItemNarracao,
  type LinhaDoTempo,
} from '../compartilhado/contratos/linha_do_tempo'
import { duracao_em_quadros } from './calculos'
import { LegendaPalavras } from './legenda_palavras'
import { VisualCena } from './visual_cena'

export type PropsEpisodio = {
  linha_do_tempo: LinhaDoTempo
  // arquivo (caminho relativo da linha do tempo) → URL servida
  urls: Record<string, string>
}

export const FPS = FPS_LINHA_DO_TEMPO
export const LARGURA = LARGURA_LINHA_DO_TEMPO
export const ALTURA = ALTURA_LINHA_DO_TEMPO

// Linha do tempo vazia (1 s) para o `defaultProps` do Studio/bundle; os usos reais mandam a sua.
export const LINHA_DO_TEMPO_PADRAO: LinhaDoTempo = {
  versao: 1,
  fps: FPS,
  largura: LARGURA,
  altura: ALTURA,
  duracao_s: 1,
  estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
  trilhas: [],
}

export function metadados_episodio(linha: LinhaDoTempo) {
  return { durationInFrames: duracao_em_quadros(linha), fps: linha.fps, width: linha.largura, height: linha.altura }
}

export const calcular_metadados: CalculateMetadataFunction<PropsEpisodio> = ({ props }) =>
  metadados_episodio(props.linha_do_tempo)

function itens<T>(linha: LinhaDoTempo, tipo: 'cenas' | 'narracao' | 'legenda'): T[] {
  return linha.trilhas.filter((t) => t.tipo === tipo).flatMap((t) => t.itens as unknown as T[])
}

export const Episodio = ({ linha_do_tempo: linha, urls }: PropsEpisodio) => {
  const cenas = itens<ItemCena>(linha, 'cenas')
  const falas = itens<ItemNarracao>(linha, 'narracao')
  const blocos = itens<ItemLegenda>(linha, 'legenda')
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {cenas.map((c) => {
        const de = Math.round(c.inicio_s * linha.fps)
        const duracao = Math.max(1, Math.round(c.fim_s * linha.fps) - de)
        return (
          <Sequence key={c.id} from={de} durationInFrames={duracao} layout="none" name={`Cena ${c.cena_id}`}>
            <VisualCena cena={c} urls={urls} duracao_quadros={duracao} />
          </Sequence>
        )
      })}
      {falas.map((f) => {
        const de = Math.round(f.inicio_s * linha.fps)
        const duracao = Math.max(1, Math.round(f.fim_s * linha.fps) - de)
        return (
          <Sequence key={f.id} from={de} durationInFrames={duracao} layout="none" name={`Fala ${f.cena_id}`}>
            <Audio src={urls[f.arquivo] ?? ''} volume={f.volume} />
          </Sequence>
        )
      })}
      <LegendaPalavras blocos={blocos} estilo={linha.estilo_legenda} />
    </AbsoluteFill>
  )
}
