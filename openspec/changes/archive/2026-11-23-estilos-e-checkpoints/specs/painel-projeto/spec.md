# Spec Delta

## ADDED Requirements

### Requirement: Descrição do checkpoint e do estilo
Na aba Configurações, abaixo do checkpoint e do estilo escolhidos, SHALL aparecer a descrição do efeito vinda do catálogo e, no estilo, a licença. "Sem estilo" SHALL dizer que a imagem usa só o checkpoint. Uma LoRA fora do catálogo SHALL aparecer como "LoRA adicionada por você, sem descrição". Trocar a escolha SHALL trocar a descrição na hora, antes de salvar.

#### Scenario: Descrição muda com a escolha (teste automatizado)
- **WHEN** o usuário troca o checkpoint de "Stable Diffusion XL Base 1.0" para "RealVisXL V5"
- **THEN** o texto abaixo do campo passa a ser a descrição do RealVisXL

#### Scenario: LoRA do usuário (teste automatizado)
- **WHEN** a lista de estilos traz `meu_estilo.safetensors`, que não está no catálogo
- **THEN** ao escolhê-lo, aparece "LoRA adicionada por você, sem descrição"

### Requirement: Duração do episódio editável
A aba Configurações SHALL ter "Duração média do episódio (minutos)", de 3 a 10. Com documento, salvar um valor diferente SHALL pedir confirmação de que a divisão do documento em episódios muda e que o plano e as cenas serão gerados de novo; confirmado, SHALL gravar e gerar o enredo. Sem documento, SHALL gravar e avisar que vale para os episódios ainda não gerados.

#### Scenario: Sem documento (teste automatizado)
- **WHEN** o usuário muda a duração de 5 para 8 num projeto sem documento e salva
- **THEN** o projeto é gravado com `max_min_episodio` 8, sem gerar o enredo, e aparece o aviso dos episódios ainda não gerados

#### Scenario: Com documento (teste automatizado)
- **WHEN** o usuário muda a duração num projeto com documento, salva e confirma
- **THEN** o projeto é gravado com a duração nova e a geração do enredo é chamada; cancelar não grava nada
