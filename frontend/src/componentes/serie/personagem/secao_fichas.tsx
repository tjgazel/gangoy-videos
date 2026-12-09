// Seção da etapa (Personagens, Objetos ou Cenários): título, "Adicionar", formulário e cards (ou estado vazio).
import { Plus } from 'lucide-react'
import type { Personagem, UsoVoz, Voz } from '@/api'
import { Button } from '@/components/ui/button'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { CardPersonagem, type AlteracoesPersonagem } from '../card_personagem'
import { FormularioNovaFicha } from './formulario_nova_ficha'

export type TipoFicha = 'personagem' | 'objeto' | 'cenario'

export interface DefinicaoSecao {
  tipo: TipoFicha
  chave: string
  titulo: string
  botao: string
  vazio: string
  rotulo: string
}

export interface SecaoFichasProps {
  secao: DefinicaoSecao
  fichas: Personagem[]
  vozes: Voz[]
  uso: UsoVoz[]
  adicionando: boolean
  on_adicionar: () => void
  on_cancelar: () => void
  on_criar: (nome: string, genero: 'feminino' | 'masculino' | null) => Promise<void>
  on_salvar: (id: string, alteracoes: AlteracoesPersonagem) => Promise<void>
  on_vozes_alteradas: () => void
}

export function SecaoFichas(p: SecaoFichasProps) {
  const { secao: s } = p
  return (
    <div className="mb-6" data-testid={`secao-${s.chave}`}>
      <div className="mb-3 flex items-center">
        <h2 className="flex-1 text-xl font-semibold">{s.titulo}</h2>
        {!p.adicionando && (
          <Button data-testid={`${s.botao}-adicionar`} onClick={p.on_adicionar}>
            <Plus aria-hidden="true" />
            Adicionar
          </Button>
        )}
      </div>
      {p.adicionando && (
        <FormularioNovaFicha
          rotulo={s.rotulo} com_genero={s.tipo === 'personagem'} on_criar={p.on_criar} on_cancelar={p.on_cancelar}
        />
      )}
      {p.fichas.length === 0 ? (
        <EstadoTela estado="vazio" texto_vazio={s.vazio} />
      ) : (
        <div className="flex flex-col gap-3">
          {p.fichas.map((f) => (
            <CardPersonagem
              key={f.id} personagem={f} vozes={p.vozes} uso={p.uso}
              salvar={(alteracoes) => p.on_salvar(f.id, alteracoes)} on_vozes_alteradas={p.on_vozes_alteradas}
            />
          ))}
        </div>
      )}
    </div>
  )
}
