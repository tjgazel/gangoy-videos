// vozes-gratis · 4.2 · Diálogo "Criar voz" (spec voz-local-voxcpm, "Vozes próprias" e "Autorização e
// exclusão"): aba Desenhar (3 variações) e aba Clonar (áudio de 5 a 30 s com autorização). Persistente:
// não fecha com Esc nem clicando fora; só por "Fechar" ou ao salvar.
//
// Uso: {aberto && <CriarVoz on_salva={() => recarregar()} on_fechar={() => set_aberto(false)} />}
//  - `escolher_modelo` (tela Sistema): sempre mostra "Modelo para traduzir", mesmo com projeto aberto.
//  - `genero_inicial` e `faixa_inicial` (cartão do personagem): preenchem gênero e faixa das duas abas.
//  - `on_salva(voz)`: quem abriu recarrega o catálogo; `on_fechar()`: chamado também depois de salvar.
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { VozLocalApi } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { AbaClonarVoz } from './aba_clonar_voz'
import { AbaDesenharVoz } from './aba_desenhar_voz'
import type { FaixaVoz, GeneroVoz } from './campos_genero_faixa'
import { use_clonar_voz } from './use_clonar_voz'
import { use_desenhar_voz } from './use_desenhar_voz'
import { use_modelo_traducao } from './use_modelo_traducao'

export interface CriarVozProps {
  escolher_modelo?: boolean
  genero_inicial?: GeneroVoz | null
  faixa_inicial?: FaixaVoz | null
  on_salva: (voz: VozLocalApi) => void
  on_fechar: () => void
}

export function CriarVoz(p: CriarVozProps) {
  const [aba, set_aba] = useState<'desenhar' | 'clonar'>('desenhar')
  const modelo = use_modelo_traducao(p.escolher_modelo)
  const base = { genero_inicial: p.genero_inicial, faixa_inicial: p.faixa_inicial, on_salva: p.on_salva, on_fechar: p.on_fechar }
  const desenhar = use_desenhar_voz({ ...base, modelo: modelo.modelo })
  const clonar = use_clonar_voz(base)
  const ocupado = desenhar.ocupado || clonar.ocupado
  const erro = aba === 'desenhar' ? desenhar.erro : clonar.erro

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-[680px]" data-testid="modal-criar-voz"
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex-row items-center justify-between">
          <DialogTitle>Criar voz</DialogTitle>
          <Button type="button" variant="ghost" size="sm" disabled={ocupado} data-testid="btn-fechar-criar-voz" onClick={p.on_fechar}>
            Fechar
          </Button>
        </DialogHeader>
        <Tabs value={aba} onValueChange={(v) => set_aba(v as 'desenhar' | 'clonar')}>
          <TabsList>
            <TabsTrigger value="desenhar" data-testid="aba-desenhar">Desenhar</TabsTrigger>
            <TabsTrigger value="clonar" data-testid="aba-clonar">Clonar</TabsTrigger>
          </TabsList>
          <TabsContent value="desenhar" className="pt-3"><AbaDesenharVoz voz={desenhar} modelo={modelo} /></TabsContent>
          <TabsContent value="clonar" className="pt-3"><AbaClonarVoz voz={clonar} /></TabsContent>
        </Tabs>
        <AlertaErro erro={erro} testid="erro-criar-voz" />
        <div className="flex justify-end">
          {aba === 'desenhar' ? (
            <Button type="button" disabled={!desenhar.pode_salvar} data-testid="btn-salvar-desenhada" onClick={() => void desenhar.salvar()}>
              Salvar
            </Button>
          ) : (
            <Button type="button" disabled={!clonar.pode_enviar} data-testid="btn-enviar-clonada" onClick={() => void clonar.enviar()}>
              {clonar.ocupado && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Enviar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
