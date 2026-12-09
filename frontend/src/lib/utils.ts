// Utilitário do shadcn-vue (estudio-base, D2): junta classes condicionais (clsx)
// e resolve conflitos entre utilitários do Tailwind (tailwind-merge).
import type { ClassValue } from 'clsx'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
