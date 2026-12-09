// episodio-editavel · 4.5 · Alerta de continuidade do seletor de voz (sem bloquear a troca): a voz
// escolhida não é a do áudio já gerado; na falta dela, difere da voz que o dono tinha quando o uso foi
// lido pela primeira vez (a estabelecida). As telas salvam na hora e recarregam o uso; comparar com a
// voz atual do uso faria o alerta sumir logo depois da troca.
import { useState } from 'react'
import type { UsoVoz } from '@/api'
import { mesma_voz } from '@/componentes/voz/ordem_vozes'

export function lista_pt(nums: number[]): string {
  if (nums.length <= 1) return nums.join('')
  return `${nums.slice(0, -1).join(', ')} e ${nums[nums.length - 1]}`
}

export interface DonoVoz { chave: string; nome: string }

export function use_episodios_alerta(
  valor: string | null | undefined,
  dono: DonoVoz | undefined,
  uso: UsoVoz[] | undefined,
  ignorar_episodio: number | undefined,
): number[] {
  const [estabelecida, set_estabelecida] = useState<{ chave: string; voz: string } | null>(null)
  const atual = dono ? uso?.find((u) => u.dono === dono.chave) : undefined
  // Guarda a primeira voz vista do dono (atualização durante a renderização, sem efeito).
  if (dono && atual && estabelecida?.chave !== dono.chave) set_estabelecida({ chave: dono.chave, voz: atual.voz })

  if (!dono || !atual || !valor) return []
  const do_audio = atual.vozes_do_audio ?? []
  const base = estabelecida?.chave === dono.chave ? estabelecida.voz : atual.voz
  const referencias = do_audio.length > 0 ? do_audio : base ? [base] : []
  if (referencias.some((r) => mesma_voz(r, valor))) return []
  return atual.episodios_com_audio.filter((e) => e !== ignorar_episodio)
}
