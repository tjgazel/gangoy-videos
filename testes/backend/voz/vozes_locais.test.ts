// vozes-gratis · 2.2 · Vozes próprias do VoxCPM2 no banco (spec voz-local-voxcpm: "Vozes próprias"
// e "Autorização e exclusão"; design D3). Sem VoxCPM2, rede nem banco real: banco em tmpdir,
// ffprobe e ffmpeg falsos e injetados.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { ExecutarFfmpeg, FuncaoSondar } from '../../../backend/nucleo/executar_ffmpeg'
import { criar_vozes_locais, vozes_do_elenco, type VozesLocais } from '../../../backend/voz/vozes_locais'

let tmp: BancoTemporario
let workspace: string
let origem: string
let duracao: number | null
let chamadas_ffmpeg: string[][]
let vozes: VozesLocais

// ffmpeg falso: grava um arquivo no destino (último argumento) e guarda os argumentos.
const ffmpeg_falso: ExecutarFfmpeg = async (args) => {
  chamadas_ffmpeg.push(args)
  writeFileSync(args[args.length - 1]!, 'RIFF-falso')
}
const ffprobe_falso: FuncaoSondar = async () => duracao

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-vozes-'))
  origem = path.join(workspace, 'enviado.mp3')
  writeFileSync(origem, 'audio-falso')
  duracao = 12
  chamadas_ffmpeg = []
  let n = 0
  vozes = criar_vozes_locais({
    banco: tmp.banco,
    workspace,
    ffprobe: ffprobe_falso,
    ffmpeg: ffmpeg_falso,
    agora: () => 1_700_000_000_000,
    gerar_id: () => `v${++n}`,
  })
})

afterEach(() => {
  tmp.fechar()
  rmSync(workspace, { recursive: true, force: true })
})

const total = () => (tmp.banco.prepare('SELECT COUNT(*) AS n FROM vozes_locais').get() as { n: number }).n

async function erro_de(promessa: Promise<unknown>): Promise<ErroOperacional> {
  try {
    await promessa
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroOperacional)
    return erro as ErroOperacional
  }
  throw new Error('era esperado um erro')
}

const dados_clone = (extra: Record<string, unknown> = {}) => ({
  nome: 'Vovó Lia',
  arquivo_origem: origem,
  transcricao: 'Era uma vez.',
  genero: 'feminino' as const,
  faixa_etaria: 'idoso' as const,
  autorizacao: true,
  ...extra,
})

describe('vozes próprias do VoxCPM2', () => {
  it('cria uma voz desenhada com descrição, semente, gênero e faixa etária', () => {
    const voz = vozes.criar_desenhada({
      nome: 'Narrador grave',
      descricao: 'voz masculina grave e calma',
      semente: 42,
      genero: 'masculino',
      faixa_etaria: 'adulto',
    })
    expect(voz).toMatchObject({
      id: 'v1',
      voz_id: 'voxcpm/v1',
      tipo: 'desenhada',
      nome: 'Narrador grave',
      descricao: 'voz masculina grave e calma',
      semente: 42,
      genero: 'masculino',
      faixa_etaria: 'adulto',
      arquivo_referencia: null,
      criada_em: 1_700_000_000_000,
    })
    expect(vozes.listar().map((v) => v.voz_id)).toEqual(['voxcpm/v1'])
    expect(vozes.obter('v1')?.semente).toBe(42)
  })

  it('recusa a voz desenhada sem descrição ou com semente inválida', () => {
    expect(() => vozes.criar_desenhada({ nome: 'X', descricao: '  ', semente: 1 })).toThrow(ErroOperacional)
    expect(() => vozes.criar_desenhada({ nome: 'X', descricao: 'voz', semente: 1.5 })).toThrow(/semente/i)
    expect(total()).toBe(0)
  })

  it('recusa clonar sem a confirmação de autorização e não salva nada', async () => {
    const erro = await erro_de(vozes.clonar(dados_clone({ autorizacao: false })))
    expect(erro.status).toBe(400)
    expect(erro.mensagem).toContain('Tenho autorização para usar esta voz')
    expect(total()).toBe(0)
    expect(chamadas_ffmpeg).toHaveLength(0)
  })

  it.each([2, 45])('recusa referência de %i s com o limite de 5 a 30 segundos', async (segundos) => {
    duracao = segundos
    const erro = await erro_de(vozes.clonar(dados_clone()))
    expect(erro.status).toBe(400)
    expect(erro.mensagem).toMatch(/5 a 30 segundos/)
    expect(total()).toBe(0)
    expect(chamadas_ffmpeg).toHaveLength(0)
  })

  it('recusa referência cuja duração o ffprobe não mede', async () => {
    duracao = null
    const erro = await erro_de(vozes.clonar(dados_clone()))
    expect(erro.status).toBe(400)
    expect(total()).toBe(0)
  })

  it('converte a referência para <workspace>/vozes/<id>.wav em WAV mono de 24 kHz', async () => {
    const voz = await vozes.clonar(dados_clone())
    const destino = path.join(workspace, 'vozes', 'v1.wav')
    expect(chamadas_ffmpeg).toHaveLength(1)
    const args = chamadas_ffmpeg[0]!
    expect(args).toContain(origem)
    expect(args[args.indexOf('-ac') + 1]).toBe('1')
    expect(args[args.indexOf('-ar') + 1]).toBe('24000')
    expect(args[args.length - 1]).toBe(destino)
    expect(existsSync(destino)).toBe(true)
    expect(voz).toMatchObject({
      voz_id: 'voxcpm/v1',
      tipo: 'clonada',
      arquivo_referencia: destino,
      transcricao_referencia: 'Era uma vez.',
      autorizacao_em: 1_700_000_000_000,
      descricao: null,
      semente: null,
    })
  })

  it('recusa excluir uma voz em uso e cita o projeto', () => {
    vozes.criar_desenhada({ nome: 'Narrador', descricao: 'voz calma', semente: 7 })
    const projeto = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/v1', projeto)
    const titulo = (tmp.banco.prepare('SELECT titulo FROM projetos WHERE id = ?').get(projeto) as { titulo: string }).titulo

    let erro: unknown
    try {
      vozes.excluir('v1')
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toContain(titulo)
    expect((erro as ErroOperacional).status).toBe(409)
    expect(total()).toBe(1)
  })

  // apagar-serie · 2.1 (D8) · usos com canal, série e onde.
  it('usos da voz: canal, série e onde (narrador e personagem), e 409 citando canal › série', () => {
    vozes.criar_desenhada({ nome: 'Ana', descricao: 'voz jovem', semente: 3 })
    const projeto = projeto_de_teste(tmp.banco)
    const { titulo, canal } = tmp.banco
      .prepare('SELECT p.titulo AS titulo, c.nome AS canal FROM projetos p JOIN canais c ON c.id = p.canal_id WHERE p.id = ?')
      .get(projeto) as { titulo: string; canal: string }
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/v1', projeto)
    tmp.banco
      .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em, voz) VALUES ('p1', ?, 'Ana', 'x', 's', 0, 'voxcpm/v1')")
      .run(projeto)
    expect(vozes.usos('voxcpm/v1')).toEqual([
      { canal, serie: titulo, onde: 'narrador' },
      { canal, serie: titulo, onde: 'personagem Ana' },
    ])
    expect(vozes.usos('voxcpm/outra')).toEqual([])
    let erro: unknown
    try { vozes.excluir('v1') } catch (e) { erro = e }
    expect((erro as ErroOperacional).mensagem).toContain(`${canal} › ${titulo}`)
    expect((erro as ErroOperacional).sugestao).toContain('Troque a voz')
    expect((erro as ErroOperacional).extras).toEqual({ usos: vozes.usos('voxcpm/v1') })
  })

  it('recusa excluir a voz de um personagem e cita o projeto e o personagem', () => {
    vozes.criar_desenhada({ nome: 'Ana', descricao: 'voz jovem', semente: 3 })
    const projeto = projeto_de_teste(tmp.banco)
    tmp.banco
      .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em, voz) VALUES ('p1', ?, 'Ana', 'x', 's', 0, 'voxcpm/v1')")
      .run(projeto)
    const titulo = (tmp.banco.prepare('SELECT titulo FROM projetos WHERE id = ?').get(projeto) as { titulo: string }).titulo
    expect(() => vozes.excluir('v1')).toThrow(new RegExp(`${titulo}.*Ana`))
    expect(total()).toBe(1)
  })

  it('exclui a voz fora de uso, com a linha e o arquivo de referência', async () => {
    await vozes.clonar(dados_clone())
    const destino = path.join(workspace, 'vozes', 'v1.wav')
    expect(existsSync(destino)).toBe(true)
    vozes.excluir('v1')
    expect(total()).toBe(0)
    expect(existsSync(destino)).toBe(false)
  })

  it('excluir uma voz inexistente dá 404', () => {
    let erro: unknown
    try {
      vozes.excluir('nao-existe')
    } catch (e) {
      erro = e
    }
    expect((erro as ErroOperacional).status).toBe(404)
  })
})

// renomear-voz · 1.1 · Nome único de voz (sem diferenciar maiúsculas, acentos de caixa nem espaços das pontas).
describe('nome único de voz', () => {
  it('recusa criar uma voz desenhada com nome já usado e mantém uma só', () => {
    vozes.criar_desenhada({ nome: 'Bruxa má', descricao: 'voz rouca', semente: 1 })
    let erro: unknown
    try {
      vozes.criar_desenhada({ nome: ' bruxa MÁ ', descricao: 'outra voz', semente: 2 })
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).status).toBe(409)
    expect((erro as ErroOperacional).mensagem).toBe('Já existe uma voz chamada bruxa MÁ.')
    expect(vozes.listar().map((v) => v.nome)).toEqual(['Bruxa má'])
  })

  it('recusa clonar com nome já usado sem deixar arquivo de referência na pasta de vozes', async () => {
    await vozes.clonar(dados_clone())
    const pasta = path.join(workspace, 'vozes')
    const antes = readdirSync(pasta)
    const erro = await erro_de(vozes.clonar(dados_clone({ nome: 'VOVÓ LIA ' })))
    expect(erro.status).toBe(409)
    expect(erro.mensagem).toBe('Já existe uma voz chamada VOVÓ LIA.')
    expect(readdirSync(pasta)).toEqual(antes)
    expect(chamadas_ffmpeg).toHaveLength(1)
    expect(total()).toBe(1)
  })
})

// vozes-ampliadas · 2.1 · idioma e origem da voz (spec voz-local-voxcpm "Criar voz desenhada" e "Idioma da voz").
describe('idioma e origem da voz', () => {
  it('voz criada pelo usuário fica sem idioma e sem origem', async () => {
    const d = vozes.criar_desenhada({ nome: 'Minha', descricao: 'voz de teste', semente: 1 })
    expect(d).toMatchObject({ idioma: null, fonte: null, licenca: null, link_fonte: null })
    const c = await vozes.clonar({ nome: 'Clone', arquivo_origem: origem, autorizacao: true })
    expect(c).toMatchObject({ idioma: null, fonte: null, licenca: null, link_fonte: null })
    expect(vozes.obter(d.id)!.idioma).toBe(null)
  })

  it('desenhada padrão grava o idioma da lista; as 14 atuais ficam em pt', () => {
    const lista = [
      { chave: 'en_adulto_f1', nome: 'Woman', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 1, descricao: 'An American woman' },
      { chave: 'adulto_f1', nome: 'Mulher', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 2, descricao: 'Uma brasileira' },
    ] as const
    const v = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: ffprobe_falso, ffmpeg: ffmpeg_falso, vozes_padrao: lista })
    v.semear_padrao()
    expect(v.obter('padrao-en_adulto_f1')).toMatchObject({ idioma: 'en', fonte: null, licenca: null, link_fonte: null, padrao: true })
    expect(v.obter('padrao-adulto_f1')!.idioma).toBe('pt')
  })
})

// vozes-automaticas · 1.3 (D8) · Série dona da voz.
describe('voz da série', () => {
  // apagar-serie · 2.2 · Voz sem dono (a série foi apagada; a migração 007 faz o SET NULL): serve às séries do idioma.
  it('voz da série apagada serve a outra série do idioma e não a de outro idioma', () => {
    const a = projeto_de_teste(tmp.banco)
    const b = projeto_de_teste(tmp.banco)
    vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 2, projeto_id: a, idioma: 'pt' })
    tmp.banco.prepare('UPDATE vozes_locais SET projeto_id = NULL WHERE projeto_id = ?').run(a)
    expect(vozes_do_elenco(tmp.banco, 'pt', b).map((v) => v.id)).toEqual(['voxcpm/v1'])
    expect(vozes_do_elenco(tmp.banco, 'en', b)).toEqual([])
  })

  const ids = (idioma: 'pt' | 'en', projeto_id?: string) => vozes_do_elenco(tmp.banco, idioma, projeto_id).map((v) => v.id)

  it('voz da série fora das outras séries', () => {
    const a = projeto_de_teste(tmp.banco)
    const b = projeto_de_teste(tmp.banco)
    vozes.criar_desenhada({ nome: 'Geral', descricao: 'voz geral', semente: 1 })
    const da_a = vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 2, projeto_id: a, idioma: 'pt' })
    expect(da_a).toMatchObject({ projeto_id: a, idioma: 'pt', medidas: null })
    expect(ids('pt', a).sort()).toEqual(['voxcpm/v1', 'voxcpm/v2'])
    expect(ids('pt', b)).toEqual(['voxcpm/v1'])
    // sem série informada, só as vozes sem série (nunca vaza a voz de uma série)
    expect(ids('pt')).toEqual(['voxcpm/v1'])
  })

  it('o idioma continua filtrando dentro da série', () => {
    const a = projeto_de_teste(tmp.banco)
    vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 2, projeto_id: a, idioma: 'en' })
    expect(ids('pt', a)).toEqual([])
    expect(ids('en', a)).toEqual(['voxcpm/v1'])
  })

  it('catálogo informa a série dona', () => {
    const a = projeto_de_teste(tmp.banco)
    vozes.criar_desenhada({ nome: 'Geral', descricao: 'voz geral', semente: 1 })
    vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 2, projeto_id: a })
    vozes.semear_padrao()
    const lista = vozes.listar()
    expect(lista.find((v) => v.id === 'v2')!.projeto_id).toBe(a)
    expect(lista.filter((v) => v.id !== 'v2').every((v) => v.projeto_id === null)).toBe(true)
  })
})
