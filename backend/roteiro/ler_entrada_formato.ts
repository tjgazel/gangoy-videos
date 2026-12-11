// formatos · 3.2 (D6/D7) · Lê o formato da série e o canal dela para os prompts do roteiro.
import type { DatabaseSync } from 'node:sqlite'
import { ler_formato } from '../formatos/ler_formato'
import type { CanalDoFormato, EntradaFormato } from './bloco_formato'

type ModoDocumento = NonNullable<EntradaFormato['modo_documento']>

/** Canal da série (idioma, público, "feito para crianças"); null sem canal. */
export function ler_canal_do_formato(banco: DatabaseSync, canal_id: string | null): CanalDoFormato | null {
  if (canal_id === null) return null
  const linha = banco
    .prepare('SELECT idioma, publico, feito_para_criancas FROM canais WHERE id = ?')
    .get(canal_id) as { idioma: string; publico: string; feito_para_criancas: number } | undefined
  if (!linha) return null
  return {
    idioma: linha.idioma === 'en' ? 'en' : 'pt',
    publico: linha.publico,
    feito_para_criancas: Number(linha.feito_para_criancas) === 1,
  }
}

/** Formato + canal da série. `com_documento` e o modo do documento decidem se o corpo entra. */
export function ler_entrada_formato(
  banco: DatabaseSync,
  projeto: { id: string; canal_id: string | null; modo_documento: ModoDocumento },
  com_documento: boolean,
): EntradaFormato {
  return {
    formato: ler_formato(banco, projeto.id),
    canal: ler_canal_do_formato(banco, projeto.canal_id),
    com_documento,
    modo_documento: com_documento ? projeto.modo_documento : null,
  }
}
