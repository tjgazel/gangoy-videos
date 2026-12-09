// Tabela de GPUs do painel de recursos: nome, VRAM total e livre e a classe de cada carga (LLM, imagem, movimento).
import type { GpuRecursos } from '@/stores/recursos'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CLASSE_POR_COR } from '@/lib/cores_status'

// Rótulo em pt das classes da matriz (T-8) e cor por degrau (C-13).
const ROTULOS: Record<string, string> = {
  nao_recomendado: 'não recomendado',
  medio: 'médio',
  grande: 'grande',
  baixa: 'baixa',
  media: 'média',
  alta: 'alta',
  '720p': '720p',
  '1080p': '1080p',
  '4k': '4k',
}

function cor_tier(classe: string): string {
  if (['grande', 'alta', '4k'].includes(classe)) return 'success'
  if (['medio', 'media', '1080p'].includes(classe)) return 'info'
  if (['baixa', '720p'].includes(classe)) return 'warning'
  return 'error'
}

function ChipClasse({ classe }: { classe: string }) {
  return (
    <Badge variant="ghost" className={CLASSE_POR_COR[cor_tier(classe)]}>
      {ROTULOS[classe] ?? classe}
    </Badge>
  )
}

export function TabelaGpus({ gpus }: { gpus: GpuRecursos[] }) {
  return (
    <Table data-testid="tabela-gpus">
      <TableHeader>
        <TableRow>
          <TableHead>GPU</TableHead>
          <TableHead>VRAM total</TableHead>
          <TableHead>VRAM livre</TableHead>
          <TableHead>LLM</TableHead>
          <TableHead>Imagem</TableHead>
          <TableHead>Movimento</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {gpus.map((gpu, i) => (
          <TableRow key={gpu.nome} data-testid={`gpu-linha-${i}`}>
            <TableCell className="font-medium">{gpu.nome}</TableCell>
            <TableCell>{gpu.vram_total_gb} GB</TableCell>
            <TableCell>{gpu.vram_livre_gb} GB</TableCell>
            <TableCell><ChipClasse classe={gpu.classes.llm} /></TableCell>
            <TableCell><ChipClasse classe={gpu.classes.imagem} /></TableCell>
            <TableCell><ChipClasse classe={gpu.classes.movimento} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
