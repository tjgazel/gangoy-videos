// frontend-react · 4.7 · Sistema, parte 1: tela Sistema, painel de ferramentas e tabela de GPUs
// (porte de testes/ui/sistema, sistema_progresso, painel_ferramentas_gravacao e painel_ferramentas_versao).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  obter_recursos: vi.fn(),
  obter_ferramentas: vi.fn(),
  acao_ferramenta: vi.fn(),
  obter_workspace: vi.fn(),
  mover_workspace: vi.fn(),
  abrir_workspace: vi.fn(),
  listar_placas: vi.fn(),
  obter_gpus_comfyui: vi.fn(),
  definir_gpus_comfyui: vi.fn(),
  obter_gpu_voz: vi.fn(),
  definir_gpu_voz: vi.fn(),
  listar_vozes_locais: vi.fn(),
  obter_vozes_padrao: vi.fn(),
  restaurar_vozes_padrao: vi.fn(),
  excluir_voz_local: vi.fn(),
  listar_modelos_ollama: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import Sistema from '@/telas/sistema'
import { PainelFerramentas } from '@/componentes/sistema/painel_ferramentas'
import { estado_inicial_recursos, useRecursosStore } from '@/stores/recursos'
import { estado_inicial_fila, reiniciar_fila, useFilaStore } from '@/stores/fila'
import { EventSourceFalso } from '../../apoio/event_source_falso'

const gpu = (nome: string, extra = {}) => ({
  nome,
  vram_total_gb: 24,
  vram_livre_gb: 20,
  classes: { llm: 'grande', imagem: 'alta', movimento: '4k' },
  ...extra,
})
const perfil = {
  gpus: [gpu('RTX 4090')],
  cpu: { nome: 'Ryzen 9', nucleos: 16 },
  ram: { total_gb: 64, livre_gb: 32 },
}

function ferramenta(nome: string, extra: Record<string, unknown> = {}) {
  return { nome, rotulo: nome, estado: 'ok', mensagem: 'ok', versao: '1', torch_cuda: null, ...extra }
}

const SUGESTAO = 'Em um PowerShell como administrador, rode: `icacls "D:/app" /setintegritylevel "(OI)(CI)M"`'

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  api.obter_ferramentas.mockResolvedValue({ ferramentas: [] })
  api.obter_workspace.mockResolvedValue({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })
  api.listar_placas.mockResolvedValue([])
  api.obter_gpus_comfyui.mockResolvedValue({ gpus_comfyui: ['0'], gpus_comfyui_fixa: false })
  api.obter_gpu_voz.mockResolvedValue({ gpus: [], gpu_voz: 'auto', gpus_comfyui: ['0'] })
  api.listar_vozes_locais.mockResolvedValue([])
  api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: null })
  api.listar_modelos_ollama.mockResolvedValue({ modelos: [], escolhido: null, escolhido_instalado: false, sugerido: null, vram_total_gb: null })
  useRecursosStore.setState(estado_inicial_recursos)
  reiniciar_fila()
  // A fila tem o próprio teste: aqui só as listas que a tela lê.
  useFilaStore.setState({
    jobs: [
      { id: 'a', status: 'pendente' }, { id: 'b', status: 'pendente' }, { id: 'c', status: 'executando' },
    ] as never,
    carregar: async () => {},
    conectar: () => {},
  })
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
  useFilaStore.setState(estado_inicial_fila)
  // Fumaça: nada de title=/data-testid= como texto visível.
  expect(document.body.textContent ?? '').not.toMatch(/title=|data-testid=/)
})

describe('sistema', () => {
  it('sistema mostra recursos sem textos de dev', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    render(<Sistema />)

    await screen.findByText('RTX 4090')
    const texto = document.body.textContent ?? ''
    expect(texto).toContain('Ryzen 9')
    expect(texto).toContain('64 GB')
    expect(texto).not.toContain('critério C-1')
    expect(texto).not.toContain('npm run dev')
    expect(screen.getByTestId('tabela-gpus').tagName).toBe('TABLE')
    // A pasta de trabalho mudou para a página Configurações.
    expect(screen.queryByTestId('secao-workspace')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('chip-status').length).toBeGreaterThan(0)
    expect(within(screen.getByTestId('cartao-fila')).getByText('2')).toBeInTheDocument()
  })

  it('Tabela de GPUs renderiza com uma linha por GPU', async () => {
    api.obter_recursos.mockResolvedValue({ ...perfil, gpus: [gpu('RTX 4090'), gpu('RTX 3060', { vram_total_gb: 12 })] })
    render(<Sistema />)

    const tabela = await screen.findByTestId('tabela-gpus')
    expect(tabela.tagName).toBe('TABLE')
    expect(screen.getAllByTestId(/^gpu-linha-/)).toHaveLength(2)
    expect(within(screen.getByTestId('gpu-linha-1')).getByText('RTX 3060')).toBeInTheDocument()
    expect(within(screen.getByTestId('gpu-linha-1')).getByText('12 GB')).toBeInTheDocument()
  })

  it('sem GPU mostra o aviso e o resumo de CPU e RAM', async () => {
    api.obter_recursos.mockResolvedValue({ ...perfil, gpus: [] })
    render(<Sistema />)

    expect(await screen.findByTestId('sem-gpu')).toBeInTheDocument()
    expect(screen.queryByTestId('tabela-gpus')).not.toBeInTheDocument()
    expect(screen.getByTestId('cpu-ram')).toHaveTextContent('Ryzen 9 (16 núcleos)')
  })

  it('sistema mostra erro com "Tentar de novo" quando os recursos falham', async () => {
    api.obter_recursos.mockRejectedValueOnce(new Error('fora do ar'))
    render(<Sistema />)

    expect(await screen.findByTestId('estado-tela')).toBeInTheDocument()
    expect(document.body.textContent).toContain('Abra o app pelo atalho ou reinicie-o')

    api.obter_recursos.mockResolvedValue(perfil)
    await userEvent.click(within(screen.getByTestId('estado-tela')).getByRole('button'))

    await waitFor(() => expect(screen.queryByTestId('estado-tela')).not.toBeInTheDocument())
    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('RTX 4090')).toBeInTheDocument()
  })

  // vozes-padrao · 4.11 · GPU no cartão da ferramenta e vozes pelo cartão do VoxCPM2.
  it('GPU da voz e do ComfyUI ficam dentro dos cartões, sem seções soltas', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm'), ferramenta('comfyui')] })
    render(<Sistema />)

    await screen.findByTestId('ferramenta-voxcpm')
    expect(screen.getAllByTestId('seletor-gpu-voz')).toHaveLength(1)
    expect(screen.getAllByTestId('placas-comfyui')).toHaveLength(1)
    expect(within(screen.getByTestId('ferramenta-voxcpm')).getByTestId('seletor-gpu-voz')).toBeInTheDocument()
    expect(within(screen.getByTestId('ferramenta-comfyui')).getByTestId('placas-comfyui')).toBeInTheDocument()
  })

  // kits-e-motores · 4.2 · Placas na tela Sistema (cenário "Desligar uma placa", com a API falsa).
  it('Desligar uma placa: envia ["0"] e a linha da placa 1 mostra o ComfyUI parado', async () => {
    const placa = (indice: string, extra = {}) => ({
      indice, nome: `GPU ${indice}`, vram_total_gb: 24, comfyui: true, porta: 8188 + Number(indice), estado: 'ativo',
      tempo_medio_ms: { render_imagem: null, render_movimento: null }, ...extra,
    })
    api.obter_recursos.mockResolvedValue(perfil)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('comfyui')] })
    api.obter_gpus_comfyui.mockResolvedValue({ gpus_comfyui: ['0', '1'], gpus_comfyui_fixa: false })
    api.listar_placas.mockResolvedValue([placa('0'), placa('1')])
    api.definir_gpus_comfyui.mockImplementation(async () => {
      api.listar_placas.mockResolvedValue([placa('0'), placa('1', { comfyui: false, porta: null, estado: 'parado' })])
    })
    render(<Sistema />)

    const linha = await screen.findByTestId('placa-1')
    expect(linha).toHaveTextContent('ativo')
    await userEvent.click(within(linha).getByRole('switch'))

    await waitFor(() => expect(api.definir_gpus_comfyui).toHaveBeenCalledWith(['0']))
    await waitFor(() => expect(screen.getByTestId('placa-1')).toHaveTextContent('parado'))
    expect(api.listar_placas).toHaveBeenCalledTimes(2)
  })

  it('a tela Sistema não mostra a seção Modelos', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    render(<Sistema />)
    await screen.findByText('RTX 4090')
    expect(screen.queryByTestId('secao-modelos')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain('ComfyUI: modelos e estilos')
  })

  it('VoxCPM2 pronto mostra "Criar voz" e "Gerenciar vozes"; ausente, não', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm')] })
    const { unmount } = render(<Sistema />)

    const cartao = await screen.findByTestId('ferramenta-voxcpm')
    expect(within(cartao).getByTestId('btn-criar-voz-sistema')).toBeInTheDocument()
    expect(within(cartao).getByTestId('btn-gerenciar-vozes')).toBeInTheDocument()

    await userEvent.click(within(cartao).getByTestId('btn-criar-voz-sistema'))
    expect(await screen.findByTestId('modal-criar-voz')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('btn-fechar-criar-voz'))
    await waitFor(() => expect(screen.queryByTestId('modal-criar-voz')).not.toBeInTheDocument())

    await userEvent.click(within(cartao).getByTestId('btn-gerenciar-vozes'))
    expect(await screen.findByTestId('modal-gerenciar-vozes')).toBeInTheDocument()
    unmount()

    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm', { estado: 'ausente' })] })
    render(<Sistema />)
    await screen.findByTestId('ferramenta-voxcpm')
    expect(screen.queryByTestId('btn-criar-voz-sistema')).not.toBeInTheDocument()
    expect(screen.queryByTestId('btn-gerenciar-vozes')).not.toBeInTheDocument()
  })

  it('a tela traz o painel de ferramentas', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    render(<Sistema />)
    expect(await screen.findByTestId('tela-ferramentas')).toBeInTheDocument()
  })
})

describe('painel de ferramentas · progresso pela fila', () => {
  const comfy = { ...ferramenta('comfyui'), rotulo: 'ComfyUI', estado: 'ausente', mensagem: 'Não instalado.', versao: null }

  it("instalar assina ouvir('ferramenta_progresso') e desinscreve ao terminar, sem EventSource novo", async () => {
    const desinscrever = vi.fn()
    const assinantes: Array<(quadro: unknown) => void> = []
    const tipos: string[] = []
    useFilaStore.setState({
      ouvir: (tipo: string, fn: (q: unknown) => void) => { tipos.push(tipo); assinantes.push(fn); return desinscrever },
    })
    EventSourceFalso.reiniciar()
    vi.stubGlobal('EventSource', EventSourceFalso)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [comfy] })
    let terminar: (v: unknown) => void = () => {}
    api.acao_ferramenta.mockReturnValue(new Promise((r) => (terminar = r)))
    render(<PainelFerramentas />)

    await userEvent.click(await screen.findByTestId('acao-instalar'))
    expect(tipos).toEqual(['ferramenta_progresso'])

    assinantes[0]({ nome: 'comfyui', fase: 'baixando', bytes: 1048576, total: 2097152 })
    await waitFor(() => expect(screen.getByTestId('rotulo-progresso')).toHaveTextContent('1,0 MB de 2,0 MB'))
    expect(screen.getByTestId('barra-progresso')).toBeInTheDocument()

    expect(desinscrever).not.toHaveBeenCalled()
    terminar({ ferramenta: { ...comfy, estado: 'ok' }, gravacao: { estado: 'ok', mensagem: 'ok' } })
    await waitFor(() => expect(desinscrever).toHaveBeenCalledTimes(1))
    expect(EventSourceFalso.instancias).toHaveLength(0)
    vi.unstubAllGlobals()
  })
})

describe('painel de ferramentas · gravação no workspace', () => {
  it('falhou_mostra_um_alerta', async () => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg'), ferramenta('python')],
      gravacao: { estado: 'falhou', mensagem: 'Sem permissão de gravação.', sugestao: SUGESTAO },
    })
    render(<PainelFerramentas />)

    const alertas = await screen.findAllByTestId('alerta-gravacao')
    expect(alertas).toHaveLength(1)
    expect(alertas[0]).toHaveTextContent('Sem permissão de gravação.')
    expect(alertas[0]).toHaveTextContent('administrador')
    expect(alertas[0].querySelector('.mono')?.textContent).toBe('icacls "D:/app" /setintegritylevel "(OI)(CI)M"')
    expect(screen.queryByTestId('acao-ajustar-permissoes')).not.toBeInTheDocument()
    expect(screen.queryByTestId('gravacao-ferramenta')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain('Ajustar permissões')
    expect(document.body.textContent).not.toContain('Gravação no workspace')
  })

  it.each(['ok', 'nao_aplicavel'])('ok_sem_alerta (%s)', async (estado) => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg')],
      gravacao: { estado, mensagem: 'Gravação liberada.' },
    })
    render(<PainelFerramentas />)
    await screen.findByTestId('ferramenta-ffmpeg')
    expect(screen.queryByTestId('alerta-gravacao')).not.toBeInTheDocument()
    expect(screen.queryByTestId('gravacao-ferramenta')).not.toBeInTheDocument()
  })

  it('verificar atualiza o alerta com a gravacao devolvida', async () => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg')],
      gravacao: { estado: 'ok', mensagem: 'ok' },
    })
    api.acao_ferramenta.mockResolvedValue({
      ferramenta: ferramenta('ffmpeg'),
      gravacao: { estado: 'falhou', mensagem: 'Sem permissão.', sugestao: SUGESTAO },
    })
    render(<PainelFerramentas />)
    await userEvent.click(await screen.findByTestId('acao-verificar'))
    expect(await screen.findByTestId('alerta-gravacao')).toHaveTextContent('Sem permissão.')
  })
})

describe('painel de ferramentas · instalar x atualizar', () => {
  it('ok sem versao_disponivel: nem Instalar nem Atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('ffmpeg')] })
    render(<PainelFerramentas />)
    await screen.findByTestId('acao-verificar')
    expect(screen.queryByTestId('acao-instalar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('acao-atualizar')).not.toBeInTheDocument()
  })

  it('ok com versao_disponivel: "Atualizar para X" e dispara a ação atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('ffmpeg', { versao_disponivel: '9.1' })] })
    api.acao_ferramenta.mockResolvedValue({ ferramenta: ferramenta('ffmpeg'), gravacao: { estado: 'ok', mensagem: 'ok' } })
    render(<PainelFerramentas />)
    const botao = await screen.findByTestId('acao-atualizar')
    expect(botao).toHaveTextContent('Atualizar para 9.1')
    expect(screen.queryByTestId('acao-instalar')).not.toBeInTheDocument()
    await userEvent.click(botao)
    await waitFor(() => expect(screen.queryByTestId('acao-atualizar')).not.toBeInTheDocument())
    expect(api.acao_ferramenta).toHaveBeenCalledWith('ffmpeg', 'atualizar')
  })

  it('ausente: "Instalar" e sem Atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('comfyui', { estado: 'ausente', versao: null })] })
    render(<PainelFerramentas />)
    expect(await screen.findByTestId('acao-instalar')).toHaveTextContent('Instalar')
    expect(screen.queryByTestId('acao-atualizar')).not.toBeInTheDocument()
  })
})
