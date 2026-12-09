# vozes-gratis 2.3 - Motor residente do VoxCPM2 (design D2), conduzido por
# backend/modulos/motor_voxcpm.ts. Protocolo: uma linha JSON por comando no
# stdin e uma linha JSON por resposta no stdout; logs e barras de progresso
# vão para o stderr.
#   {"cmd":"carregar","modelo":<pasta>}  -> {"ok":true} | {"ok":false,"erro":...}
#   {"cmd":"sintetizar","id":n,"texto":...,"descricao"?,"referencia"?,
#    "transcricao_referencia"?,"semente":int,"saida":<wav>}
#       -> {"id":n,"ok":true,"saida":...,"duracao_s":...} | {"id":n,"ok":false,"erro":...}
#   {"cmd":"cancelar"} -> {"cancelado":true} (na hora, se ocioso; ao fim da geração, se ocupado)
# O Python embutido ignora PYTHONPATH (python311._pth): a pasta isolada de
# pacotes chega em GANGOY_VOZ_LOCAL_SITE e entra no sys.path antes do voxcpm.
# A GPU vem do CUDA_VISIBLE_DEVICES do processo. O WAV sai na taxa nativa
# (48 kHz); a normalização para 24 kHz é feita no TypeScript.
import json
import os
import queue
import sys
import threading
import time

# Só o JSON vai para o stdout real; qualquer print das bibliotecas vai para o stderr.
_SAIDA = sys.stdout
sys.stdout = sys.stderr
_trava_saida = threading.Lock()

SITE = os.environ.get('GANGOY_VOZ_LOCAL_SITE')
if SITE:
    sys.path.insert(0, SITE)

_estado = {'tts': None, 'ocupado': False, 'cancelar': False}
_trava_estado = threading.Lock()
_fila = queue.Queue()


def responder(obj):
    with _trava_saida:
        _SAIDA.write(json.dumps(obj, ensure_ascii=False) + '\n')
        _SAIDA.flush()


def log(*partes):
    print(*partes, file=sys.stderr, flush=True)


def carregar(cmd):
    from voxcpm import VoxCPM  # import tardio: falha vira {"ok":false}
    modelo = cmd.get('modelo')
    if not modelo or not os.path.isdir(modelo):
        return {'ok': False, 'erro': 'Pasta do modelo VoxCPM2 não encontrada: %s' % modelo}
    t0 = time.time()
    _estado['tts'] = VoxCPM.from_pretrained(modelo, load_denoiser=False, optimize=False,
                                           local_files_only=True, device='cuda')
    log('modelo carregado em %.1f s' % (time.time() - t0))
    return {'ok': True}


def sintetizar(cmd):
    import soundfile as sf
    import torch
    tts = _estado['tts']
    ident = cmd.get('id')
    if tts is None:
        return {'id': ident, 'ok': False, 'erro': 'O modelo não foi carregado.'}
    texto = cmd.get('texto') or ''
    if not texto.strip():
        return {'id': ident, 'ok': False, 'erro': 'Texto vazio.'}
    saida = cmd['saida']
    kwargs = {'cfg_value': 2.0, 'inference_timesteps': 25}
    referencia = cmd.get('referencia')
    if referencia:
        # Voz clonada: com transcrição, usa também o modo de continuação.
        kwargs['reference_wav_path'] = referencia
        transcricao = cmd.get('transcricao_referencia')
        if transcricao:
            kwargs['prompt_wav_path'] = referencia
            kwargs['prompt_text'] = transcricao
    elif cmd.get('descricao'):
        # Voz desenhada: a descrição entre parênteses antes do texto.
        texto = '(%s)%s' % (cmd['descricao'], texto)
    # generate() não recebe seed: a semente vale para a próxima geração.
    torch.manual_seed(int(cmd.get('semente', 0)))
    t0 = time.time()
    wav = tts.generate(text=texto, **kwargs)
    taxa = tts.tts_model.sample_rate
    if _estado['cancelar']:
        return {'id': ident, 'ok': False, 'cancelado': True}
    pasta = os.path.dirname(saida)
    if pasta:
        os.makedirs(pasta, exist_ok=True)
    sf.write(saida, wav, taxa)
    duracao = len(wav) / float(taxa)
    log('cena %s: %.1f s de áudio em %.1f s' % (ident, duracao, time.time() - t0))
    return {'id': ident, 'ok': True, 'saida': saida, 'duracao_s': round(duracao, 3)}


def _linhas_stdin():
    # No Windows, uma thread parada num ReadFile síncrono do pipe de stdin trava o
    # carregamento de DLLs nas outras threads (o import do numpy/torch nunca termina).
    # Por isso o pipe é consultado com PeekNamedPipe e só é lido quando há dados.
    if os.name != 'nt':
        yield from sys.stdin
        return
    import ctypes
    import msvcrt
    from ctypes import wintypes
    kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel32.PeekNamedPipe.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD,
                                       ctypes.c_void_p, ctypes.POINTER(wintypes.DWORD), ctypes.c_void_p]
    kernel32.PeekNamedPipe.restype = wintypes.BOOL
    fd = sys.stdin.fileno()
    handle = msvcrt.get_osfhandle(fd)
    pendente = b''
    while True:
        disponivel = wintypes.DWORD(0)
        if not kernel32.PeekNamedPipe(handle, None, 0, None, ctypes.byref(disponivel), None):
            break  # pipe fechado: o app encerrou o motor
        if disponivel.value == 0:
            time.sleep(0.05)
            continue
        pendente += os.read(fd, disponivel.value)
        while b'\n' in pendente:
            linha, pendente = pendente.split(b'\n', 1)
            yield linha.decode('utf-8', errors='replace')
    if pendente.strip():
        yield pendente.decode('utf-8', errors='replace')


def ler_stdin():
    # Thread de leitura: o cancelar precisa ser lido mesmo com a GPU ocupada.
    for linha in _linhas_stdin():
        linha = linha.strip()
        if not linha:
            continue
        try:
            cmd = json.loads(linha)
        except ValueError:
            log('linha ignorada (JSON inválido): %s' % linha[:200])
            continue
        if cmd.get('cmd') == 'cancelar':
            with _trava_estado:
                if _estado['ocupado']:
                    _estado['cancelar'] = True
                    continue
            responder({'cancelado': True})
            continue
        with _trava_estado:
            _estado['ocupado'] = True
        _fila.put(cmd)
    _fila.put(None)  # stdin fechou: o app encerrou o motor


def main():
    threading.Thread(target=ler_stdin, daemon=True).start()
    while True:
        cmd = _fila.get()
        if cmd is None:
            break
        nome = cmd.get('cmd')
        try:
            if nome == 'carregar':
                resposta = carregar(cmd)
            elif nome == 'sintetizar':
                resposta = sintetizar(cmd)
            else:
                resposta = {'id': cmd.get('id'), 'ok': False, 'erro': 'Comando desconhecido: %s' % nome}
        except Exception as e:  # noqa: BLE001 - toda falha volta como JSON
            resposta = {'id': cmd.get('id'), 'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)}
        with _trava_estado:
            cancelado = _estado['cancelar']
            _estado['cancelar'] = False
            _estado['ocupado'] = not _fila.empty()
        if cancelado:
            resposta['cancelado'] = True
        if resposta.get('id') is None:
            resposta.pop('id', None)
        responder(resposta)


if __name__ == '__main__':
    main()
