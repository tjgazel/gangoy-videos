// Aba Configurações: um formulário só com os campos do projeto e "Salvar" que grava tudo num único PUT.
// À vista: título, ideia, visual, voz e a seção Formato (com a duração); os campos técnicos ficam em "Avançado". Mudar a ideia
// (ou a duração, havendo documento) pede confirmação, porque o plano e as cenas são gerados de novo.
import { useState } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { AvancadoConfiguracoes } from '@/componentes/serie/avancado_configuracoes'
import { CamposPrincipais } from '@/componentes/serie/configuracoes/campos_principais'
import { SecaoApagarSerie } from '@/componentes/serie/configuracoes/secao_apagar_serie'
import { SecaoFormato } from '@/componentes/serie/configuracoes/secao_formato'
import { InformacoesProjeto } from '@/componentes/serie/configuracoes/informacoes_projeto'
import { use_form_configuracoes } from '@/componentes/serie/configuracoes/use_form_configuracoes'
import { VozConfig } from '@/componentes/voz/voz_config'

export default function AbaConfiguracoes() {
  const c = use_form_configuracoes()
  const [avancado, set_avancado] = useState(false)
  const { form, mudar } = c

  return (
    <section data-testid="aba-configuracoes" className="mx-auto max-w-5xl">
      <form onSubmit={(e) => { e.preventDefault(); c.pedir_salvar() }}>
        {c.erro && <Alert variant="destructive" className="mb-4" data-testid="erro-config-aba">{c.erro}</Alert>}

        <CamposPrincipais
          titulo={form.titulo} ideia={form.ideia} visual={form.visual}
          on_titulo={(titulo) => mudar({ titulo })} on_ideia={(ideia) => mudar({ ideia })}
          on_visual={(visual) => mudar({ visual })}
        />

        <SecaoFormato
          dados={form.formato} origem_campos={form.origem_campos} formato_origem_id={c.projeto?.formato_origem_id ?? null}
          aviso_duracao={c.aviso_duracao} desabilitado={c.salvando}
          ao_mudar={(formato, origem_campos) => mudar({ formato, origem_campos })}
          on_recarregar={(id) => void c.salvar(false, id)}
        />

        {/* VozConfig só aplica o valor e devolve: quem grava é o "Salvar" desta aba. */}
        <VozConfig
          modo={form.modo_voz} voz_narrador={form.voz_narrador || c.vozes[0]?.id || null} personagens={[]}
          vozes={c.vozes} idioma={c.projeto?.canal_idioma} projeto_id={c.projeto?.id} desabilitado={c.salvando} on_vozes_alteradas={() => void c.recarregar_vozes()}
          salvar_modo={async (modo_voz) => mudar({ modo_voz })}
          salvar_voz_narrador={async (voz_narrador) => mudar({ voz_narrador })}
          // Vozes por personagem continuam na etapa de voz (gravam direto no personagem).
          salvar_voz_personagem={async () => {}}
        />

        <Collapsible open={avancado} onOpenChange={set_avancado} className="mb-4" data-testid="painel-avancado">
          <Card>
            <CardContent>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" className="w-full justify-between" aria-expanded={avancado}>
                  Avançado
                  <ChevronDown className={avancado ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden="true" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-4">
                <AvancadoConfiguracoes
                  valores={form}
                  on_mudar={mudar} on_personalizar={() => mudar({ visual: 'personalizado' })}
                />
              </CollapsibleContent>
            </CardContent>
          </Card>
        </Collapsible>

        <InformacoesProjeto
          projeto={c.projeto} tem_documento={c.tem_documento}
          modo_documento={form.modo_documento} nivel_resumo={form.nivel_resumo}
          on_modo_documento={(modo_documento) => mudar({ modo_documento })}
          on_nivel_resumo={(nivel_resumo) => mudar({ nivel_resumo })}
        />

        <Button type="button" disabled={c.salvando} data-testid="btn-salvar-config" onClick={c.pedir_salvar}>
          {c.salvando && <Loader2 className="animate-spin" aria-hidden="true" />}
          Salvar
        </Button>
      </form>

      {c.projeto && <SecaoApagarSerie projeto_id={c.projeto.id} />}

      <DialogoConfirmar
        aberto={c.dialogo}
        titulo={c.dialogo_so_duracao ? 'Salvar a nova duração?' : 'Salvar a nova ideia?'}
        descricao={c.dialogo_so_duracao
          ? 'A divisão do documento em episódios muda com a duração. O plano e as cenas serão gerados de novo.'
          : 'O plano e as cenas serão gerados de novo a partir da nova ideia.'}
        texto_confirmar="Salvar e gerar de novo" testid_confirmar="confirmar-ideia" testid_cancelar="cancelar-ideia"
        on_confirmar={() => void c.salvar(true)} on_cancelar={c.fechar_dialogo}
      />
    </section>
  )
}
