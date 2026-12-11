// projetos-e-cast · 3.4 · Cast sincronizado só por adição, com voz por gênero (D-5, D-6).
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_enredo, listar_cenas } from '../../../backend/roteiro/enredo'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import { canal_semente } from '../../apoio/canal_semente'
import { banco_temporario, chat_fake, projeto_de_teste, semear_vozes, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

function por_nome(projeto_id: string, nome: string) {
  return listar_personagens(tmp.banco, projeto_id).find((p) => p.nome === nome)
}

// O narrador masculino deixa `voxcpm/pf_dora` no rodízio feminino: estes testes cobrem o rodízio, não
// a exclusão da voz do narrador (essa fica em voz_round_robin e enredo_elenco). O banco de vozes
// (vozes_locais) recebe três vozes desenhadas, salvo quando o teste pede o banco vazio.
function projeto_narrador_masculino(banco: BancoTemporario['banco'], com_vozes = true): string {
  const id = projeto_de_teste(banco)
  if (com_vozes) {
    semear_vozes(banco, [
      { id: 'pf_dora', genero: 'feminino' },
      { id: 'pf_ana', genero: 'feminino' },
      { id: 'pm_alex', genero: 'masculino' },
    ])
  }
  banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/pm_alex', id)
  return id
}
describe('enredo_cast', () => {
  it('semente "Ana" sem visual recebe visual, gênero e voz; mantém origem e seed', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    const antes = criar_personagem(tmp.banco, id, { nome: 'Ana', descricao_visual: '' })
    const chat = chat_fake([{ falante: 'Ana' }], [{ nome: 'Ana', descricao_visual: 'mulher ruiva', genero: 'feminino' }])
    await gerar_enredo(tmp.banco, id, chat)
    const ana = por_nome(id, 'Ana')!
    expect(ana.descricao_visual).toBe('mulher ruiva')
    expect(ana.genero).toBe('feminino')
    expect(ana.voz).toBe('voxcpm/pf_dora')
    expect(ana.origem).toBe('usuario')
    expect(ana.seed).toBe(antes.seed)
    expect(ana.id).toBe(antes.id)
  })

  it('personagem novo "Rui" masculino nasce com origem modelo e voz masculina', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    const chat = chat_fake([{ falante: 'Rui' }], [{ nome: 'Rui', descricao_visual: 'homem de barba', genero: 'masculino' }])
    await gerar_enredo(tmp.banco, id, chat)
    const rui = por_nome(id, 'Rui')!
    expect(rui.origem).toBe('modelo')
    // A única voz masculina é a do narrador (pm_alex): Rui fica sem voz, sem fallback.
    expect(rui.voz).toBeNull()
    expect(rui.genero).toBe('masculino')
    expect(rui.descricao_visual).toBe('homem de barba')
  })

  it('personagem novo "Rui" recebe a outra voz masculina, nunca a do narrador', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    semear_vozes(tmp.banco, [{ id: 'pm_beto', genero: 'masculino' }])
    const chat = chat_fake([{ falante: 'Rui' }], [{ nome: 'Rui', descricao_visual: 'homem de barba', genero: 'masculino' }])
    await gerar_enredo(tmp.banco, id, chat)
    expect(por_nome(id, 'Rui')!.voz).toBe('voxcpm/pm_beto')
  })

  it('re-geração não sobrescreve o visual de quem já foi descrito', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{}], [{ nome: 'Ana', descricao_visual: 'primeiro', genero: 'feminino' }]))
    await gerar_enredo(tmp.banco, id, chat_fake([{}], [{ nome: 'ana', descricao_visual: 'segundo', genero: 'masculino' }]))
    const todos = listar_personagens(tmp.banco, id)
    expect(todos).toHaveLength(1)
    expect(todos[0].descricao_visual).toBe('primeiro')
    expect(todos[0].genero).toBe('feminino')
  })

  it('falante "Zé" fora da lista vira personagem sem visual', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    await gerar_enredo(tmp.banco, id, chat_fake([{ falante: 'Zé' }, { falante: 'narrador' }]))
    const ze = por_nome(id, 'Zé')!
    expect(ze.origem).toBe('modelo')
    expect(ze.descricao_visual).toBe('')
    expect(ze.genero).toBeNull()
    expect(por_nome(id, 'narrador')).toBeUndefined()
    expect(listar_cenas(tmp.banco, id)[0].falante).toBe('Zé')
  })

  it('falante com outra caixa usa o nome do cast', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    criar_personagem(tmp.banco, id, { nome: 'Ana', descricao_visual: 'x' })
    await gerar_enredo(tmp.banco, id, chat_fake([{ falante: ' ana ' }]))
    expect(listar_cenas(tmp.banco, id)[0].falante).toBe('Ana')
    expect(listar_personagens(tmp.banco, id)).toHaveLength(1)
  })

  it('banco de vozes vazio: personagens novos ficam sem voz', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco, false)
    const chat = chat_fake([{ falante: 'Rui' }], [{ nome: 'Rui', descricao_visual: 'homem', genero: 'masculino' }])
    await gerar_enredo(tmp.banco, id, chat)
    expect(por_nome(id, 'Rui')!.voz).toBeNull()
  })

  it('rodízio: dois personagens femininos novos recebem vozes diferentes', async () => {
    tmp = banco_temporario()
    const id = projeto_narrador_masculino(tmp.banco)
    const chat = chat_fake([{}], [
      { nome: 'Lia', descricao_visual: 'a', genero: 'feminino' },
      { nome: 'Bia', descricao_visual: 'b', genero: 'feminino' },
    ])
    await gerar_enredo(tmp.banco, id, chat)
    expect(por_nome(id, 'Lia')!.voz).toBe('voxcpm/pf_dora')
    expect(por_nome(id, 'Bia')!.voz).toBe('voxcpm/pf_ana')
  })
  // vozes-ampliadas · 3.2 · D7: o elenco só usa as vozes do idioma do canal (ou sem idioma).
  it('canal en: a voz nova vem só do conjunto en, nunca do pt', async () => {
    tmp = banco_temporario()
    const canal_en = canal_semente(tmp.banco, 'Canal en')
    tmp.banco.prepare("UPDATE canais SET idioma = 'en' WHERE id = ?").run(canal_en)
    const id = projeto_de_teste(tmp.banco, 5, canal_en)
    semear_vozes(tmp.banco, [
      { id: 'pm_pt', genero: 'masculino', idioma: 'pt' },
      { id: 'pm_en', genero: 'masculino', idioma: 'en' },
    ])
    const chat = chat_fake([{ falante: 'Rui' }], [{ nome: 'Rui', descricao_visual: 'homem', genero: 'masculino' }])
    await gerar_enredo(tmp.banco, id, chat)
    expect(por_nome(id, 'Rui')!.voz).toBe('voxcpm/pm_en')
  })

  // vozes-ampliadas · 3.2 · D8: sem voz livre, a menos usada (a lista de uso vai com repetições).
  it('sem voz livre, o personagem novo recebe a menos usada', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = NULL WHERE id = ?').run(id)
    semear_vozes(tmp.banco, [{ id: 'pm_a', genero: 'masculino' }, { id: 'pm_b', genero: 'masculino' }])
    for (const [nome, voz] of [['A', 'pm_a'], ['B', 'pm_a'], ['C', 'pm_b']]) {
      const f = criar_personagem(tmp.banco, id, { nome, descricao_visual: 'x', genero: 'masculino' })
      tmp.banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?').run(`voxcpm/${voz}`, f.id)
    }
    const chat = chat_fake([{ falante: 'Rui' }], [{ nome: 'Rui', descricao_visual: 'homem', genero: 'masculino' }])
    await gerar_enredo(tmp.banco, id, chat)
    expect(por_nome(id, 'Rui')!.voz).toBe('voxcpm/pm_b')
  })
})
