// Avatar de um canal: logo, ou as iniciais do nome sobre a cor principal (variável --cor-canal).
import type { CSSProperties } from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

// Primeira e última palavra do nome, ou as 2 primeiras letras de um nome só.
export function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean)
  const letras =
    palavras.length > 1 ? [palavras[0][0], palavras[palavras.length - 1][0]] : [palavras[0]?.slice(0, 2) ?? '?']
  return letras.join('').toUpperCase()
}

export interface AvatarCanalProps {
  nome: string
  cor: string
  /** URL da logo; sem ela, mostra as iniciais. */
  logo?: string | null
  /** Tamanho, raio e fonte das iniciais (classes do Tailwind). */
  className?: string
  classe_iniciais?: string
}

export function AvatarCanal(p: AvatarCanalProps) {
  return (
    <Avatar className={cn('size-10 rounded-lg ring-1 ring-border', p.className)}>
      {p.logo && <AvatarImage src={p.logo} alt={`Logo de ${p.nome}`} className="object-cover" />}
      <AvatarFallback
        className={cn('rounded-[inherit] bg-(--cor-canal) font-semibold tracking-wide text-white', p.classe_iniciais ?? 'text-sm')}
        style={{ '--cor-canal': p.cor } as CSSProperties}
      >
        {iniciais(p.nome)}
      </AvatarFallback>
    </Avatar>
  )
}
