// Lista de temas do Radar: nome (abre o tema), idiomas, canal ligado, última busca e oportunidade do
// parecer, com Editar e Apagar. O tema aberto fica destacado. Com `radar`, cada tema pode ser marcado
// (de 2 a 4) para o botão "Comparar", e a comparação aparece abaixo da lista.
import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { MAX_TEMAS_COMPARACAO, MIN_TEMAS_COMPARACAO, type IdiomaRadar, type Parecer, type ResumoTema } from '@compartilhado/contratos/radar'
import type { CanalNaLista } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { CompararTemas } from './comparar_temas'
import type { use_radar } from './use_radar'

export const NOME_IDIOMA: Record<IdiomaRadar, string> = { pt: 'Português', en: 'English' }
const NOME_OPORTUNIDADE: Record<Parecer['oportunidade'], string> = { alta: 'alta', media: 'média', baixa: 'baixa' }

interface Props {
  temas: ResumoTema[]
  canais: CanalNaLista[]
  aberto_id: string | null
  on_abrir: (id: string) => void
  on_editar: (tema: ResumoTema) => void
  on_apagar: (tema: ResumoTema) => void
  radar: ReturnType<typeof use_radar>
}

export function ListaTemas({ temas, canais, aberto_id, on_abrir, on_editar, on_apagar, radar }: Props) {
  const [marcados, set_marcados] = useState<string[]>([])
  const alternar = (id: string) => set_marcados((atual) => (atual.includes(id) ? atual.filter((m) => m !== id) : [...atual, id]))
  const pode_comparar = marcados.length >= MIN_TEMAS_COMPARACAO && marcados.length <= MAX_TEMAS_COMPARACAO
  return (
    <>
    {temas.length >= MIN_TEMAS_COMPARACAO && (
      <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
        Marque de {MIN_TEMAS_COMPARACAO} a {MAX_TEMAS_COMPARACAO} temas
        <Button type="button" variant="outline" size="sm" disabled={!pode_comparar} onClick={() => void radar.comparar(marcados)}>
          Comparar
        </Button>
      </div>
    )}
    <ul className="grid gap-2" aria-label="Temas">
      {temas.map((tema) => {
        const canal = canais.find((c) => c.id === tema.canal_id)
        const busca = tema.ultima_busca
        return (
          <li
            key={tema.id}
            data-testid={`tema-${tema.id}`}
            aria-current={aberto_id === tema.id ? 'true' : undefined}
            className={cn('flex flex-wrap items-center gap-3 rounded-lg border p-3', aberto_id === tema.id && 'border-primary bg-muted/40')}
          >
            <Checkbox
                aria-label={`Comparar ${tema.nome}`}
                checked={marcados.includes(tema.id)}
                disabled={!marcados.includes(tema.id) && marcados.length >= MAX_TEMAS_COMPARACAO}
                onCheckedChange={() => alternar(tema.id)}
              />
            <div className="min-w-48 grow">
              <button type="button" aria-label={`Abrir ${tema.nome}`} className="text-left font-medium hover:underline" onClick={() => on_abrir(tema.id)}>
                {tema.nome}
              </button>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {busca?.concluida_em ? `Última busca em ${new Date(busca.concluida_em).toLocaleDateString('pt-BR')}` : 'Sem busca ainda'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {tema.idiomas.map((idioma) => (
                <Badge key={idioma} variant="outline">{NOME_IDIOMA[idioma]}</Badge>
              ))}
              {canal && <Badge variant="secondary">{canal.nome}</Badge>}
              {busca?.oportunidade && <Badge>Oportunidade {NOME_OPORTUNIDADE[busca.oportunidade]}</Badge>}
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" aria-label={`Editar ${tema.nome}`} onClick={() => on_editar(tema)}>
                <Pencil aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Apagar ${tema.nome}`} onClick={() => on_apagar(tema)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
    <CompararTemas radar={radar} />
    </>
  )
}
