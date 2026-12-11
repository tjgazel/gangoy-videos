// Campos editáveis do card: nome, ficha bilíngue e (só para personagem) gênero, faixa etária e voz.
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { Personagem, UsoVoz, Voz } from '@/api'
import { vozes_em_uso } from '@/componentes/voz/ordem_vozes'
import { Input } from '@/components/ui/input'
import { CampoBilingue, type DirecaoTraducao } from '@/componentes/comum/campo_bilingue'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { SeletorVoz } from '@/componentes/voz/seletor_voz'
import { useProjetoAtualStore } from '@/stores/projeto_atual'
import type { ValoresPersonagem } from './tipos'

const GENEROS = [
  { valor: 'feminino', titulo: 'Feminino' },
  { valor: 'masculino', titulo: 'Masculino' },
]
const FAIXAS = [
  { valor: 'crianca', titulo: 'Criança' },
  { valor: 'adulto', titulo: 'Adulto' },
  { valor: 'idoso', titulo: 'Idoso' },
]

export interface CamposPersonagemProps {
  personagem: Personagem
  valores: ValoresPersonagem
  vozes: Voz[]
  uso?: UsoVoz[]
  eh_personagem: boolean
  salvando: boolean
  traduzindo: boolean
  on_mudar: <K extends keyof ValoresPersonagem>(campo: K, valor: ValoresPersonagem[K]) => void
  on_traduzir: (direcao: DirecaoTraducao) => void
}

export function CamposPersonagem(p: CamposPersonagemProps) {
  const { personagem: pers, valores: v } = p
  const { personagens, voz_narrador, idioma, projeto_id } = useProjetoAtualStore(
    useShallow((s) => ({ personagens: s.personagens, voz_narrador: s.projeto?.voz_narrador, idioma: s.projeto?.canal_idioma, projeto_id: s.projeto?.id })),
  )
  // voz-exclusiva-personagem · 5.3 · Vozes dos outros personagens e do narrador ficam desativadas no seletor.
  const em_uso = useMemo(() => vozes_em_uso(personagens, voz_narrador, pers.id), [personagens, voz_narrador, pers.id])

  return (
    <>
      <CampoFormulario rotulo="Nome" id={`${pers.id}-nome`} className="mb-4">
        <Input
          value={v.nome} disabled={p.salvando} data-testid="personagem-nome"
          onChange={(e) => p.on_mudar('nome', e.target.value)}
        />
      </CampoFormulario>
      <CampoBilingue
        rotulo="Ficha"
        pt={v.descricao} en={v.descricao_en}
        pt_salvo={pers.descricao_visual} en_salvo={pers.descricao_visual_en ?? null}
        desatualizada={pers.traducao_desatualizada ?? false}
        traduzindo={p.traduzindo} max={400}
        data_testid_base={`personagem-${pers.id}-visual`}
        on_change_pt={(t) => p.on_mudar('descricao', t)}
        on_change_en={(t) => p.on_mudar('descricao_en', t)}
        on_traduzir={p.on_traduzir}
      />
      {p.eh_personagem && (
        <div className="flex flex-wrap gap-3">
          <CampoSelecao
            id={`${pers.id}-genero`} rotulo="Gênero" valor={v.genero} opcoes={GENEROS} opcao_vazia="Não definido"
            className="min-w-40" disabled={p.salvando} data-testid="personagem-genero"
            on_change={(g) => p.on_mudar('genero', g as ValoresPersonagem['genero'])}
          />
          <CampoSelecao
            id={`${pers.id}-faixa`} rotulo="Faixa etária" valor={v.faixa} opcoes={FAIXAS}
            className="min-w-40" disabled={p.salvando} data-testid="personagem-faixa"
            on_change={(f) => f && p.on_mudar('faixa', f as ValoresPersonagem['faixa'])}
          />
          <SeletorVoz
            valor={v.voz} items={p.vozes} label="Voz" genero={v.genero} idioma={idioma} projeto_id={projeto_id}
            dono={{ chave: pers.id, nome: pers.nome }} uso={p.uso} em_uso={em_uso}
            disabled={p.salvando || p.vozes.length === 0} className="min-w-40 flex-1"
            data-testid="personagem-voz" on_change={(voz) => p.on_mudar('voz', voz)}
          />
        </div>
      )}
    </>
  )
}
