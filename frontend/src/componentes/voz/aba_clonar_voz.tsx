// Aba "Clonar" do CriarVoz: nome, áudio de referência (5 a 30 s), transcrição, gênero/faixa e autorização.
import { Info } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoArquivo } from '@/componentes/comum/campo_arquivo'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CamposGeneroFaixa } from './campos_genero_faixa'
import type { ClonarVoz } from './use_clonar_voz'

export function AbaClonarVoz({ voz: c }: { voz: ClonarVoz }) {
  return (
    <div className="grid gap-3">
      <Alert variant="info">
        <Info aria-hidden="true" />
        <AlertDescription>
          Envie um áudio de 5 a 30 segundos com uma só pessoa falando, sem música. A transcrição é opcional.
        </AlertDescription>
      </Alert>
      <CampoFormulario rotulo="Nome" id="clonar-nome">
        <Input value={c.nome} onChange={(e) => c.set_nome(e.target.value)} data-testid="nome-voz-clonada" />
      </CampoFormulario>
      <div className="grid gap-1.5" data-testid="arquivo-voz">
        <span className="text-sm font-medium">Áudio de referência</span>
        <div className="flex items-center gap-2">
          <CampoArquivo aceitar="audio/*" rotulo="Áudio de referência" texto_botao="Escolher áudio" on_escolher={c.set_arquivo} />
          <span className="truncate text-sm text-muted-foreground">{c.arquivo?.name ?? 'Nenhum arquivo escolhido'}</span>
        </div>
      </div>
      <CampoFormulario rotulo="Transcrição (opcional)" id="clonar-transcricao">
        <Textarea rows={2} value={c.transcricao} onChange={(e) => c.set_transcricao(e.target.value)} data-testid="transcricao-voz" />
      </CampoFormulario>
      <CamposGeneroFaixa prefixo="clonar" genero={c.genero} faixa={c.faixa} on_genero={c.set_genero} on_faixa={c.set_faixa} />
      <div className="flex items-center gap-2">
        <Checkbox id="clonar-autorizacao" checked={c.autorizado} onCheckedChange={(v) => c.set_autorizado(v === true)} data-testid="autorizacao-voz" />
        <Label htmlFor="clonar-autorizacao">Tenho autorização para usar esta voz</Label>
      </div>
    </div>
  )
}
