// Seção "ComfyUI: modelos e estilos": catálogo de pesos (GET /api/modelos/catalogo) com nome, tamanho,
// estado e "Instalar", mais os pacotes de movimento. O progresso do download vem do evento SSE
// `modelo_progresso`, guardado em `progresso_modelos` da store da fila.
//
// Uso: `<SecaoModelos />` — sem props. Autônoma: carrega o catálogo sozinha e lê a fila (Zustand).
// É usada pela tela Modelos e pela tela Sistema.
import { useState } from 'react'
import type { Modelo } from '@compartilhado/contratos'
import { definir_resolucao_ltx, instalar_modelo, listar_modelos, obter_resolucao_ltx } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Card } from '@/components/ui/card'
import { use_carregar } from '@/hooks/use_carregar'
import { useFilaStore } from '@/stores/fila'
import { ItemModelo } from './item_modelo'
import { PacoteMovimento } from './pacote_movimento'
import { SeletorResolucaoLtx } from './seletor_resolucao_ltx'
import { estado_do_item } from './util_modelos'

const IDS_PACOTES = ['ltx', 'wan']

// Dois grupos, nesta ordem; grupo vazio não aparece. Os arquivos de pacote (vídeo) ficam fora daqui:
// são instalados juntos pela parte "Pesos de movimento" (`PacoteMovimento`), logo abaixo.
function montar_grupos(modelos: Modelo[]) {
  return [
    {
      chave: 'imagem',
      titulo: 'Checkpoints de imagem',
      explicacao: 'O checkpoint é o modelo principal: define o visual base da imagem (realista, ilustrado, anime).',
      itens: modelos.filter((m) => m.tipo === 'checkpoint' && !m.pacote),
    },
    {
      chave: 'estilos',
      titulo: 'Estilos (LoRA)',
      explicacao: 'O estilo é um ajuste leve aplicado por cima do checkpoint; a palavra-gatilho o ativa no pedido da imagem.',
      itens: modelos.filter((m) => m.tipo === 'lora'),
    },
  ].filter((g) => g.itens.length > 0)
}

export function SecaoModelos() {
  const { dados, erro } = use_carregar(() => listar_modelos(), [])
  const progresso_modelos = useFilaStore((s) => s.progresso_modelos)
  const [pedindo, set_pedindo] = useState<string | null>(null)
  // Estado devolvido pelo pedido de instalação e erro do pedido (antes de existir evento SSE), por id.
  const [estados_pedido, set_estados_pedido] = useState<Record<string, Modelo['estado']>>({})
  const [erros_pedido, set_erros_pedido] = useState<Record<string, string>>({})

  const grupos = montar_grupos(dados ?? [])
  const erro_catalogo = erro ? 'Não foi possível carregar o catálogo de modelos.' : null

  function mensagem_erro(m: Modelo): string | null {
    const p = progresso_modelos[m.id]
    if (p?.fase === 'erro') return p.erro ?? 'Não foi possível instalar o modelo.'
    return erros_pedido[m.id] ?? null
  }

  async function instalar(m: Modelo): Promise<void> {
    set_pedindo(m.id)
    set_erros_pedido(({ [m.id]: _, ...resto }) => resto)
    useFilaStore.setState((s) => {
      const { [m.id]: _, ...resto } = s.progresso_modelos
      return { progresso_modelos: resto }
    })
    try {
      const resposta = await instalar_modelo(m.id)
      set_estados_pedido((e) => ({ ...e, [m.id]: resposta.estado }))
    } catch (e) {
      const texto = e instanceof Error ? e.message : 'Não foi possível instalar o modelo.'
      set_erros_pedido((er) => ({ ...er, [m.id]: texto }))
    } finally {
      set_pedindo(null)
    }
  }

  return (
    <section data-testid="secao-modelos">
      <h2 className="mb-2 text-lg font-semibold">ComfyUI: modelos e estilos</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Arquivos que o ComfyUI usa para gerar as imagens e os vídeos das cenas. O download é grande e pode levar um tempo.
      </p>

      <Card className="p-4" data-testid="cartao-comfyui-modelos">
        {erro_catalogo && (
          <AlertaErro erro={erro_catalogo} className="mb-4" testid="modelos-erro-catalogo" />
        )}

        {grupos.map((grupo) => (
          <div key={grupo.chave} data-testid={`grupo-${grupo.chave}`} className="mb-4">
            <h3 className="mb-1 text-base font-semibold">{grupo.titulo}</h3>
            <p className="mb-3 text-sm text-muted-foreground" data-testid={`explicacao-${grupo.chave}`}>
              {grupo.explicacao}
            </p>
            {grupo.itens.map((m) => (
              <ItemModelo
                key={m.id}
                modelo={m}
                estado={estado_do_item(progresso_modelos[m.id], estados_pedido[m.id] ?? m.estado)}
                progresso={progresso_modelos[m.id]}
                pedindo={pedindo === m.id}
                mensagem_erro={mensagem_erro(m)}
                on_instalar={() => void instalar(m)}
              />
            ))}
          </div>
        ))}

        <h3 className="mb-1 text-base font-semibold">Pesos de movimento</h3>
        <p className="mb-3 text-sm text-muted-foreground" data-testid="explicacao-movimento">
          Transformam a imagem da cena em vídeo com movimento real; cada pacote é instalado de uma vez.
        </p>
        {IDS_PACOTES.map((id) => (
          <PacoteMovimento key={id} pacote_id={id}>
            {id === 'ltx' && <SeletorResolucaoLtx carregar={obter_resolucao_ltx} gravar={definir_resolucao_ltx} />}
          </PacoteMovimento>
        ))}
      </Card>
    </section>
  )
}
