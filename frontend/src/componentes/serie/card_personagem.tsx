// Card de personagem editável (projetos-e-cast · 5.2 · D-9): avatar, chip de origem, nome, ficha
// bilíngue, gênero, faixa etária e voz. Não chama a API de personagens: o pai persiste pela prop `salvar`
// (só vão os campos alterados); se falhar, os campos voltam ao valor salvo.
//
// Props: `personagem`, `vozes` (catálogo), `uso` (uso das vozes no projeto), `salvar(alteracoes)` e
// `on_vozes_alteradas` (uma voz foi criada aqui; o pai recarrega o catálogo).
// Objetos e cenários não têm gênero, faixa etária nem voz.
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import type { Personagem, UsoVoz, Voz } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CriarVoz } from '@/componentes/voz/criar_voz'
import { mesma_voz } from '@/componentes/voz/ordem_vozes'
import { useProjetoAtualStore } from '@/stores/projeto_atual'
import { AreaReferencia } from './personagem/area_referencia'
import { CabecalhoPersonagem } from './personagem/cabecalho_personagem'
import { CamposPersonagem } from './personagem/campos_personagem'
import type { AlteracoesPersonagem } from './personagem/tipos'
import { use_form_personagem } from './personagem/use_form_personagem'
import { use_gerar_voz } from './personagem/use_gerar_voz'
import { use_traducao_personagem } from './personagem/use_traducao_personagem'

export type { AlteracoesPersonagem } from './personagem/tipos'

export interface CardPersonagemProps {
  personagem: Personagem
  vozes: Voz[]
  uso?: UsoVoz[]
  salvar: (alteracoes: AlteracoesPersonagem) => Promise<void>
  on_vozes_alteradas?: () => void
}

export function CardPersonagem({ personagem, vozes, uso, salvar, on_vozes_alteradas }: CardPersonagemProps) {
  const form = use_form_personagem(personagem, salvar, on_vozes_alteradas)
  const traducao = use_traducao_personagem(personagem, form.set_erro)
  const gerar = use_gerar_voz(personagem, form.set_erro, on_vozes_alteradas)
  const [criando_voz, set_criando_voz] = useState(false)
  const eh_personagem = !personagem.tipo || personagem.tipo === 'personagem'
  // voz-exclusiva-personagem · 5.2 · modo "personagens" e personagem sem voz salva: "Sem voz" e "Criar voz".
  const modo_voz = useProjetoAtualStore((s) => s.projeto?.modo_voz)
  const sem_voz = eh_personagem && modo_voz === 'personagens' && !personagem.voz?.trim()
  // vozes-ampliadas · 4.4 · Voz repetida (D9): outro personagem do projeto usa a mesma voz. Não bloqueia nada.
  const outros = useProjetoAtualStore((s) => s.personagens)
  const repetida_com = eh_personagem
    ? outros.filter((o) => o.id !== personagem.id && mesma_voz(o.voz, personagem.voz)).map((o) => o.nome)
    : []

  return (
    <Card className="gap-3 p-4" data-testid="card-personagem">
      <CabecalhoPersonagem personagem={personagem} eh_personagem={eh_personagem} sem_voz={sem_voz} repetida_com={repetida_com} />
      <CamposPersonagem
        personagem={personagem} valores={form.valores} vozes={vozes} uso={uso}
        eh_personagem={eh_personagem} salvando={form.salvando} traduzindo={traducao.traduzindo}
        on_mudar={form.mudar} on_traduzir={traducao.traduzir}
      />
      {(sem_voz || repetida_com.length > 0) && (
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary" size="sm" disabled={form.salvando || gerar.gerando}
            data-testid="btn-gerar-voz-personagem" onClick={() => void gerar.gerar()}
          >
            {gerar.gerando && <Loader2 className="animate-spin" aria-hidden="true" />}
            {gerar.gerando ? 'Gerando voz…' : 'Gerar voz'}
          </Button>
          <Button
            variant="secondary" size="sm" disabled={form.salvando}
            data-testid="btn-criar-voz-personagem" onClick={() => set_criando_voz(true)}
          >
            Criar voz
          </Button>
        </div>
      )}
      {criando_voz && (
        <CriarVoz
          genero_inicial={personagem.genero} faixa_inicial={personagem.faixa_etaria ?? null} projeto_id={personagem.projeto_id}
          on_salva={(nova) => void form.atribuir_voz_criada(nova)} on_fechar={() => set_criando_voz(false)}
        />
      )}
      <AreaReferencia personagem={personagem} />
      <AlertaErro erro={form.erro} testid="personagem-erro" />
      <div className="flex justify-end">
        <Button disabled={!form.alterado || form.salvando} data-testid="personagem-salvar" onClick={() => void form.salvar_alteracoes()}>
          {form.salvando && <Loader2 className="animate-spin" aria-hidden="true" />}
          Salvar
        </Button>
      </div>
    </Card>
  )
}
