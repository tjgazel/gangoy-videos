// F0 · T-13 · Contrato de entrada de job — exemplo do F2 (C-11): o JSON que o
// app envia ao Python embutido para um job 'imagem → vídeo'. Mesma forma da
// saída: objeto exato + validação com caminho claro do campo.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from './validar'

export const entrada_imagem_esquema = z
  .object({
    job_id: z.string().min(1), // job da fila (id da T-9)
    imagem: z.string().min(1), // caminho da imagem de origem (no workspace)
    saida: z.string().min(1), // caminho onde o vídeo será gravado
    duracao_s: z.number().positive(), // duração pedida, em segundos
  })
  .strict()

export type EntradaImagem = z.infer<typeof entrada_imagem_esquema>

export function validar_entrada_imagem(json: unknown): ResultadoValidacao<EntradaImagem> {
  return validar(entrada_imagem_esquema, json)
}
