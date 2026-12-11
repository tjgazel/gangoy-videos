# vozes-automaticas 2.1 . Medidor de voz (design D1).
# Uso: python medir_voz.py <wav>
# Stdout: so um JSON {"f0_mediana_hz": number|null, "f0_variacao_st": number|null, "mfcc": [38 numeros], "duracao_s": number}.
# f0_variacao_st = intervalo interquartil do F0 em semitons (entonacao).
# Logs e erros vao para o stderr. O Python embutido ignora o PYTHONPATH: a pasta de pacotes
# chega em GANGOY_VOZ_LOCAL_SITE e entra no sys.path antes dos imports.
# Medida: audio a 16 kHz mono, trim(top_db=30), F0 = mediana do pyin (60 a 600 Hz) nos quadros
# com voz, MFCC de 20 coeficientes sem o 0 (19) -> media e desvio = 38 numeros.
import json
import os
import sys


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def main():
    args = sys.argv[1:]
    if len(args) != 1:
        log('uso: medir_voz.py <wav>')
        return 2
    site = os.environ.get('GANGOY_VOZ_LOCAL_SITE')
    if site:
        sys.path.insert(0, site)

    import librosa
    import numpy as np

    y, sr = librosa.load(args[0], sr=16000, mono=True)
    y, _ = librosa.effects.trim(y, top_db=30)
    if y.size < 2048:
        log('audio curto demais para medir')
        return 1
    f0, voz, _ = librosa.pyin(y, fmin=60, fmax=600, sr=sr)
    com_voz = f0[voz & ~np.isnan(f0)]
    f0_mediana = round(float(np.median(com_voz)), 2) if com_voz.size else None
    f0_variacao = None
    if com_voz.size >= 4:
        st = 12 * np.log2(com_voz)
        f0_variacao = round(float(np.percentile(st, 75) - np.percentile(st, 25)), 2)
    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=20)[1:]
    medidas = [float(v) for v in np.concatenate([mfcc.mean(axis=1), mfcc.std(axis=1)])]
    corpo = {'f0_mediana_hz': f0_mediana, 'f0_variacao_st': f0_variacao, 'mfcc': medidas, 'duracao_s': round(float(y.size / sr), 2)}
    sys.stdout.write(json.dumps(corpo))
    sys.stdout.flush()
    return 0


if __name__ == '__main__':
    sys.exit(main())
