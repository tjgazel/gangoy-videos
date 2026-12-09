// voz-exclusiva-personagem · 5.1 · Aviso de personagem sem voz no episódio: no modo "personagens",
// lista quem está sem voz (áudio e vídeo ficam bloqueados, 409 no backend) e leva à aba Personagens.
// Some no modo "narrado" e quando ninguém falta. Sem props: lê o projeto atual do store.
// Uso: cabeçalho do episódio (`<AvisoSemVoz />`).
import { TriangleAlert } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { personagens_sem_voz, useProjetoAtualStore } from '@/stores/projeto_atual'

export function AvisoSemVoz() {
  const navigate = useNavigate()
  const id = useProjetoAtualStore((s) => s.id)
  const nomes = useProjetoAtualStore(useShallow((s) => personagens_sem_voz(s)))
  if (!nomes.length) return null

  return (
    <Alert variant="aviso" data-testid="aviso-sem-voz">
      <TriangleAlert />
      <AlertDescription className="text-foreground">
        <p className="font-medium">
          Falta voz para: {nomes.join(', ')}. Áudio e vídeo ficam bloqueados até cada personagem ter uma voz própria.
        </p>
        <Button type="button" size="sm" data-testid="btn-ir-vozes" onClick={() => void navigate(`/projetos/${id}/personagens`)}>
          Escolher vozes
        </Button>
      </AlertDescription>
    </Alert>
  )
}
