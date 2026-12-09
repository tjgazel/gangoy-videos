// vozes-gratis · 4.2 · Estado e ações da aba "Clonar" do CriarVoz: envia um áudio de 5 a 30 s; só com a
// confirmação de autorização.
import { useState } from 'react'
import { clonar_voz, type VozLocalApi } from '@/api'
import type { FaixaVoz, GeneroVoz } from './campos_genero_faixa'
import { mensagem_de } from './use_desenhar_voz'

export interface ClonarVozOpcoes {
  genero_inicial?: GeneroVoz | null
  faixa_inicial?: FaixaVoz | null
  on_salva: (voz: VozLocalApi) => void
  on_fechar: () => void
}

export function use_clonar_voz(o: ClonarVozOpcoes) {
  const [nome, set_nome] = useState('')
  const [arquivo, set_arquivo] = useState<File | null>(null)
  const [transcricao, set_transcricao] = useState('')
  const [genero, set_genero] = useState<GeneroVoz | null>(o.genero_inicial ?? null)
  const [faixa, set_faixa] = useState<FaixaVoz | null>(o.faixa_inicial ?? 'adulto')
  const [autorizado, set_autorizado] = useState(false)
  const [ocupado, set_ocupado] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  const pode_enviar = !ocupado && autorizado && nome.trim() !== '' && !!arquivo

  async function enviar(): Promise<void> {
    if (!pode_enviar || !arquivo) return
    set_ocupado(true)
    set_erro(null)
    try {
      const voz = await clonar_voz(arquivo, {
        nome: nome.trim(),
        autorizacao: true,
        transcricao: transcricao.trim() || undefined,
        genero,
        faixa_etaria: faixa,
      })
      o.on_salva(voz)
      o.on_fechar()
    } catch (e: unknown) {
      set_erro(mensagem_de(e, 'Não foi possível clonar a voz.'))
    } finally {
      set_ocupado(false)
    }
  }

  return {
    nome, set_nome, arquivo, set_arquivo, transcricao, set_transcricao, genero, set_genero, faixa, set_faixa,
    autorizado, set_autorizado, ocupado, erro, pode_enviar, enviar,
  }
}

export type ClonarVoz = ReturnType<typeof use_clonar_voz>
