// formatos · 5.2 · Editor de formato por seções (Forma, Corpo, Falas, Tom e lições, Estilo de cena), com o selo de
// origem em cada campo. Não busca nada: recebe `dados` + `origem_campos` e devolve os novos por `ao_mudar`;
// editar um campo marca `voce`. Reaproveitado na aba Configurações da série.
import type { ReactNode } from 'react'
import { GRAFICOS_CENA, type DadosFormato, type OrigemCampos } from '@compartilhado/contratos/formato'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Plus, X } from 'lucide-react'
import { Campo, CampoEscolha, CampoNumero, CampoTexto, SeloOrigem } from './campos_formato'

export interface EditorFormatoProps {
  dados: DadosFormato
  origem_campos: OrigemCampos
  ao_mudar: (dados: DadosFormato, origem_campos: OrigemCampos) => void
  somente_leitura?: boolean
}

const TIPOS_CORPO = [['livre', 'Livre'], ['lista', 'Lista'], ['cronologia', 'Cronologia'], ['misterio', 'Mistério']] as const
const MODOS_FALAS = [['dialogo', 'Diálogo entre personagens'], ['so_narrador', 'Só o narrador']] as const
const NIVEIS_EFEITOS = [['nenhum', 'Nenhum'], ['poucos', 'Poucos'], ['frequentes', 'Frequentes']] as const

function Secao({ id, titulo, selo, children }: { id: string; titulo: string; selo?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border p-4" data-testid={`secao-${id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">{titulo}</h3>
        {selo ? <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{selo}</span> : null}
      </div>
      {children}
    </section>
  )
}

export function EditorFormato({ dados, origem_campos, ao_mudar, somente_leitura = false }: EditorFormatoProps) {
  const des = somente_leitura
  // Troca um bloco de `dados` e marca `voce` nos caminhos editados.
  function mudar(novos: DadosFormato, caminhos: string[]) {
    const origem = { ...origem_campos }
    for (const c of caminhos) origem[c] = 'voce'
    ao_mudar(novos, origem)
  }
  const forma = <K extends keyof DadosFormato['forma']>(k: K, v: DadosFormato['forma'][K]) =>
    mudar({ ...dados, forma: { ...dados.forma, [k]: v } }, [`forma.${k}`])
  const corpo = <K extends keyof DadosFormato['corpo']>(k: K, v: DadosFormato['corpo'][K]) =>
    mudar({ ...dados, corpo: { ...dados.corpo, [k]: v } }, [`corpo.${k}`])
  const estilo = <K extends keyof DadosFormato['estilo_cena']>(k: K, v: DadosFormato['estilo_cena'][K]) =>
    mudar({ ...dados, estilo_cena: { ...dados.estilo_cena, [k]: v } }, [`estilo_cena.${k}`])
  const licoes = (novas: string[]) => mudar({ ...dados, licoes: novas }, ['licoes'])
  const o = origem_campos

  return (
    <div className="flex flex-col gap-4" data-testid="editor-formato">
      <Secao id="forma" titulo="Forma">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Gancho" caminho="forma.gancho" origem={o} className="sm:col-span-2">
            {(id) => <CampoTexto id={id} valor={dados.forma.gancho} desabilitado={des} ao_mudar={(v) => forma('gancho', v)} />}
          </Campo>
          <Campo rotulo="Fechamento" caminho="forma.fechamento" origem={o} className="sm:col-span-2">
            {(id) => <CampoTexto id={id} valor={dados.forma.fechamento} desabilitado={des} ao_mudar={(v) => forma('fechamento', v)} />}
          </Campo>
          <Campo rotulo="Promessa (segundos)" caminho="forma.promessa_s" origem={o} ajuda="Até que segundo a promessa do vídeo aparece (5 a 60).">
            {(id) => <CampoNumero id={id} valor={dados.forma.promessa_s} min={5} max={60} desabilitado={des} ao_mudar={(v) => forma('promessa_s', v)} />}
          </Campo>
          <Campo rotulo="Palavras por minuto" caminho="forma.ppm" origem={o} ajuda="Ritmo da fala (100 a 200).">
            {(id) => <CampoNumero id={id} valor={dados.forma.ppm} min={100} max={200} desabilitado={des} ao_mudar={(v) => forma('ppm', v)} />}
          </Campo>
          <Campo rotulo="Duração (minutos)" caminho="forma.duracao_min" origem={o} ajuda="Duração de cada episódio (3 a 10).">
            {(id) => <CampoNumero id={id} valor={dados.forma.duracao_min} min={3} max={10} desabilitado={des} ao_mudar={(v) => forma('duracao_min', v)} />}
          </Campo>
        </div>
      </Secao>

      <Secao id="corpo" titulo="Corpo">
        <div className="grid gap-4">
          <Campo rotulo="Tipo de corpo" caminho="corpo.tipo" origem={o}>
            {(id) => <CampoEscolha id={id} valor={dados.corpo.tipo} opcoes={TIPOS_CORPO} desabilitado={des} ao_mudar={(v) => corpo('tipo', v)} />}
          </Campo>
          <Campo rotulo="Orientação do corpo" caminho="corpo.orientacao" origem={o}>
            {(id) => <Textarea id={id} value={dados.corpo.orientacao} disabled={des} onChange={(e) => corpo('orientacao', e.target.value)} />}
          </Campo>
        </div>
      </Secao>

      <Secao id="falas" titulo="Falas">
        <Campo rotulo="Quem fala" caminho="falas" origem={o}>
          {(id) => <CampoEscolha id={id} valor={dados.falas} opcoes={MODOS_FALAS} desabilitado={des} ao_mudar={(v) => mudar({ ...dados, falas: v }, ['falas'])} />}
        </Campo>
      </Secao>

      <Secao id="tom" titulo="Tom e lições">
        <Campo rotulo="Tom" caminho="tom" origem={o}>
          {(id) => <CampoTexto id={id} valor={dados.tom} desabilitado={des} ao_mudar={(v) => mudar({ ...dados, tom: v }, ['tom'])} />}
        </Campo>
        <div className="flex flex-col gap-2" data-testid="licoes">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Lições</span>
            <SeloOrigem caminho="licoes" origem={o} />
          </div>
          {dados.licoes.map((l, i) => (
            <div key={i} className="flex items-center gap-2">
              <CampoTexto id={`licao-${i}`} valor={l} desabilitado={des} ao_mudar={(v) => licoes(dados.licoes.map((x, j) => (j === i ? v : x)))} />
              {des ? null : (
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover lição ${i + 1}`} onClick={() => licoes(dados.licoes.filter((_, j) => j !== i))}>
                  <X />
                </Button>
              )}
            </div>
          ))}
          {des || dados.licoes.length >= 5 ? null : (
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => licoes([...dados.licoes, ''])}>
              <Plus /> Adicionar lição
            </Button>
          )}
        </div>
      </Secao>

      <Secao id="estilo_cena" titulo="Estilo de cena" selo="usado a partir da tipos-de-cena">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Proporção de gráficos" caminho="estilo_cena.proporcao_grafico" origem={o} ajuda="De 0 a 0,5 das cenas.">
            {(id) => <CampoNumero id={id} valor={dados.estilo_cena.proporcao_grafico} min={0} max={0.5} passo={0.05} desabilitado={des} ao_mudar={(v) => estilo('proporcao_grafico', v)} />}
          </Campo>
          <Campo rotulo="Proporção de vídeo com IA" caminho="estilo_cena.proporcao_video_ia" origem={o} ajuda="De 0 a 0,3 das cenas.">
            {(id) => <CampoNumero id={id} valor={dados.estilo_cena.proporcao_video_ia} min={0} max={0.3} passo={0.05} desabilitado={des} ao_mudar={(v) => estilo('proporcao_video_ia', v)} />}
          </Campo>
          <Campo rotulo="Efeitos" caminho="estilo_cena.efeitos" origem={o}>
            {(id) => <CampoEscolha id={id} valor={dados.estilo_cena.efeitos} opcoes={NIVEIS_EFEITOS} desabilitado={des} ao_mudar={(v) => estilo('efeitos', v)} />}
          </Campo>
          <Campo rotulo="Clima da música" caminho="estilo_cena.clima_musica" origem={o}>
            {(id) => <CampoTexto id={id} valor={dados.estilo_cena.clima_musica} desabilitado={des} ao_mudar={(v) => estilo('clima_musica', v)} />}
          </Campo>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Gráficos usados</span>
              <SeloOrigem caminho="estilo_cena.graficos" origem={o} />
            </div>
            <div className="flex flex-wrap gap-4">
              {GRAFICOS_CENA.map((g) => (
                <label key={g} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={dados.estilo_cena.graficos.includes(g)}
                    disabled={des}
                    aria-label={g}
                    onCheckedChange={(marcado) =>
                      estilo('graficos', marcado === true ? GRAFICOS_CENA.filter((x) => x === g || dados.estilo_cena.graficos.includes(x)) : dados.estilo_cena.graficos.filter((x) => x !== g))
                    }
                  />
                  {g}
                </label>
              ))}
            </div>
          </div>
        </div>
      </Secao>
    </div>
  )
}
