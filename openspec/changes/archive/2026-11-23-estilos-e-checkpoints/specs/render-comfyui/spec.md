# Spec Delta

## ADDED Requirements

### Requirement: Gatilho do estilo no prompt
Quando o estilo do projeto é uma LoRA do catálogo com `gatilho`, o prompt positivo da imagem SHALL começar pelo gatilho (ex.: "3d style, ..."). LoRA fora do catálogo ou sem gatilho SHALL deixar o prompt como está. O gatilho SHALL entrar na assinatura da imagem pelo próprio prompt positivo.

#### Scenario: Estilo com gatilho (teste automatizado)
- **WHEN** o projeto usa o estilo `3d_render_style_xl.safetensors` e a cena tem o `prompt_visual` "girl on the beach"
- **THEN** o prompt positivo começa por "3d style" e contém "girl on the beach"

#### Scenario: LoRA do usuário (teste automatizado)
- **WHEN** o projeto usa uma LoRA que não está no catálogo
- **THEN** o prompt positivo é o mesmo de sem estilo, e só o LoRA vai para o workflow
