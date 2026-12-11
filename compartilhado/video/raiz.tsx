// Entrada do bundle do Remotion (registerRoot); o backend empacota a partir deste arquivo.
import { Composition, registerRoot } from 'remotion'
import { Capa, CAPA_ALTURA, CAPA_LARGURA, PROPS_CAPA_PADRAO } from './capa'
import { ALTURA, calcular_metadados, Episodio, FPS, LARGURA, LINHA_DO_TEMPO_PADRAO, type PropsEpisodio } from './episodio'

const props_padrao: PropsEpisodio = { linha_do_tempo: LINHA_DO_TEMPO_PADRAO, urls: {} }

const Raiz = () => (
  <>
    <Composition
      id="Episodio"
      component={Episodio}
      durationInFrames={FPS}
      fps={FPS}
      width={LARGURA}
      height={ALTURA}
      defaultProps={props_padrao}
      calculateMetadata={calcular_metadados}
    />
    <Composition
      id="Capa"
      component={Capa}
      durationInFrames={1}
      fps={FPS}
      width={CAPA_LARGURA}
      height={CAPA_ALTURA}
      defaultProps={PROPS_CAPA_PADRAO}
    />
  </>
)

registerRoot(Raiz)
