# vozes-gratis 3.2 . Transcritor da checagem de pronuncia (design D5).
# Uso: python transcrever.py <pasta_modelo_whisper> <arquivo.wav> <ffmpeg>
# Stdout: so um JSON {"texto": ...}. Logs e erros vao para o stderr.
# O Python embutido ignora o PYTHONPATH (python311._pth): a pasta de pacotes
# chega em GANGOY_VOZ_LOCAL_SITE e entra no sys.path antes dos imports.
# O audio e decodificado pelo ffmpeg (f32le, mono, 16 kHz) porque o PyAV 19 e
# incompativel; roda na CPU com int8, sem usar VRAM.
import json
import os
import subprocess
import sys


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def main():
    if len(sys.argv) != 4:
        log('uso: transcrever.py <modelo_whisper> <arquivo.wav> <ffmpeg>')
        return 2
    modelo, wav, ffmpeg = sys.argv[1], sys.argv[2], sys.argv[3]

    site = os.environ.get('GANGOY_VOZ_LOCAL_SITE')
    if site:
        sys.path.insert(0, site)

    import numpy as np
    from faster_whisper import WhisperModel

    log('decodificando ' + wav)
    bruto = subprocess.run(
        [ffmpeg, '-v', 'error', '-i', wav, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'],
        capture_output=True,
    )
    if bruto.returncode != 0:
        log('ffmpeg falhou: ' + bruto.stderr.decode('utf-8', 'replace').strip())
        return 1
    audio = np.frombuffer(bruto.stdout, dtype=np.float32)

    log('carregando o whisper de ' + modelo)
    m = WhisperModel(modelo, device='cpu', compute_type='int8')
    segmentos, _ = m.transcribe(audio, language='pt', beam_size=5)
    texto = ' '.join(s.text.strip() for s in segmentos).strip()

    sys.stdout.write(json.dumps({'texto': texto}, ensure_ascii=False))
    sys.stdout.flush()
    return 0


if __name__ == '__main__':
    sys.exit(main())
