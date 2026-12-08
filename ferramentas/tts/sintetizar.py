#!/usr/bin/env python
"""F3 · T-3 · Ponte TTS do Gangoy: lê um pedido JSON na stdin e devolve um
corpo JSON na stdout. Conversa com o Node (backend/modulos/servico_tts.ts):

- sintetizar: stdin {"acao":"sintetizar","texto","voz","saida","pesos"}
  → stdout {"ok":true} OU {"ok":false,"erro","sugestao"} (pt-BR).
- vozes:      stdin {"acao":"vozes","pesos"}
  → stdout {"ok":true,"vozes":[{"id","nome"}]} OU {"ok":true,"vozes":[]}.

Regras: JSON inválido, ação desconhecida, campo obrigatório ausente/vazio,
motor ausente (sem pesos), voz ausente, áudio vazio ou falha na síntese viram sempre ok:false com
erro e sugestao em português. O import do motor (kokoro_onnx) só acontece dentro
do bloco de síntese, depois do check de presença — o módulo carrega sem o
pacote instalado.
"""
from __future__ import annotations

import glob
import json
import os
import sys

ERRO_JSON = "Entrada inválida (não é um JSON válido)."
SUGESTAO_JSON = "Envie um objeto JSON com os campos da ponte."
ERRO_MOTOR = "Kokoro-TTS não está instalado (pesos do modelo não encontrados)."
SUGESTAO_MOTOR = "Instale o Kokoro-TTS no painel Ferramentas (ação idempotente) e tente de novo."
ERRO_SINTESE = "Falha ao sintetizar a voz."
SUGESTAO_SINTESE = "Confira o Kokoro-TTS no painel Ferramentas e tente de novo."

ERRO_AUDIO_VAZIO = "A síntese não gerou áudio (nenhuma amostra)."
SUGESTAO_AUDIO_VAZIO = "Revise o texto da fala (precisa ter palavras pronunciáveis) e tente de novo."

# Extensões que indicam pesos do modelo Kokoro (ONNX ou PyTorch).
EXTENSOES_PESOS = (".onnx", ".pth", ".ckpt")

# D15: a síntese usa o model.onnx local via kokoro_onnx, com G2P do espeak-ng.
# Código espeak do português do Brasil (o "p" do KPipeline não se aplica aqui).
IDIOMA_PT_BR = "pt-br"
TAXA_AMOSTRAGEM = 24000
# Vozes do repositório onnx-community: um .bin float32 cru por voz, (N, 1, 256).
DIMENSAO_ESTILO = 256


def ler_entrada() -> dict | None:
    """Lê a stdin e devolve o objeto JSON pedido; None se não for JSON válido."""
    bruto = sys.stdin.read()
    try:
        dados = json.loads(bruto)
    except (json.JSONDecodeError, ValueError):
        return None
    return dados if isinstance(dados, dict) else None


def _campo(pedido: dict, chave: str) -> str:
    """Devolve o campo como string, ou '' se ausente/inválido/vazio."""
    valor = pedido.get(chave)
    return valor if isinstance(valor, str) and valor.strip() else ""


def _arquivos_pesos(pesos: str, extensoes: tuple[str, ...]) -> list[str]:
    """Arquivos de pesos em `pesos` e subpastas (o instalador grava em pesos/onnx/)."""
    if not pesos or not os.path.isdir(pesos):
        return []
    achados = []
    for ext in extensoes:
        achados.extend(glob.glob(os.path.join(pesos, "**", f"*{ext}"), recursive=True))
    return sorted(achados)


def _motor_disponivel(pesos: str) -> bool:
    """Kokoro disponível = ao menos um .onnx/.pth/.ckpt em pesos (com subpastas)."""
    return bool(_arquivos_pesos(pesos, EXTENSOES_PESOS))


def _localizar_modelo(pesos: str) -> str | None:
    """Caminho do model.onnx (preferido) ou do primeiro .onnx encontrado."""
    modelos = _arquivos_pesos(pesos, (".onnx",))
    if not modelos:
        return None
    preferidos = [m for m in modelos if os.path.basename(m) == "model.onnx"]
    return (preferidos or modelos)[0]


def _carregar_voz(pesos: str, voz: str):
    """Lê pesos/voices/<voz>.bin (float32 cru) como estilo (N, 1, 256)."""
    import numpy as np

    if os.path.basename(voz) != voz or voz in (".", ".."):
        raise ValueError(f"Voz inválida: '{voz}'.")
    caminho = os.path.join(pesos, "voices", f"{voz}.bin")
    if not os.path.isfile(caminho):
        raise FileNotFoundError(caminho)
    return np.fromfile(caminho, dtype=np.float32).reshape(-1, 1, DIMENSAO_ESTILO)


def _carregar_estilo(pesos: str, voz: str):
    """Estilo (N, 1, 256) float32 de uma voz simples ou misturada 'id:peso+id:peso'.

    Mistura = soma(peso_i * estilo_i) / soma(pesos), pesos inteiros positivos.
    """
    import numpy as np

    if ":" not in voz and "+" not in voz:
        return _carregar_voz(pesos, voz)
    componentes = []
    for parte in voz.split("+"):
        nome, separador, peso_txt = parte.partition(":")
        if not nome or not separador or not peso_txt.isascii() or not peso_txt.isdigit():
            raise ValueError(f"Voz misturada inválida: '{voz}'. Use id:peso+id:peso com pesos inteiros positivos.")
        peso = int(peso_txt)
        if peso <= 0:
            raise ValueError(f"Peso inválido em '{parte}': use inteiro positivo.")
        componentes.append((nome, peso))
    total = sum(peso for _, peso in componentes)
    mistura = None
    for nome, peso in componentes:
        estilo = _carregar_voz(pesos, nome).astype(np.float32)
        mistura = estilo * peso if mistura is None else mistura + estilo * peso
    return (mistura / total).astype(np.float32)


def _gerar_audio(modelo: str, estilo, texto: str, pasta_tmp: str, velocidade: float = 1.0):
    """Roda o Kokoro ONNX na CPU e devolve (amostras float32, taxa). Sem rede.

    O kokoro_onnx só aceita o pacote de vozes como .npz; como a voz já vai
    como array, grava-se um .npz mínimo e temporário ao lado da saída.
    """
    import numpy as np
    import onnxruntime as rt
    from kokoro_onnx import Kokoro

    sessao = rt.InferenceSession(modelo, providers=["CPUExecutionProvider"])
    pacote = os.path.join(pasta_tmp, f".vozes_{os.getpid()}.npz")
    np.savez(pacote, voz=estilo)
    try:
        motor = Kokoro.from_session(sessao, pacote)
        # O NpzFile mantém o arquivo aberto (no Windows impede apagar): fecha já.
        if hasattr(motor.voices, "close"):
            motor.voices.close()
    finally:
        try:
            os.remove(pacote)
        except OSError:
            pass
    amostras, taxa = motor.create(texto, voice=estilo, speed=velocidade, lang=IDIOMA_PT_BR)
    return np.asarray(amostras, dtype=np.float32).ravel(), int(taxa)


def _gravar_wav(saida: str, amostras, taxa: int) -> None:
    """Grava WAV mono PCM 16 bits com o módulo wave (sem soundfile)."""
    import wave

    import numpy as np

    pcm = np.clip(np.asarray(amostras, dtype=np.float32) * 32767.0, -32768, 32767).astype("<i2")
    with wave.open(saida, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(taxa)
        wav.writeframes(pcm.tobytes())


def _nome_legivel(id_voz: str) -> str:
    """Converte id em forma legível: separa por _ ou - e capitaliza (pf_dora → 'Pf Dora')."""
    partes = []
    atual = ""
    for caractere in id_voz:
        if caractere in "_-":
            if atual:
                partes.append(atual)
                atual = ""
        else:
            atual += caractere
    if atual:
        partes.append(atual)
    return " ".join(parte.capitalize() for parte in partes if parte) or id_voz


def _sintetizar(pedido: dict) -> dict:
    """Roda a síntese com o Kokoro ONNX local e grava WAV 24 kHz mono em `saida`."""
    texto = _campo(pedido, "texto")
    voz = _campo(pedido, "voz")
    saida = _campo(pedido, "saida")
    if not texto:
        return {"ok": False, "erro": 'O campo "texto" é obrigatório.', "sugestao": "Descreva o texto da fala da cena."}
    if not voz:
        return {"ok": False, "erro": 'O campo "voz" é obrigatório.', "sugestao": "Escolha uma voz válida na tela Voz."}
    if not saida:
        return {"ok": False, "erro": 'O campo "saida" é obrigatório.', "sugestao": "Informe o caminho do arquivo WAV de saída."}

    velocidade = pedido.get("velocidade", 1.0)
    if isinstance(velocidade, bool) or not isinstance(velocidade, (int, float)) or not 0.5 <= velocidade <= 2.0:
        return {"ok": False, "erro": "O campo \"velocidade\" deve ser um número entre 0.5 e 2.0.", "sugestao": "Use uma velocidade entre 0.5 e 2.0 (padrão 1.0)."}

    pesos = _campo(pedido, "pesos")
    modelo = _localizar_modelo(pesos)
    if not _motor_disponivel(pesos) or not modelo:
        return {"ok": False, "erro": ERRO_MOTOR, "sugestao": SUGESTAO_MOTOR}

    try:
        estilo = _carregar_estilo(pesos, voz)
    except FileNotFoundError as erro:
        componente = os.path.splitext(os.path.basename(str(erro.args[0] if erro.args else voz)))[0]
        return {"ok": False, "erro": f"Voz '{componente}' não encontrada nos pesos do Kokoro.", "sugestao": "Escolha uma voz válida na tela Voz."}
    except (OSError, ValueError) as erro:
        detalhe = str(erro) if isinstance(erro, ValueError) else f"Voz '{voz}' não encontrada nos pesos do Kokoro."
        return {"ok": False, "erro": detalhe, "sugestao": "Escolha uma voz válida na tela Voz."}

    # Import do motor apenas dentro de _gerar_audio: o módulo carrega sem kokoro_onnx.
    try:
        pasta_saida = os.path.dirname(os.path.abspath(saida)) or "."
        os.makedirs(pasta_saida, exist_ok=True)
        amostras, taxa = _gerar_audio(modelo, estilo, texto, pasta_saida, float(velocidade))
        if len(amostras) == 0:
            return {"ok": False, "erro": ERRO_AUDIO_VAZIO, "sugestao": SUGESTAO_AUDIO_VAZIO}
        _gravar_wav(saida, amostras, taxa or TAXA_AMOSTRAGEM)
    except Exception:  # qualquer falha de síntese → ok:false pt-BR
        return {"ok": False, "erro": ERRO_SINTESE, "sugestao": SUGESTAO_SINTESE}
    return {"ok": True}


def _vozes(pedido: dict) -> dict:
    """Lista pesos/voices/*.bin → [{"id","nome"}]; sem pasta → vozes vazias."""
    pesos = _campo(pedido, "pesos")
    pasta_vozes = os.path.join(pesos, "voices") if pesos else ""
    lista = []
    if pasta_vozes and os.path.isdir(pasta_vozes):
        for arquivo in sorted(glob.glob(os.path.join(pasta_vozes, "*.bin"))):
            identificador = os.path.splitext(os.path.basename(arquivo))[0]
            lista.append({"id": identificador, "nome": _nome_legivel(identificador)})
    return {"ok": True, "vozes": lista}


def agir(pedido: dict | None) -> dict:
    """Despacha a ação do pedido para o corpo JSON de resposta."""
    if pedido is None:
        return {"ok": False, "erro": ERRO_JSON, "sugestao": SUGESTAO_JSON}
    acao = pedido.get("acao")
    if acao == "sintetizar":
        return _sintetizar(pedido)
    if acao == "vozes":
        return _vozes(pedido)
    valor = acao if isinstance(acao, str) else repr(acao)
    return {"ok": False, "erro": f"Ação desconhecida: '{valor}'.", "sugestao": "Use acao 'sintetizar' ou 'vozes'."}


def main() -> int:
    corpo = agir(ler_entrada())
    print(json.dumps(corpo, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as erro:  # rede de segurança: nunca lança para fora
        print(json.dumps(
            {"ok": False, "erro": str(erro) or "Erro inesperado na ponte TTS.", "sugestao": SUGESTAO_SINTESE},
            ensure_ascii=False,
        ))
        sys.exit(0)
