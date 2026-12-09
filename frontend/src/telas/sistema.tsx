// Tela Sistema: "Recursos e fila" (hardware e contagens), "Ferramentas" (com GPU e vozes nos cartões) e modelos.
import { useEffect, useState } from 'react'
import { definir_gpu_comfyui, definir_gpu_voz, obter_gpu_comfyui, obter_gpu_voz } from '@/api'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { SecaoModelos } from '@/componentes/modelos/secao_modelos'
import { CartaoFila } from '@/componentes/sistema/cartao_fila'
import { CartaoRecursos } from '@/componentes/sistema/cartao_recursos'
import { PainelFerramentas } from '@/componentes/sistema/painel_ferramentas'
import { SeletorGpuComfyui } from '@/componentes/sistema/seletor_gpu_comfyui'
import { SeletorGpuVoz } from '@/componentes/sistema/seletor_gpu_voz'
import { CriarVoz } from '@/componentes/voz/criar_voz'
import { GerenciarVozes } from '@/componentes/voz/gerenciar_vozes'
import { Button } from '@/components/ui/button'
import { useFilaStore } from '@/stores/fila'
import { useRecursosStore } from '@/stores/recursos'

export default function Sistema() {
  const falhou = useRecursosStore((s) => s.falhou)
  const [criando_voz, set_criando_voz] = useState(false)
  const [gerenciando_vozes, set_gerenciando_vozes] = useState(false)

  useEffect(() => {
    void (async () => {
      await useRecursosStore.getState().carregar()
      await useFilaStore.getState().carregar()
      useFilaStore.getState().conectar()
    })()
  }, [])

  return (
    <div className="mx-auto max-w-5xl p-6" data-testid="tela-sistema">
      <CabecalhoPagina titulo="Sistema" subtitulo="Recursos do computador, fila de trabalhos e ferramentas." />

      {falhou ? (
        <EstadoTela
          estado="erro"
          mensagem="Não foi possível carregar os recursos do computador."
          sugestao="Abra o app pelo atalho ou reinicie-o."
          on_tentar={() => void useRecursosStore.getState().carregar()}
        />
      ) : (
        <>
          <h2 className="mb-3 text-lg font-semibold">Recursos e fila</h2>
          <CartaoRecursos />
          <CartaoFila />
        </>
      )}

      <PainelFerramentas
        className="mb-8"
        render_extra={(item) => {
          if (item.nome === 'comfyui') return <SeletorGpuComfyui carregar={obter_gpu_comfyui} gravar={definir_gpu_comfyui} />
          if (item.nome !== 'voxcpm') return null
          return (
            <>
              <SeletorGpuVoz carregar={obter_gpu_voz} gravar={definir_gpu_voz} />
              {item.estado === 'ok' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" data-testid="btn-criar-voz-sistema" onClick={() => set_criando_voz(true)}>
                    Criar voz
                  </Button>
                  <Button size="sm" variant="secondary" data-testid="btn-gerenciar-vozes" onClick={() => set_gerenciando_vozes(true)}>
                    Gerenciar vozes
                  </Button>
                </div>
              )}
            </>
          )
        }}
      />

      {criando_voz && <CriarVoz escolher_modelo on_salva={() => {}} on_fechar={() => set_criando_voz(false)} />}
      {gerenciando_vozes && <GerenciarVozes on_fechar={() => set_gerenciando_vozes(false)} on_vozes_alteradas={() => {}} />}

      <SecaoModelos />
    </div>
  )
}
