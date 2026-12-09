// Campos editáveis do card de cena: estado local, re-sincronização com a cena da prop e diff para salvar.
import { useMemo, useState } from 'react'
import type { Cena, CenaEdicao } from '@/api'

export type CamposCena = CenaEdicao & { prompt_movimento?: string | null; prompt_movimento_pt?: string | null }

export interface ValoresCena {
  fala: string
  falante: string
  prompt: string
  prompt_pt: string
  movimento: string
  movimento_pt: string
  duracao: number
}

const vazio_para_null = (t: string): string | null => (t.trim() === '' ? null : t)

function de_cena(c: Cena): ValoresCena {
  return {
    fala: c.texto_fala ?? '',
    falante: c.falante || 'narrador',
    prompt: c.prompt_visual ?? '',
    prompt_pt: c.prompt_visual_pt ?? '',
    movimento: c.prompt_movimento ?? '',
    movimento_pt: c.prompt_movimento_pt ?? '',
    duracao: c.duracao_s,
  }
}

// Só os campos editáveis re-sincronizam: o resto da cena (estado, seed) não apaga as edições.
const chave_editaveis = (c: Cena) =>
  JSON.stringify([c.texto_fala, c.falante, c.prompt_visual, c.prompt_visual_pt, c.prompt_movimento, c.prompt_movimento_pt, c.duracao_s])

export function campos_alterados(v: ValoresCena, c: Cena): CamposCena {
  const r: CamposCena = {}
  const o = de_cena(c)
  // O banco guarda "sem fala" como '' ou NULL: normaliza os dois lados antes de comparar.
  if (vazio_para_null(v.fala) !== vazio_para_null(o.fala)) r.texto_fala = vazio_para_null(v.fala)
  if (v.falante !== o.falante) r.falante = v.falante
  if (vazio_para_null(v.prompt) !== vazio_para_null(o.prompt)) r.prompt_visual = vazio_para_null(v.prompt)
  if (vazio_para_null(v.prompt_pt) !== vazio_para_null(o.prompt_pt)) r.prompt_visual_pt = vazio_para_null(v.prompt_pt)
  if (vazio_para_null(v.movimento) !== vazio_para_null(o.movimento)) r.prompt_movimento = vazio_para_null(v.movimento)
  if (vazio_para_null(v.movimento_pt) !== vazio_para_null(o.movimento_pt)) r.prompt_movimento_pt = vazio_para_null(v.movimento_pt)
  if (v.duracao !== o.duracao) r.duracao_s = v.duracao
  return r
}

export function use_campos_cena(cena: Cena) {
  const [valores, set_valores] = useState<ValoresCena>(() => de_cena(cena))
  const chave = chave_editaveis(cena)
  // Ajuste de estado durante a renderização (padrão do React para derivar estado de props).
  const [chave_vista, set_chave_vista] = useState(chave)
  if (chave !== chave_vista) {
    set_chave_vista(chave)
    set_valores(de_cena(cena))
  }
  const alterados = useMemo(() => campos_alterados(valores, cena), [valores, cena])
  return {
    valores,
    alterados,
    tem_alteracoes: Object.keys(alterados).length > 0,
    definir: <K extends keyof ValoresCena>(campo: K, valor: ValoresCena[K]) => set_valores((v) => ({ ...v, [campo]: valor })),
  }
}
