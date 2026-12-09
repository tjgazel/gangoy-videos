// ativar-cuda-gpu · T-1.1 (D-1, D-5) · Seleção do build do torch (CPU vs CUDA)
// pelo perfil de recursos, como função pura.
//  - escolher_build_torch: sem GPU, sem driver, ou driver com CUDA UMD abaixo do
//    menor índice suportado → 'cpu'; GPU + driver com UMD compatível → 'cuda'.
//  - indice_wheels_cuda: devolve o MAIOR índice cujo CUDA é <= UMD (D-5);
//    UMD abaixo do menor índice, null ou string inválida → null.
// Tudo com perfis fake: nada de nvidia-smi real (isso é o T-0.2).
import { describe, expect, it } from 'vitest'
import type { PerfilRecursos } from '../../../backend/sistema/perfil_recursos'
import { escolher_build_torch, indice_wheels_cuda } from '../../../backend/ferramentas/instalar_ferramentas'

// Perfil fake: só gpus/driver variam; cpu e ram são fixos (a escolha não lê).
function perfil(gpus: PerfilRecursos['gpus'], driver: PerfilRecursos['driver']): PerfilRecursos {
  return { gpus, driver, cpu: { nome: 'CPU', nucleos: 4 }, ram: { total_gb: 16, livre_gb: 8 } }
}

// GPU fake de teste (nome/VRAM irrelevantes para a escolha de build).
const GPU = { nome: 'NVIDIA GeForce RTX 4060', vram_total_gb: 8, vram_livre_gb: 8 }

describe('escolher_build_torch (D-1, D-5)', () => {
  it('gpu + driver UMD 13.5 → cuda', () => {
    const p = perfil([GPU], { versao: '621.01', cuda_umd: '13.5' })
    expect(escolher_build_torch(p)).toBe('cuda')
  })

  it('sem GPU (mesmo com driver) → cpu', () => {
    const p = perfil([], { versao: '621.01', cuda_umd: '13.5' })
    expect(escolher_build_torch(p)).toBe('cpu')
  })

  it('GPU + driver null → cpu', () => {
    const p = perfil([GPU], null)
    expect(escolher_build_torch(p)).toBe('cpu')
  })

  it('GPU + driver UMD 12.0 (abaixo do menor índice cu128) → cpu', () => {
    const p = perfil([GPU], { versao: '550.00', cuda_umd: '12.0' })
    expect(escolher_build_torch(p)).toBe('cpu')
  })
})

describe('indice_wheels_cuda (D-5)', () => {
  it('13.5 → cu134 (maior índice <= UMD)', () => {
    expect(indice_wheels_cuda('13.5')).toBe('cu134')
  })

  it('12.8 → cu128 (UMD igual a um índice)', () => {
    expect(indice_wheels_cuda('12.8')).toBe('cu128')
  })

  it('12.0 → null (abaixo do menor índice cu128)', () => {
    expect(indice_wheels_cuda('12.0')).toBeNull()
  })

  it('13.3 → cu132 (gap: 13.2 <= 13.3 < 13.4)', () => {
    expect(indice_wheels_cuda('13.3')).toBe('cu132')
  })

  it('null (sem UMD) → null', () => {
    expect(indice_wheels_cuda(null)).toBeNull()
  })

  // bônus: string inválida → null.
  it('abc → null (não parseia como número)', () => {
    expect(indice_wheels_cuda('abc')).toBeNull()
  })
})
