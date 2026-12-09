// Cartão genérico de provedor (spec configuracao-provedores — "Seções e cartões"; design D6).
// Segredo é campo password sempre vazio, com o placeholder `••••abcd` (só o final volta da API);
// "Salvar" envia só o que mudou; "Remover chave" apaga o segredo salvo. Chama `on_atualizado`.
import { useEffect, useState } from 'react'
import { Loader2, Save, KeyRound } from 'lucide-react'
import {
  remover_campo_provedor,
  salvar_provedor,
  type CampoListadoApi,
  type CorpoSalvarProvedor,
  type ProvedorListadoApi,
} from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CLASSE_POR_COR } from '@/lib/cores_status'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface CartaoProvedorProps {
  provedor: ProvedorListadoApi
  on_atualizado: (provedor: ProvedorListadoApi) => void
  className?: string
}

// Valor exibido de cada campo (segredo sempre começa vazio; o valor salvo nunca vem da API).
const inicial = (c: CampoListadoApi): string => (c.tipo === 'segredo' || c.valor == null ? '' : String(c.valor))

const valores_iniciais = (p: ProvedorListadoApi): Record<string, string> =>
  Object.fromEntries(p.campos.map((c) => [c.id, inicial(c)]))

function estado_do(p: ProvedorListadoApi): { texto: string; cor: string } {
  if (p.campos.some((c) => c.origem === 'banco')) return { texto: 'Configurado', cor: 'success' }
  if (p.campos.some((c) => c.tipo === 'segredo' && c.origem === 'ambiente')) {
    return { texto: 'Usando variável de ambiente', cor: 'info' }
  }
  return { texto: 'Não configurado', cor: 'grey' }
}

const placeholder = (c: CampoListadoApi): string | undefined =>
  c.tipo === 'segredo' && c.configurado && c.final ? `••••${c.final}` : undefined

// Só os campos alterados; segredo só quando digitado.
function alterados(p: ProvedorListadoApi, valores: Record<string, string>): CorpoSalvarProvedor {
  const corpo: CorpoSalvarProvedor = {}
  for (const c of p.campos) {
    const v = (valores[c.id] ?? '').trim()
    if (c.tipo === 'segredo') {
      if (v) corpo[c.id] = v
    } else if (v !== inicial(c)) {
      corpo[c.id] = c.tipo === 'numero' ? (v === '' ? null : Number(v)) : v === '' ? null : v
    }
  }
  return corpo
}

const mensagem_erro = (e: unknown, padrao: string): string => (e instanceof Error && e.message ? e.message : padrao)

export function CartaoProvedor({ provedor, on_atualizado, className }: CartaoProvedorProps) {
  const [valores, set_valores] = useState(() => valores_iniciais(provedor))
  const [ocupado, set_ocupado] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  useEffect(() => {
    set_valores(valores_iniciais(provedor))
  }, [provedor])

  const estado = estado_do(provedor)

  async function executar(acao: () => Promise<ProvedorListadoApi>, padrao: string): Promise<boolean> {
    set_ocupado(true)
    set_erro(null)
    try {
      on_atualizado(await acao())
      return true
    } catch (e: unknown) {
      set_erro(mensagem_erro(e, padrao))
      return false
    } finally {
      set_ocupado(false)
    }
  }

  async function salvar(): Promise<void> {
    const corpo = alterados(provedor, valores)
    if (Object.keys(corpo).length === 0) return
    const ok = await executar(() => salvar_provedor(provedor.id, corpo), 'Não foi possível salvar o provedor.')
    if (ok) set_valores(valores_iniciais(provedor))
  }

  return (
    <Card data-testid={`provedor-${provedor.id}`} className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span>{provedor.nome}</span>
          <Badge data-testid={`estado-${provedor.id}`} className={cn(CLASSE_POR_COR[estado.cor === 'default' ? 'grey' : estado.cor])}>
            {estado.texto}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {provedor.conta && (
          <div data-testid={`conta-${provedor.id}`} className="text-sm">{provedor.conta}</div>
        )}
        {provedor.campos.map((campo) => (
          <div key={campo.id} className="flex items-start gap-2">
            <CampoFormulario
              className="grow"
              id={`${provedor.id}-${campo.id}`}
              rotulo={campo.rotulo}
              erro={campo.erro}
            >
              <Input
                data-testid={`campo-${campo.id}`}
                type={campo.tipo === 'segredo' ? 'password' : campo.tipo === 'numero' ? 'number' : 'text'}
                placeholder={placeholder(campo)}
                autoComplete="off"
                value={valores[campo.id] ?? ''}
                onChange={(e) => set_valores((v) => ({ ...v, [campo.id]: e.target.value }))}
              />
            </CampoFormulario>
            {campo.tipo === 'segredo' && campo.origem === 'banco' && (
              <Button
                type="button"
                variant="ghost"
                className="mt-6 text-destructive"
                data-testid={`btn-remover-${campo.id}`}
                disabled={ocupado}
                onClick={() => void executar(() => remover_campo_provedor(provedor.id, campo.id), 'Não foi possível remover a chave.')}
              >
                <KeyRound /> Remover chave
              </Button>
            )}
          </div>
        ))}
        <AlertaErro erro={erro} testid="erro-provedor" />
      </CardContent>
      <CardFooter>
        <Button type="button" data-testid={`btn-salvar-${provedor.id}`} disabled={ocupado} onClick={() => void salvar()}>
          {ocupado ? <Loader2 className="animate-spin" /> : <Save />}
          Salvar
        </Button>
      </CardFooter>
    </Card>
  )
}
