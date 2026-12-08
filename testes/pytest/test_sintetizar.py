"""F3 · T-3 · Testes da ponte TTS (ferramentas/tts/sintetizar.py).

Executa o script Python via subprocess (mesmo padrão da ponte: stdin JSON →
stdout JSON) e cobre os casos do contrato com backend/modulos/servico_tts.ts.
"""
import json
import os
import subprocess
import sys

SCRIPT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'ferramentas', 'tts', 'sintetizar.py'))


def rodar(corpo_entrada: str | dict) -> dict:
    """Passa o JSON pela stdin do script e devolve o corpo JSON da stdout."""
    payload = corpo_entrada if isinstance(corpo_entrada, str) else json.dumps(corpo_entrada)
    r = subprocess.run([sys.executable, SCRIPT], input=payload, capture_output=True, text=True, timeout=30)
    return json.loads(r.stdout)


def test_json_invalido():
    corpo = rodar("{isso nao é json")
    assert corpo["ok"] is False
    assert isinstance(corpo.get("erro"), str) and corpo["erro"]
    assert isinstance(corpo.get("sugestao"), str) and corpo["sugestao"]


def test_acao_desconhecida():
    corpo = rodar({"acao": "x", "texto": "a", "voz": "b", "saida": "c", "pesos": "p"})
    assert corpo["ok"] is False


def test_sintetizar_sem_texto():
    corpo = rodar({"acao": "sintetizar", "voz": "pf_dora", "saida": "x", "pesos": "p"})
    assert corpo["ok"] is False
    assert "texto" in corpo["erro"]


def test_sintetizar_sem_voz():
    corpo = rodar({"acao": "sintetizar", "texto": "olá", "saida": "x", "pesos": "p"})
    assert corpo["ok"] is False
    assert "voz" in corpo["erro"]


def test_sintetizar_sem_saida():
    corpo = rodar({"acao": "sintetizar", "texto": "olá", "voz": "pf_dora", "pesos": "p"})
    assert corpo["ok"] is False
    assert "saida" in corpo["erro"]


def test_sintetizar_motor_ausente(tmp_path):
    corpo = rodar({"acao": "sintetizar", "texto": "olá", "voz": "pf_dora", "saida": str(tmp_path / "a.wav"), "pesos": str(tmp_path)})
    assert corpo["ok"] is False
    assert ("instalado" in corpo["erro"]) or ("pesos" in corpo["erro"])
    assert isinstance(corpo.get("sugestao"), str) and corpo["sugestao"]


def test_vozes_ausente(tmp_path):
    corpo = rodar({"acao": "vozes", "pesos": str(tmp_path)})
    assert corpo["ok"] is True
    assert corpo["vozes"] == []


def test_vozes_presente(tmp_path):
    (tmp_path / "voices").mkdir()
    (tmp_path / "voices" / "pf_dora.bin").write_bytes(b"")
    (tmp_path / "voices" / "pm_alex.bin").write_bytes(b"")
    corpo = rodar({"acao": "vozes", "pesos": str(tmp_path)})
    assert corpo["ok"] is True
    ids = [v["id"] for v in corpo["vozes"]]
    assert "pf_dora" in ids
    assert "pm_alex" in ids
    for v in corpo["vozes"]:
        assert isinstance(v["nome"], str) and v["nome"]


# --- 1.0a/1.0b: testes unitários das funções internas, com fakes (sem modelo real) ---
import importlib.util
import wave

import numpy as np
import pytest


def _modulo():
    """Importa o sintetizar.py como módulo (sem executar o main)."""
    spec = importlib.util.spec_from_file_location("sintetizar_mod", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_motor_disponivel_em_subpasta(tmp_path):
    (tmp_path / "onnx").mkdir()
    (tmp_path / "onnx" / "model.onnx").write_bytes(b"x")
    mod = _modulo()
    assert mod._motor_disponivel(str(tmp_path)) is True
    assert mod._localizar_modelo(str(tmp_path)) == str(tmp_path / "onnx" / "model.onnx")


def test_motor_indisponivel_sem_onnx(tmp_path):
    (tmp_path / "voices").mkdir()
    (tmp_path / "voices" / "pf_dora.bin").write_bytes(b"")
    mod = _modulo()
    assert mod._motor_disponivel(str(tmp_path)) is False


def test_codigo_idioma_pt_br():
    # D15: a síntese usa o G2P do espeak (kokoro_onnx), cujo código pt-BR é "pt-br"
    assert _modulo().IDIOMA_PT_BR == "pt-br"


def test_carregar_voz_bin(tmp_path):
    (tmp_path / "voices").mkdir()
    np.arange(510 * 256, dtype=np.float32).tofile(tmp_path / "voices" / "pf_dora.bin")
    estilo = _modulo()._carregar_voz(str(tmp_path), "pf_dora")
    assert estilo.shape == (510, 1, 256)
    assert estilo.dtype == np.float32


def test_carregar_voz_inexistente_ou_invalida(tmp_path):
    mod = _modulo()
    with pytest.raises(FileNotFoundError):
        mod._carregar_voz(str(tmp_path), "pf_dora")
    with pytest.raises(ValueError):
        mod._carregar_voz(str(tmp_path), "../pf_dora")


def _preparar_pesos(tmp_path):
    (tmp_path / "onnx").mkdir()
    (tmp_path / "onnx" / "model.onnx").write_bytes(b"x")
    (tmp_path / "voices").mkdir()
    np.zeros(510 * 256, dtype=np.float32).tofile(tmp_path / "voices" / "pf_dora.bin")


def test_sintetizar_grava_wav_com_audio_fake(tmp_path, monkeypatch):
    _preparar_pesos(tmp_path)
    mod = _modulo()
    chamadas = {}

    def gerar_fake(modelo, estilo, texto, pasta_tmp, velocidade=1.0):
        chamadas.update(modelo=modelo, forma=estilo.shape, texto=texto)
        return np.full(24000, 0.5, dtype=np.float32), 24000

    monkeypatch.setattr(mod, "_gerar_audio", gerar_fake)
    saida = tmp_path / "out" / "voz.wav"
    corpo = mod.agir({"acao": "sintetizar", "texto": "olá", "voz": "pf_dora", "saida": str(saida), "pesos": str(tmp_path)})
    assert corpo == {"ok": True}
    assert chamadas["modelo"].endswith("model.onnx") and chamadas["forma"] == (510, 1, 256)
    with wave.open(str(saida), "rb") as wav:
        assert wav.getframerate() == 24000 and wav.getnchannels() == 1 and wav.getsampwidth() == 2
        assert wav.getnframes() == 24000


def test_sintetizar_audio_vazio_vira_erro(tmp_path, monkeypatch):
    _preparar_pesos(tmp_path)
    mod = _modulo()
    monkeypatch.setattr(mod, "_gerar_audio", lambda *a: (np.zeros(0, dtype=np.float32), 24000))
    saida = tmp_path / "voz.wav"
    corpo = mod.agir({"acao": "sintetizar", "texto": "olá", "voz": "pf_dora", "saida": str(saida), "pesos": str(tmp_path)})
    assert corpo["ok"] is False and "áudio" in corpo["erro"]
    assert not saida.exists()


def test_sintetizar_voz_inexistente(tmp_path):
    _preparar_pesos(tmp_path)
    corpo = _modulo().agir({"acao": "sintetizar", "texto": "olá", "voz": "pm_nada", "saida": str(tmp_path / "v.wav"), "pesos": str(tmp_path)})
    assert corpo["ok"] is False and "pm_nada" in corpo["erro"]


# --- Voz misturada (vozes-femininas, tarefa 1.1) ---

def _modulo():
    import importlib.util
    spec = importlib.util.spec_from_file_location("sintetizar_ponte", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _pesos_falsos(tmp_path, vozes: dict):
    import pytest
    np = pytest.importorskip("numpy")
    pasta = tmp_path / "pesos"
    (pasta / "voices").mkdir(parents=True)
    (pasta / "model.onnx").write_bytes(b"falso")
    for nome, valor in vozes.items():
        np.full((4, 1, 256), valor, dtype=np.float32).tofile(str(pasta / "voices" / f"{nome}.bin"))
    return str(pasta)


def test_estilo_misturado_media_ponderada(tmp_path):
    import pytest
    np = pytest.importorskip("numpy")
    pesos = _pesos_falsos(tmp_path, {"voz_a": 1.0, "voz_b": 5.0})
    estilo = _modulo()._carregar_estilo(pesos, "voz_a:75+voz_b:25")
    assert estilo.dtype == np.float32 and estilo.shape == (4, 1, 256)
    assert np.allclose(estilo, 0.75 * 1.0 + 0.25 * 5.0)


def test_estilo_id_simples_igual_ao_atual(tmp_path):
    import pytest
    np = pytest.importorskip("numpy")
    pesos = _pesos_falsos(tmp_path, {"voz_a": 2.0})
    mod = _modulo()
    assert np.array_equal(mod._carregar_estilo(pesos, "voz_a"), mod._carregar_voz(pesos, "voz_a"))


def test_estilo_pesos_invalidos(tmp_path):
    import pytest
    pytest.importorskip("numpy")
    pesos = _pesos_falsos(tmp_path, {"a": 1.0, "b": 2.0})
    mod = _modulo()
    for ruim in ["a:0+b:5", "a:-1+b:5", "a:1.5+b:5", "a:x+b:5", "a:", ":5", "a:5+", "a:5+b", "a:5:6"]:
        with pytest.raises(ValueError):
            mod._carregar_estilo(pesos, ruim)


def test_sintetizar_componente_ausente(tmp_path):
    pesos = _pesos_falsos(tmp_path, {"voz_a": 1.0})
    saida = tmp_path / "saida.wav"
    corpo = rodar({"acao": "sintetizar", "texto": "olá", "voz": "voz_a:60+xx_nada:40", "saida": str(saida), "pesos": pesos})
    assert corpo["ok"] is False
    assert "xx_nada" in corpo["erro"]
    assert corpo.get("sugestao")
    assert not saida.exists()


def _pedido_velocidade(tmp_path, **extra):
    return {"acao": "sintetizar", "texto": "olá", "voz": "pf_dora", "saida": str(tmp_path / "v.wav"), "pesos": str(tmp_path), **extra}


def test_velocidade_repassada_ao_motor(tmp_path, monkeypatch):
    _preparar_pesos(tmp_path)
    mod = _modulo()
    recebidas = []

    def gerar_fake(modelo, estilo, texto, pasta_tmp, velocidade=1.0):
        recebidas.append(velocidade)
        return np.full(2400, 0.5, dtype=np.float32), 24000

    monkeypatch.setattr(mod, "_gerar_audio", gerar_fake)
    assert mod.agir(_pedido_velocidade(tmp_path, velocidade=0.84)) == {"ok": True}
    assert mod.agir(_pedido_velocidade(tmp_path)) == {"ok": True}
    assert recebidas == [0.84, 1.0]


@pytest.mark.parametrize("valor", [0.4, 2.5, "rápido", True])
def test_velocidade_invalida_vira_erro(tmp_path, monkeypatch, valor):
    _preparar_pesos(tmp_path)
    mod = _modulo()
    monkeypatch.setattr(mod, "_gerar_audio", lambda *a: (np.full(10, 0.5, dtype=np.float32), 24000))
    corpo = mod.agir(_pedido_velocidade(tmp_path, velocidade=valor))
    assert corpo["ok"] is False and "velocidade" in corpo["erro"]
