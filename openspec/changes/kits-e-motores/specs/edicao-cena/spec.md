## MODIFIED Requirements

### Requirement: Assinatura e estado desatualizado
Ao concluir, os jobs de voz, imagem e vídeo SHALL gravar na cena a assinatura (hash) das entradas que usaram: voz = texto falado e voz resolvida; imagem = prompt positivo, negativo e seed; vídeo = assinatura da imagem, duração e modo de vídeo. Os estados de voz e de render SHALL trazer `desatualizada: true` quando o arquivo existe e a assinatura atual difere da gravada. Assinatura gravada nula (mídia antiga) SHALL contar como em dia.

#### Scenario: Fala editada desatualiza a voz (teste automatizado)
- **WHEN** a cena 2 tem voz sintetizada e o cliente edita o `texto_fala`
- **THEN** o estado de voz traz a cena 2 com `desatualizada: true`; sintetizar de novo volta a `false`

#### Scenario: Ficha editada desatualiza a imagem (teste automatizado)
- **WHEN** a Lia está presente na cena 4, que tem imagem, e a `descricao_visual` da Lia muda
- **THEN** o estado de render traz a imagem da cena 4 desatualizada, e as cenas sem a Lia não

#### Scenario: Mídia antiga (teste automatizado)
- **WHEN** uma cena tem `audio.wav` e assinatura de voz nula
- **THEN** o estado traz `desatualizada: false`
