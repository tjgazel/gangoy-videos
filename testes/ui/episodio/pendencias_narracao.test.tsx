// narracao-primeiro · 7.2 · Estúdio sem linha do tempo: pendências da narração e aviso de desatualizada.
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const lt = vi.hoisted(() => ({
  obter_linha_do_tempo: vi.fn(),
  montar_linha_do_tempo: vi.fn(),
  ajustar_linha_do_tempo: vi.fn(),
  transcrever_falas: vi.fn(),
}))
vi.mock('@/api_linha_do_tempo', () => lt)

import { EventSourceFalso } from '../../apoio/event_source_falso'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import { AvisoDesatualizada, PendenciasNarracao } from '@/componentes/episodio/estudio/pendencias_narracao'
import { pendencias_de_voz, use_linha_do_tempo } from '@/componentes/episodio/estudio/use_linha_do_tempo'

const linha = {
  versao: 1, fps: 30, largura: 1920, altura: 1080, duracao_s: 4,
  estilo_legenda: { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#f5b700', posicao: 'baixo', max_palavras: 4 },
  trilhas: [],
}
const resposta = (desatualizada: boolean) => ({ linha_do_tempo: linha, ajustes: { cortes: [] }, desatualizada, pendencias: [] })

// Harness: o que a tela do Estúdio faz com o hook.
function Harness({ cenas_sem_voz = [] as number[], tem_audio = true }) {
  const l = use_linha_do_tempo('p1', 1)
  const pendencias = [...pendencias_de_voz(cenas_sem_voz), ...l.pendencias_montagem]
  return (
    <div>
      {l.carregando ? <p>carregando</p> : l.dados === null ? (
        <PendenciasNarracao
          pendencias={pendencias} ocupado={l.ocupado} pode_transcrever={tem_audio} erro={l.erro}
          on_montar={() => void l.montar()} on_transcrever={() => void l.transcrever()}
        />
      ) : l.dados.desatualizada ? (
        <AvisoDesatualizada ocupado={l.ocupado} on_remontar={() => void l.montar()} />
      ) : <p data-testid="montada">montada</p>}
    </div>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  lt.transcrever_falas.mockResolvedValue({ jobs: [] })
})

describe('pendencias_de_voz', () => {
  it('cria uma pendência em português por cena sem voz', () => {
    expect(pendencias_de_voz([2])).toEqual([{ cena_id: '', numero: 2, motivo: 'Cena 2: falta a voz (gere o áudio da fala).' }])
  })
})

describe('Estúdio sem linha do tempo', () => {
  it('com a cena 2 sem voz, "Montar linha do tempo" fica desabilitado e a lista cita a cena 2', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(null)
    render(<Harness cenas_sem_voz={[2]} />)
    const botao = await screen.findByRole('button', { name: 'Montar linha do tempo' })
    expect(botao).toBeDisabled()
    expect(screen.getByTestId('pendencias-narracao')).toHaveTextContent('Cena 2: falta a voz')
  })

  it('sem pendências, "Montar linha do tempo" chama o POST e mostra a linha montada', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(null)
    lt.montar_linha_do_tempo.mockResolvedValue(resposta(false))
    render(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Montar linha do tempo' }))
    expect(lt.montar_linha_do_tempo).toHaveBeenCalledWith('p1', 1)
    expect(await screen.findByTestId('montada')).toBeInTheDocument()
  })

  it('"Transcrever falas" chama a rota de transcrição do projeto', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(null)
    render(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Transcrever falas' }))
    await waitFor(() => expect(lt.transcrever_falas).toHaveBeenCalledWith('p1'))
  })

  it('o 422 da montagem lista as cenas pendentes e a sugestão', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(null)
    const erro = Object.assign(new Error('Há cenas pendentes.'), {
      sugestao: 'Transcreva as falas.', problemas: [{ campo: 'cena_3', mensagem: 'Cena 3: falta o tempo das palavras.' }],
    })
    lt.montar_linha_do_tempo.mockRejectedValue(erro)
    render(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Montar linha do tempo' }))
    expect(await screen.findByTestId('pendencias-narracao')).toHaveTextContent('Cena 3: falta o tempo das palavras.')
    expect(screen.getByText('Há cenas pendentes.')).toBeInTheDocument()
  })
})

describe('Linha do tempo desatualizada', () => {
  it('mostra o aviso e "Remontar linha do tempo" chama o POST', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(resposta(true))
    lt.montar_linha_do_tempo.mockResolvedValue(resposta(false))
    render(<Harness />)
    expect(await screen.findByTestId('aviso-linha-desatualizada')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remontar linha do tempo' }))
    expect(lt.montar_linha_do_tempo).toHaveBeenCalledWith('p1', 1)
    expect(await screen.findByTestId('montada')).toBeInTheDocument()
  })
})

function HarnessVersao() {
  const l = use_linha_do_tempo('p1', 1)
  return (
    <div>
      <p data-testid="versao">{l.versao}</p>
      <p data-testid="estado">{l.dados === null ? 'sem' : l.dados.desatualizada ? 'desatualizada' : 'montada'}</p>
      <button onClick={() => void l.montar()}>montar</button>
      <button onClick={() => void l.transcrever()}>transcrever</button>
      <button onClick={() => void l.ajustar({ cortes: [] } as never)}>ajustar</button>
      <p data-testid="pend">{l.pendencias_montagem.length}</p>
    </div>
  )
}

function job(nome: string, referencia: string, status: string) {
  return { job: { id: `${nome}-1`, nome, gpu: null, prioridade: 'batch', status, mensagem: null, sugestao: null, referencia } }
}

describe('Reação a jobs do episódio (achados 1 e 12)', () => {
  beforeEach(() => {
    reiniciar_fila()
    EventSourceFalso.reiniciar()
    vi.stubGlobal('EventSource', EventSourceFalso)
    useFilaStore.getState().conectar()
  })

  it('recarrega a linha do tempo quando um job de voz do projeto termina', async () => {
    lt.obter_linha_do_tempo.mockResolvedValueOnce(resposta(false)).mockResolvedValue(resposta(true))
    render(<HarnessVersao />)
    expect(await screen.findByTestId('estado')).toHaveTextContent('montada')
    act(() => EventSourceFalso.instancias[0].emitir('job_atualizado', job('sintetizar_voz', 'voz:p1:cena_2', 'executando')))
    expect(lt.obter_linha_do_tempo).toHaveBeenCalledTimes(1)
    act(() => EventSourceFalso.instancias[0].emitir('job_atualizado', job('sintetizar_voz', 'voz:p1:cena_2', 'concluido')))
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('desatualizada'))
    expect(lt.obter_linha_do_tempo).toHaveBeenCalledTimes(2)
    // Job de outro projeto ou repetição do mesmo status não recarrega.
    act(() => EventSourceFalso.instancias[0].emitir('job_atualizado', job('sintetizar_voz', 'voz:outro:cena_2', 'concluido')))
    act(() => EventSourceFalso.instancias[0].emitir('job_atualizado', job('sintetizar_voz', 'voz:p1:cena_2', 'concluido')))
    expect(lt.obter_linha_do_tempo).toHaveBeenCalledTimes(2)
  })

  it('transcrever limpa as pendências da montagem recusada', async () => {
    lt.obter_linha_do_tempo.mockResolvedValue(null)
    lt.montar_linha_do_tempo.mockRejectedValue(Object.assign(new Error('x'), { problemas: [{ campo: 'cena_3', mensagem: 'falta' }] }))
    render(<HarnessVersao />)
    await userEvent.click(await screen.findByRole('button', { name: 'montar' }))
    await waitFor(() => expect(screen.getByTestId('pend')).toHaveTextContent('1'))
    await userEvent.click(screen.getByRole('button', { name: 'transcrever' }))
    await waitFor(() => expect(screen.getByTestId('pend')).toHaveTextContent('0'))
  })

  it('a versão das URLs não muda no PATCH, só quando um job de mídia termina', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(1000)
      lt.obter_linha_do_tempo.mockResolvedValue(resposta(false))
      lt.ajustar_linha_do_tempo.mockResolvedValue(resposta(false))
      render(<HarnessVersao />)
      await screen.findByText('montada')
      const v0 = screen.getByTestId('versao').textContent
      vi.setSystemTime(2000)
      await userEvent.click(screen.getByRole('button', { name: 'ajustar' }))
      await waitFor(() => expect(lt.ajustar_linha_do_tempo).toHaveBeenCalled())
      expect(screen.getByTestId('versao').textContent).toBe(v0)
      act(() => EventSourceFalso.instancias[0].emitir('job_atualizado', job('sintetizar_voz', 'voz:p1:cena_1', 'concluido')))
      await waitFor(() => expect(screen.getByTestId('versao').textContent).not.toBe(v0))
    } finally {
      vi.useRealTimers()
    }
  })
})
