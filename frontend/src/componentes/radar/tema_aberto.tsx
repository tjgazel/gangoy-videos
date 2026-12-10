// Tema aberto no Radar: palavras-chave e exclusões, termos por idioma, cota e busca, progresso do job,
// painel do nicho, parecer da IA, histórico das buscas e ranking por idioma.
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { EditorTermos } from '@/componentes/radar/editor_termos'
import { HistoricoBuscas } from '@/componentes/radar/historico_buscas'
import { PainelNicho } from '@/componentes/radar/painel_nicho'
import { ParecerIa } from '@/componentes/radar/parecer_ia'
import { RankingCandidatos } from '@/componentes/radar/ranking_candidatos'
import { PainelCota } from '@/componentes/radar/painel_cota'
import type { use_radar } from '@/componentes/radar/use_radar'

const NOME_JOB: Record<string, string> = { gerar_termos: 'Gerando termos', descobrir_canais: 'Buscando canais' }

function Etiquetas({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm text-muted-foreground">{titulo}:</span>
      {itens.length === 0 ? <span className="text-sm text-muted-foreground">nenhuma</span> : itens.map((i) => <Badge key={i} variant="secondary">{i}</Badge>)}
    </div>
  )
}

export function TemaAberto({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const tema = radar.detalhe?.tema
  if (!tema) return <div data-testid="tema-aberto" className="mt-6" />
  const job = radar.jobs_do_tema.find((j) => NOME_JOB[j.nome] && (j.status === 'pendente' || j.status === 'executando'))

  return (
    <div data-testid="tema-aberto" className="mt-6 grid gap-4">
      <h2 className="text-lg font-semibold">{tema.nome}</h2>
      <Etiquetas titulo="Palavras-chave" itens={tema.palavras_chave} />
      <Etiquetas titulo="Exclusões" itens={tema.exclusoes} />
      <EditorTermos key={JSON.stringify(tema.termos)} radar={radar} idiomas={tema.idiomas} termos={tema.termos} />
      <PainelCota radar={radar} />
      {job && (
        <div data-testid="progresso-job" className="grid gap-1">
          <p className="text-sm">{NOME_JOB[job.nome]}{job.etapa ? `: ${job.etapa}` : '...'}</p>
          <Progress value={job.progresso ?? 0} aria-label="Progresso do job" />
        </div>
      )}
      <PainelNicho radar={radar} />
      <ParecerIa radar={radar} />
      <HistoricoBuscas radar={radar} />
      <RankingCandidatos radar={radar} />
    </div>
  )
}
