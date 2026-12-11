// Configuração de voz do projeto (voz-e-montagem-na-tela · D1/D2): modo (narrado / personagens), voz do
// narrador e voz de cada personagem. Quem persiste é o pai, pelas funções recebidas; aqui o valor é
// aplicado de forma otimista e volta ao anterior (rollback) se o salvamento falhar.
// vozes-padrao · 4.5 · Aviso das vozes padrão (fechar marca como visto) e "Restaurar vozes padrão".
//
// Uso: <VozConfig modo voz_narrador personagens vozes uso salvar_modo salvar_voz_narrador
//        salvar_voz_personagem on_vozes_alteradas={recarregar_catalogo} desabilitado? />
//  - `vozes`: catálogo do seletor; `uso`: uso das vozes no projeto (alerta de continuidade).
//  - `on_vozes_alteradas`: voz criada, apagada ou restauradas; o pai recarrega o catálogo.
import { useState } from 'react'
import type { Personagem, UsoVoz, Voz } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { AvisoVozesPadrao } from './aviso_vozes_padrao'
import { CriarVoz } from './criar_voz'
import { DialogoVozNarrador } from './dialogo_voz_narrador'
import { SeletorVoz } from './seletor_voz'
import { use_voz_config, type VozConfigDados } from './use_voz_config'
import { use_voz_narrador } from './use_voz_narrador'
import { use_vozes_padrao } from './use_vozes_padrao'

export interface VozConfigProps extends VozConfigDados {
  uso?: UsoVoz[]
  desabilitado?: boolean
  on_vozes_alteradas?: () => void
}
export type { Personagem, Voz }

export function VozConfig(p: VozConfigProps) {
  const c = use_voz_config(p)
  const [criando_voz, set_criando_voz] = useState(false)
  const [criando_narrador, set_criando_narrador] = useState(false)
  const narrador = use_voz_narrador({ projeto_id: p.projeto_id, on_vozes_alteradas: p.on_vozes_alteradas, on_concluido: () => set_criando_narrador(false) })
  const padrao = use_vozes_padrao(c.set_erro, p.on_vozes_alteradas)
  const sem_vozes = p.vozes.length === 0
  const bloqueado = !!p.desabilitado || sem_vozes

  return (
    <Card className="mb-4" data-testid="cartao-config">
      <CardContent className="grid gap-3">
        <div className="grid gap-1.5">
          <span className="text-sm font-medium" id="rotulo-modo-voz">Modo de voz</span>
          <RadioGroup
            value={c.modo} onValueChange={(v) => void c.trocar_modo(v)} disabled={p.desabilitado}
            className="flex gap-4" aria-labelledby="rotulo-modo-voz" data-testid="select-modo"
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="narrado" id="modo-narrado" />
              <Label htmlFor="modo-narrado">Narrado</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="personagens" id="modo-personagens" />
              <Label htmlFor="modo-personagens">Personagens</Label>
            </div>
          </RadioGroup>
        </div>

        {/* O narrador fala nos dois modos: no modo personagens ele conta o que não é diálogo. */}
        <SeletorVoz
          className="max-w-sm" valor={c.narrador} items={p.vozes} idioma={c.idioma} projeto_id={p.projeto_id} disabled={bloqueado} label="Voz do narrador"
          dono={{ chave: 'narrador', nome: 'Narrador' }} uso={p.uso} em_uso={c.em_uso_de('narrador')}
          data-testid="select-voz-narrador"
          on_change={(v) => void c.trocar_voz_narrador(v)}
        />

        {c.modo === 'personagens' && p.personagens.map((personagem, indice) => (
          <SeletorVoz
            key={personagem.id} className="max-w-sm" valor={c.vozes_personagens[personagem.id]} items={p.vozes} idioma={c.idioma} projeto_id={p.projeto_id}
            disabled={bloqueado} label={personagem.nome} dono={{ chave: personagem.id, nome: personagem.nome }}
            uso={p.uso} em_uso={c.em_uso_de(personagem.id)} genero={personagem.genero}
            data-testid={`select-voz-p-${indice}`}
            on_change={(v) => void c.trocar_voz_personagem(personagem, v)}
          />
        ))}

        {padrao.aviso === 'pendente' && <AvisoVozesPadrao on_fechar={() => void padrao.fechar_aviso()} />}

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={p.desabilitado} data-testid="btn-criar-voz" onClick={() => set_criando_voz(true)}>
            Criar voz
          </Button>
          {narrador.disponivel && (
            <Button type="button" variant="secondary" size="sm" disabled={p.desabilitado} data-testid="btn-criar-voz-referencias" onClick={() => set_criando_narrador(true)}>
              Criar voz pelas referências
            </Button>
          )}
          <Button
            type="button" variant="ghost" size="sm" data-testid="btn-restaurar-vozes-padrao"
            disabled={p.desabilitado || padrao.restaurando || padrao.faltam <= 0} onClick={() => void padrao.restaurar()}
          >
            Restaurar vozes padrão
          </Button>
        </div>

        {criando_voz && <CriarVoz on_salva={() => p.on_vozes_alteradas?.()} on_fechar={() => set_criando_voz(false)} />}

        {criando_narrador && narrador.dados && (
          <DialogoVozNarrador dados={narrador.dados} voz={narrador} on_fechar={() => set_criando_narrador(false)} />
        )}

        {sem_vozes && (
          <p className="text-xs text-muted-foreground" data-testid="notica-sem-motor">
            Nenhuma voz disponível. Instale o VoxCPM2 no painel Sistema, em Ferramentas, e volte para ver as opções.
          </p>
        )}
        <AlertaErro erro={c.erro} testid="erro-config" />
      </CardContent>
    </Card>
  )
}
