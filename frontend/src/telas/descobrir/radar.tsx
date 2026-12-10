// Aba Radar de Descobrir: aviso sem API key, lista de temas (criar, editar, apagar com confirmação) e o tema aberto.
// A lógica fica em `use_radar`.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import type { ResumoTema } from '@compartilhado/contratos/radar'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'
import { FormularioTema } from '@/componentes/radar/formulario_tema'
import { ListaTemas } from '@/componentes/radar/lista_temas'
import { TemaAberto } from '@/componentes/radar/tema_aberto'
import { use_radar } from '@/componentes/radar/use_radar'
import { use_confirmar } from '@/hooks/use_confirmar'

export default function Radar() {
  const r = use_radar()
  const { confirmar, dialogo } = use_confirmar()
  const [formulario_aberto, set_formulario_aberto] = useState(false)
  const [em_edicao, set_em_edicao] = useState<ResumoTema | null>(null)
  const aberto = r.temas.find((t) => t.id === r.aberto_id)

  function abrir_formulario(tema: ResumoTema | null) {
    set_em_edicao(tema)
    set_formulario_aberto(true)
  }

  async function apagar(tema: ResumoTema) {
    const ok = await confirmar({
      titulo: 'Apagar tema',
      descricao: `Apaga "${tema.nome}", as buscas, os candidatos e as thumbnails. As referências já estudadas ficam.`,
      texto_confirmar: 'Apagar',
      destrutivo: true,
    })
    if (ok) await r.apagar_tema(tema.id)
  }

  return (
    <section data-testid="tela-radar" className="pb-6">
      <CabecalhoPagina
        titulo="Radar"
        subtitulo="Temas de nicho e os canais que já vão bem neles."
        acoes={
          <Button type="button" onClick={() => abrir_formulario(null)}>
            <Plus aria-hidden="true" />
            Novo tema
          </Button>
        }
      />
      {r.tem_chave === false && (
        <Alert className="mb-4" data-testid="aviso-sem-chave">
          <AlertDescription>
            <p>
              Sem API key do YouTube, a busca usa só o yt-dlp (menos dados e mais lenta). Cadastre a chave em <Link to="/configuracoes" className="underline">Configurações</Link>.
            </p>
          </AlertDescription>
        </Alert>
      )}
      <AlertaErro erro={r.erro?.mensagem ?? null} testid="erro-radar">
        {r.erro?.sugestao && <p className="text-sm"><SugestaoErro sugestao={r.erro.sugestao} /></p>}
      </AlertaErro>

      {r.carregando && <EstadoTela estado="carregando" />}
      {!r.carregando && r.temas.length === 0 && <EstadoTela estado="vazio" texto_vazio="Nenhum tema ainda. Crie um para descobrir canais." />}
      <ListaTemas radar={r} temas={r.temas} canais={r.canais} aberto_id={r.aberto_id} on_abrir={(id) => void r.abrir(id)} on_editar={abrir_formulario} on_apagar={(t) => void apagar(t)} />
      {aberto && <TemaAberto radar={r} />}

      <FormularioTema
        open={formulario_aberto}
        tema={em_edicao}
        canais={r.canais}
        on_open_change={set_formulario_aberto}
        on_salvar={(dados) => (em_edicao ? r.editar_tema(em_edicao.id, dados) : r.criar_tema(dados))}
      />
      {dialogo}
    </section>
  )
}
