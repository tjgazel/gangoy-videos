# vozes-gratis 3.2 . Transcritor da checagem de pronuncia (design D5).
# Uso: python transcrever.py [--segmentos | --palavras [--idioma pt]] <pasta_modelo_whisper> <arquivo> <ffmpeg>
# Stdout: so um JSON {"texto": ...}. Logs e erros vao para o stderr.
# Com --segmentos (estudar-referencias D4, em qualquer posicao): idioma
# automatico e {"texto", "idioma", "segmentos": [{"inicio", "fim", "texto"}]},
# tempos em segundos com 2 casas. Aceita video direto (o ffmpeg decodifica).
# Com --palavras (narracao-primeiro D2): {"texto", "palavras": [{"inicio", "fim", "texto"}]},
# tempo por palavra (word_timestamps) em segundos com 2 casas; --idioma (padrao pt).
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
    args = sys.argv[1:]
    com_segmentos = '--segmentos' in args
    com_palavras = '--palavras' in args
    idioma = 'pt'
    if '--idioma' in args:
        i = args.index('--idioma')
        if i + 1 >= len(args):
            log('--idioma pede o codigo do idioma')
            return 2
        idioma = args[i + 1]
        del args[i:i + 2]
    args = [a for a in args if a not in ('--segmentos', '--palavras')]
    if len(args) != 3:
        log('uso: transcrever.py [--segmentos | --palavras [--idioma pt]] <modelo_whisper> <arquivo> <ffmpeg>')
        return 2
    modelo, wav, ffmpeg = args[0], args[1], args[2]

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
    if com_palavras:
        segmentos, _ = m.transcribe(audio, language=idioma, beam_size=5, word_timestamps=True)
        palavras = []
        textos = []
        anterior = 0.0
        for s in segmentos:
            textos.append(s.text.strip())
            for w in (s.words or []):
                texto = w.word.strip()
                if not texto:
                    continue
                inicio = max(anterior, round(float(w.start), 2))
                fim = max(inicio, round(float(w.end), 2))
                palavras.append({'inicio': inicio, 'fim': fim, 'texto': texto})
                anterior = inicio
        corpo = {'texto': ' '.join(t for t in textos if t), 'palavras': palavras}
        sys.stdout.write(json.dumps(corpo, ensure_ascii=False))
        sys.stdout.flush()
        return 0

    if not com_segmentos:
        segmentos, _ = m.transcribe(audio, language='pt', beam_size=5)
        texto = ' '.join(s.text.strip() for s in segmentos).strip()
        sys.stdout.write(json.dumps({'texto': texto}, ensure_ascii=False))
        sys.stdout.flush()
        return 0

    segmentos, info = m.transcribe(audio, language=None, beam_size=5)
    lista = []
    for s in segmentos:
        inicio = round(float(s.start), 2)
        fim = max(inicio, round(float(s.end), 2))
        lista.append({'inicio': inicio, 'fim': fim, 'texto': s.text.strip()})
    texto = ' '.join(x['texto'] for x in lista).strip()
    corpo = {'texto': texto, 'idioma': info.language or '', 'segmentos': lista}
    sys.stdout.write(json.dumps(corpo, ensure_ascii=False))
    sys.stdout.flush()
    return 0


if __name__ == '__main__':
    sys.exit(main())
