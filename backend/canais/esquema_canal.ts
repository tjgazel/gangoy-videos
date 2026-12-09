// estudio-base · 1.2 · D5/D6/D8 · Contrato de entrada do canal (criação e edição).
// Objeto exato: campo desconhecido → rejeição com o nome do campo (400 citando o campo).
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'
import { FONTES_TITULOS } from '../../compartilhado/contratos/canal'

const COR_HEX = /^#[0-9A-Fa-f]{6}$/

// Marca parcial: o módulo mescla com a atual (ou com MARCA_PADRAO na criação).
export const esquema_marca_parcial = z
  .object({
    cor_principal: z.string().regex(COR_HEX, 'Use uma cor no formato #RRGGBB.').optional(),
    cor_destaque:  z.string().regex(COR_HEX, 'Use uma cor no formato #RRGGBB.').optional(),
    fonte_titulos: z.enum(FONTES_TITULOS).optional(),
    logo:          z.string().min(1).nullable().optional(),
  })
  .strict()

const nome    = z.string().trim().min(1).max(80)
const publico = z.string().trim().max(200)
const idioma  = z.enum(['pt', 'en'])

export const esquema_canal_criacao = z
  .object({
    nome,
    publico:             publico.optional(),
    feito_para_criancas: z.boolean().optional(),
    idioma:              idioma.optional(),
    marca:               esquema_marca_parcial.optional(),
  })
  .strict()

export const esquema_canal_edicao = z
  .object({
    nome:                nome.optional(),
    publico:             publico.optional(),
    feito_para_criancas: z.boolean().optional(),
    idioma:              idioma.optional(),
    marca:               esquema_marca_parcial.optional(),
  })
  .strict()

export type MarcaParcial = z.infer<typeof esquema_marca_parcial>
export type CanalCriacao = z.infer<typeof esquema_canal_criacao>
export type CanalEdicao = z.infer<typeof esquema_canal_edicao>

export function validar_canal_criacao(json: unknown): ResultadoValidacao<CanalCriacao> {
  return validar(esquema_canal_criacao, json)
}

export function validar_canal_edicao(json: unknown): ResultadoValidacao<CanalEdicao> {
  return validar(esquema_canal_edicao, json)
}
