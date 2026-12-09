// Estilo (LoRA) e Checkpoint do projeto, cada um com o texto do item escolhido logo abaixo.
// O texto acompanha a escolha na hora (antes de salvar). O valor guardado é o nome do arquivo.
// Props: `estilo`/`checkpoint` (arquivo escolhido ou null), `loras` (arquivos disponíveis), `catalogo`;
// `on_estilo`/`on_checkpoint` recebem o novo arquivo (ou null).
import { Link } from 'react-router'
import { TriangleAlert } from 'lucide-react'
import type { Modelo } from '@/api'
import { Alert } from '@/components/ui/alert'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'

export interface SelecaoImagemProps {
  estilo: string | null
  checkpoint: string | null
  loras: string[]
  catalogo: Modelo[]
  on_estilo: (valor: string | null) => void
  on_checkpoint: (valor: string | null) => void
}

export function SelecaoImagem({ estilo, checkpoint, loras, catalogo, on_estilo, on_checkpoint }: SelecaoImagemProps) {
  const nomes = estilo && !loras.includes(estilo) ? [estilo, ...loras] : loras
  // Estilo do catálogo aparece pelo nome ("Aquarela"); LoRA do usuário, pelo nome do arquivo.
  const nome_de = (arquivo: string) => catalogo.find((m) => m.tipo === 'lora' && m.arquivo === arquivo)?.nome ?? arquivo
  // Só checkpoints instalados; sem nenhum, aviso com link para Sistema › Modelos.
  const checkpoints = catalogo.filter((m) => m.tipo === 'checkpoint' && m.estado === 'instalado')

  const texto_checkpoint = checkpoint
    ? (catalogo.find((m) => m.tipo === 'checkpoint' && m.arquivo === checkpoint)?.descricao ?? '')
    : ''
  let texto_estilo: string
  if (!estilo) texto_estilo = 'Sem estilo: a imagem usa só o checkpoint.'
  else {
    const item = catalogo.find((m) => m.tipo === 'lora' && m.arquivo === estilo)
    if (!item) texto_estilo = 'LoRA adicionada por você, sem descrição.'
    else {
      const detalhes = `Licença: ${item.licenca ?? 'não informada'} · Palavra-gatilho: ${item.gatilho || 'nenhuma'}`
      texto_estilo = item.descricao ? `${item.descricao} ${detalhes}` : detalhes
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <CampoSelecao
        id="selecao-estilo" rotulo="Estilo" valor={estilo} opcao_vazia="Sem estilo" dica={texto_estilo}
        on_change={on_estilo} testid_campo="select-estilo" className="flex-none"
        opcoes={nomes.map((l) => ({ valor: l, titulo: nome_de(l) }))}
      />
      <div className="grid gap-3">
        {checkpoints.length === 0 && (
          <Alert variant="aviso" data-testid="aviso-sem-checkpoint">
            <TriangleAlert />
            <div className="col-start-2 text-sm">
              Nenhum checkpoint instalado. Instale um em{' '}
              <Link to="/sistema" className="underline" data-testid="link-modelos">Sistema › Modelos</Link>{' '}
              para gerar as imagens.
            </div>
          </Alert>
        )}
        <CampoSelecao
          id="selecao-checkpoint" rotulo="Checkpoint" valor={checkpoint} dica={texto_checkpoint}
          disabled={checkpoints.length === 0} on_change={on_checkpoint} testid_campo="select-checkpoint" className="flex-none"
          opcoes={checkpoints.map((m) => ({ valor: m.arquivo, titulo: m.nome }))}
        />
      </div>
    </div>
  )
}
