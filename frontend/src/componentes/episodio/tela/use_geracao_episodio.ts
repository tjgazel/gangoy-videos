// Geração do episódio pelo cabeçalho: mídia pendente ("Gerar episódio inteiro" e os botões por tipo) e as
// cenas pelo enredo ("Gerar este episódio" / "Gerar de novo"). Os jobs devolvidos entram na fila; o 409
// `prompt_sem_ingles` vira o aviso de traduções e os demais erros, uma mensagem.
import { useState } from 'react'
import { gerar_episodio, gerar_pendente_episodio } from '@/api'
import { useFilaStore } from '@/stores/fila'

export type TipoMidia = 'voz' | 'imagem' | 'video'

export function use_geracao_episodio(projeto_id: string, numero: number) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [sem_ingles, setSemIngles] = useState<string | null>(null)

  async function executar(chamada: () => Promise<{ jobs?: unknown[] } | undefined>): Promise<void> {
    setErro(null)
    setSemIngles(null)
    setOcupado(true)
    try {
      const r = await chamada()
      for (const j of r?.jobs ?? []) useFilaStore.getState().aplicar(j as never)
    } catch (e: unknown) {
      const codigo = (e as { codigo?: string } | null)?.codigo
      const msg = e instanceof Error && e.message ? e.message : 'Falha ao gerar o episódio.'
      if (codigo === 'prompt_sem_ingles') setSemIngles(msg)
      else setErro(msg)
    } finally {
      setOcupado(false)
    }
  }

  return {
    ocupado,
    erro,
    sem_ingles,
    limpar_sem_ingles: () => setSemIngles(null),
    gerar_midia: (tipos?: TipoMidia[]) => executar(() => gerar_pendente_episodio(projeto_id, numero, tipos)),
    gerar_cenas: () => executar(() => gerar_episodio(projeto_id, numero)),
  }
}
