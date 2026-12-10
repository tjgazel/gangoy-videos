// Entrada do bundle do Remotion (registerRoot); o backend empacota a partir deste arquivo.
import { Composition, registerRoot } from 'remotion'
import { ALTURA, calcular_metadados, Episodio, FPS, LARGURA, LINHA_DO_TEMPO_PADRAO, type PropsEpisodio } from './episodio'

const props_padrao: PropsEpisodio = { linha_do_tempo: LINHA_DO_TEMPO_PADRAO, urls: {} }

const Raiz = () => (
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
)

registerRoot(Raiz)
