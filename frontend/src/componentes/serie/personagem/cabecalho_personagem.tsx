// Cabeçalho do card: avatar (inicial ou ícone do tipo), nome, chip de origem e chip "Sem voz".
import { Box, Mountain } from 'lucide-react'
import type { Personagem } from '@/api'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'

export interface CabecalhoPersonagemProps {
  personagem: Personagem
  eh_personagem: boolean
  sem_voz: boolean
}

export function CabecalhoPersonagem({ personagem, eh_personagem, sem_voz }: CabecalhoPersonagemProps) {
  const Icone = personagem.tipo === 'cenario' ? Mountain : Box
  return (
    <div className="mb-3 flex items-center gap-3">
      <Avatar className="size-10" data-testid={eh_personagem ? 'personagem-avatar' : 'personagem-icone-tipo'}>
        <AvatarFallback className="bg-primary text-primary-foreground">
          {eh_personagem ? (personagem.nome.trim()[0] ?? '?').toUpperCase() : <Icone className="size-5" aria-hidden="true" />}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 truncate text-base font-medium">{personagem.nome}</div>
      <Badge
        variant="secondary"
        className={personagem.origem === 'modelo' ? 'bg-info/15 text-info' : 'bg-primary/15 text-primary'}
        data-testid="personagem-origem"
      >
        {personagem.origem === 'modelo' ? 'Modelo' : 'Você'}
      </Badge>
      {sem_voz && (
        <Badge className="bg-destructive/15 text-destructive" data-testid="chip-sem-voz">Sem voz</Badge>
      )}
    </div>
  )
}
