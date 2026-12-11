// vozes-padrao · 1.2 · Semear e restaurar as vozes padrão (spec voz-local-voxcpm "Vozes padrão":
// Primeira inicialização, Apagada não volta sozinha, Chave nova numa versão futura, Restaurar e
// Aviso único; design D1 e D3). Banco em tmpdir, sem VoxCPM2.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { obter_config } from '../../../backend/nucleo/banco'
import { criar_vozes_locais, CHAVE_AVISO_VOZES_PADRAO, CHAVE_VOZES_PADRAO_SEMEADAS, type VozesLocais } from '../../../backend/voz/vozes_locais'
import { VOZES_PADRAO, type VozPadrao } from '../../../compartilhado/contratos/vozes_padrao'

let tmp: BancoTemporario
let vozes: VozesLocais

// As 14 desenhadas da primeira versão (só regra de semear/restaurar; a lista real é testada em vozes_padrao_lista).
const CHAVES_14 = ['crianca_m1', 'crianca_m2', 'crianca_f1', 'crianca_f2', 'adulto_m1', 'adulto_m2', 'adulto_f1', 'adulto_f2',
  'idoso_m1', 'idoso_m2', 'idoso_f1', 'idoso_f2', 'narrador_m', 'narrador_f']
const LISTA_14: readonly VozPadrao[] = VOZES_PADRAO.filter((v) => CHAVES_14.includes(v.chave))

const criar = (lista: readonly VozPadrao[] = LISTA_14) =>
  criar_vozes_locais({
    banco: tmp.banco,
    workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-padrao-')),
    ffprobe: async () => 10,
    ffmpeg: async () => {},
    agora: () => 1_700_000_000_000,
    vozes_padrao: lista,
  })

beforeEach(() => {
  tmp = banco_temporario()
  vozes = criar()
})
afterEach(() => tmp.fechar())

describe('vozes padrão', () => {
  it('a primeira inicialização cadastra as 14 da lista injetada, marcadas como padrão, e deixa o aviso pendente', () => {
    expect(vozes.aviso_padrao()).toBe(null)
    expect(vozes.semear_padrao()).toHaveLength(14)
    const lista = vozes.listar()
    expect(lista.map((v) => v.id)).toEqual(LISTA_14.map((v) => `padrao-${v.chave}`))
    const narradora = vozes.obter('padrao-narrador_f')!
    expect(narradora).toMatchObject({ voz_id: 'voxcpm/padrao-narrador_f', tipo: 'desenhada', padrao: true, genero: 'feminino', faixa_etaria: 'adulto' })
    expect(narradora.semente).toBe(LISTA_14.find((v) => v.chave === 'narrador_f')!.semente)
    expect(vozes.aviso_padrao()).toBe('pendente')
    expect(JSON.parse(obter_config(tmp.banco, CHAVE_VOZES_PADRAO_SEMEADAS)!)).toHaveLength(14)
  })

  it('uma voz padrão apagada não volta sozinha, e as outras não duplicam', () => {
    vozes.semear_padrao()
    vozes.excluir('padrao-idoso_m2')
    expect(criar().semear_padrao()).toEqual([])
    const ids = vozes.listar().map((v) => v.id)
    expect(ids).toHaveLength(13)
    expect(ids).not.toContain('padrao-idoso_m2')
  })

  it('uma chave nova numa versão futura é a única cadastrada', () => {
    criar(LISTA_14.slice(0, 13)).semear_padrao()
    expect(vozes.listar()).toHaveLength(13)
    expect(criar().semear_padrao().map((v) => v.id)).toEqual(['padrao-narrador_f'])
    expect(vozes.listar()).toHaveLength(14)
  })

  it('restaurar recria só as que faltam, com o mesmo id, descrição e semente', () => {
    vozes.semear_padrao()
    const antes = vozes.obter('padrao-crianca_f1')!
    vozes.excluir('padrao-crianca_f1')
    vozes.excluir('padrao-adulto_m2')
    expect(vozes.faltam_padrao()).toBe(2)
    expect(vozes.restaurar_padrao().map((v) => v.id).sort()).toEqual(['padrao-adulto_m2', 'padrao-crianca_f1'])
    const depois = vozes.obter('padrao-crianca_f1')!
    expect([depois.descricao, depois.semente]).toEqual([antes.descricao, antes.semente])
    expect(vozes.listar()).toHaveLength(14)
    expect(vozes.restaurar_padrao()).toEqual([])
    expect(vozes.faltam_padrao()).toBe(0)
  })

  it('o aviso fechado não volta', () => {
    vozes.semear_padrao()
    vozes.marcar_aviso_padrao_visto()
    expect(vozes.aviso_padrao()).toBe('visto')
    criar(LISTA_14.slice(0, 13))
    vozes.semear_padrao()
    expect(vozes.aviso_padrao()).toBe('visto')
  })

  it('voz criada pelo usuário não é padrão e vem depois das padrão', () => {
    vozes.semear_padrao()
    vozes.criar_desenhada({ nome: 'Aaa minha', descricao: 'Voz qualquer de teste', semente: 5 })
    const lista = vozes.listar()
    expect(lista[14]).toMatchObject({ nome: 'Aaa minha', padrao: false })
  })

  // renomear-voz · 1.1 · Restaurar nunca falha por nome ocupado: usa "<nome> (padrão)", "(padrão 2)"...
  it('restaurar uma padrão cujo nome foi ocupado usa "<nome> (padrão)" e mantém o id', () => {
    vozes.semear_padrao()
    vozes.excluir('padrao-narrador_m')
    vozes.criar_desenhada({ nome: 'Narrador', descricao: 'minha voz de narrador', semente: 3 })
    const restauradas = vozes.restaurar_padrao()
    expect(restauradas.map((v) => [v.id, v.nome])).toEqual([['padrao-narrador_m', 'Narrador (padrão)']])
    vozes.excluir('padrao-narrador_m')
    vozes.criar_desenhada({ nome: 'narrador (PADRÃO)', descricao: 'outra', semente: 4 })
    expect(vozes.restaurar_padrao().map((v) => v.nome)).toEqual(['Narrador (padrão 2)'])
  })
})

// vozes-ampliadas · 2.2 (D6) · Clonada padrão: a amostra do pacote é copiada para o workspace.
describe('vozes padrão clonadas', () => {
  const clonada = (chave: string, idioma: 'pt' | 'en' = 'en'): VozPadrao => ({ chave, nome: `Voz ${chave}`, tipo: 'clonada', idioma, papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 7 })
  const desenhada: VozPadrao = { chave: 'adulto_f1', nome: 'Mulher', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 1, descricao: 'Uma brasileira' }
  let pacote: string
  let workspace: string
  const colocar = (chave: string, conteudo = `audio-${chave}`) => {
    mkdirSync(path.join(pacote, 'amostras'), { recursive: true })
    const wav = path.join(pacote, 'amostras', `${chave}.wav`)
    writeFileSync(wav, conteudo)
    const atual = existsSync(path.join(pacote, 'fontes.json')) ? JSON.parse(readFileSync(path.join(pacote, 'fontes.json'), 'utf8')) : {}
    atual[chave] = { fonte: 'Kokoro-82M', licenca: 'Apache-2.0', link: 'https://huggingface.co/hexgrad/Kokoro-82M', voz_origem: `af_${chave}`, transcricao: `Texto de ${chave}.`, sha256: createHash('sha256').update(conteudo).digest('hex') }
    writeFileSync(path.join(pacote, 'fontes.json'), JSON.stringify(atual))
  }
  const com = (lista: readonly VozPadrao[]) => criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, agora: () => 1_700_000_000_000, vozes_padrao: lista, dir_vozes_padrao: pacote })

  beforeEach(() => {
    pacote = mkdtempSync(path.join(tmpdir(), 'gangoy-pacote-'))
    workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-ws-'))
  })

  it('semear copia a amostra e cadastra a clonada com transcrição, fonte, licença e link', () => {
    colocar('en_a')
    const v = com([clonada('en_a')])
    expect(v.semear_padrao().map((x) => x.id)).toEqual(['padrao-en_a'])
    const voz = v.obter('padrao-en_a')!
    expect(voz).toMatchObject({ tipo: 'clonada', padrao: true, idioma: 'en', transcricao_referencia: 'Texto de en_a.', fonte: 'Kokoro-82M', licenca: 'Apache-2.0', link_fonte: 'https://huggingface.co/hexgrad/Kokoro-82M', descricao: null, semente: 7 })
    expect(voz.autorizacao_em).toBe(1_700_000_000_000)
    expect(voz.arquivo_referencia).toBe(path.join(workspace, 'vozes', 'padrao-en_a.wav'))
    expect(readFileSync(voz.arquivo_referencia!, 'utf8')).toBe('audio-en_a')
  })

  it('amostra ausente: não cadastra nem marca como semeada; na próxima inicialização entra', () => {
    colocar('en_a')
    const avisos: string[] = []
    const lista = [desenhada, clonada('en_a'), clonada('en_b')]
    const v = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, vozes_padrao: lista, dir_vozes_padrao: pacote, avisar: (m) => avisos.push(m) })
    expect(v.semear_padrao().map((x) => x.id).sort()).toEqual(['padrao-adulto_f1', 'padrao-en_a'])
    expect(v.obter('padrao-en_b')).toBe(null)
    expect(JSON.parse(obter_config(tmp.banco, CHAVE_VOZES_PADRAO_SEMEADAS)!).sort()).toEqual(['adulto_f1', 'en_a'])
    expect(avisos.join(' ')).toContain('en_b')
    colocar('en_b')
    expect(v.semear_padrao().map((x) => x.id)).toEqual(['padrao-en_b'])
  })

  it('pacote sem a pasta ou com ficha inválida não derruba a semeadura das desenhadas', () => {
    const v = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, vozes_padrao: [desenhada, clonada('en_a')], dir_vozes_padrao: path.join(pacote, 'nao-existe'), avisar: () => {} })
    expect(v.semear_padrao().map((x) => x.id)).toEqual(['padrao-adulto_f1'])
    expect(v.obter('padrao-en_a')).toBe(null)
  })

  it('workspace que já tinha as 14: só as novas entram, a apagada não volta e o aviso fechado volta a pendente', () => {
    colocar('en_a')
    const antigas = Array.from({ length: 3 }, (_, i) => ({ ...desenhada, chave: `d${i}`, nome: `D${i}` }))
    const v1 = com(antigas)
    v1.semear_padrao()
    v1.excluir('padrao-d1')
    v1.marcar_aviso_padrao_visto()
    expect(com([...antigas, clonada('en_a')]).semear_padrao().map((x) => x.id)).toEqual(['padrao-en_a'])
    expect(v1.obter('padrao-d1')).toBe(null)
    expect(obter_config(tmp.banco, CHAVE_AVISO_VOZES_PADRAO)).toBe('pendente')
  })

  it('aviso fechado não volta quando nada é cadastrado', () => {
    colocar('en_a')
    const v = com([clonada('en_a')])
    v.semear_padrao()
    v.marcar_aviso_padrao_visto()
    expect(v.semear_padrao()).toEqual([])
    expect(v.aviso_padrao()).toBe('visto')
  })

  it('restaurar recria desenhada e clonada, com o áudio de volta no workspace, sem duplicar', () => {
    colocar('en_a')
    const v = com([desenhada, clonada('en_a')])
    v.semear_padrao()
    const wav = v.obter('padrao-en_a')!.arquivo_referencia!
    v.excluir('padrao-en_a')
    v.excluir('padrao-adulto_f1')
    expect(existsSync(wav)).toBe(false)
    expect(v.faltam_padrao()).toBe(2)
    expect(v.restaurar_padrao().map((x) => x.id).sort()).toEqual(['padrao-adulto_f1', 'padrao-en_a'])
    expect(readFileSync(wav, 'utf8')).toBe('audio-en_a')
    expect(v.obter('padrao-en_a')).toMatchObject({ tipo: 'clonada', fonte: 'Kokoro-82M' })
    expect(v.restaurar_padrao()).toEqual([])
    expect(v.listar()).toHaveLength(2)
    rmSync(pacote, { recursive: true, force: true })
  })

  it('restaurar com a amostra ausente não cadastra a clonada', () => {
    const v = com([clonada('en_a')])
    expect(v.restaurar_padrao()).toEqual([])
    expect(v.faltam_padrao()).toBe(1)
  })
})
