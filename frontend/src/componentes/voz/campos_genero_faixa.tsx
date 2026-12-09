// Gênero e faixa etária de uma voz (usados nas abas Desenhar e Clonar do CriarVoz).
import { CampoSelecao } from '@/componentes/comum/campo_selecao'

export type GeneroVoz = 'feminino' | 'masculino'
export type FaixaVoz = 'crianca' | 'adulto' | 'idoso'

const GENEROS = [
  { titulo: 'Feminino', valor: 'feminino' },
  { titulo: 'Masculino', valor: 'masculino' },
]
const FAIXAS = [
  { titulo: 'Criança', valor: 'crianca' },
  { titulo: 'Adulto', valor: 'adulto' },
  { titulo: 'Idoso', valor: 'idoso' },
]

export interface CamposGeneroFaixaProps {
  /** Prefixo dos ids, para as duas abas não repetirem ids. */
  prefixo: string
  genero: GeneroVoz | null
  faixa: FaixaVoz | null
  on_genero: (genero: GeneroVoz | null) => void
  on_faixa: (faixa: FaixaVoz | null) => void
}

export function CamposGeneroFaixa(p: CamposGeneroFaixaProps) {
  return (
    <div className="flex gap-2">
      <CampoSelecao
        id={`${p.prefixo}-genero`} rotulo="Gênero" valor={p.genero} opcoes={GENEROS} opcao_vazia="Não definido"
        on_change={(v) => p.on_genero(v as GeneroVoz | null)}
      />
      <CampoSelecao
        id={`${p.prefixo}-faixa`} rotulo="Faixa etária" valor={p.faixa} opcoes={FAIXAS}
        on_change={(v) => p.on_faixa(v as FaixaVoz | null)}
      />
    </div>
  )
}
