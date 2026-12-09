# estudar-referencias 1.2 · Roda o yt-dlp a partir do site próprio (design D1).
# O Python embutido ignora PYTHONPATH (._pth): o site vem em GANGOY_DOWNLOAD_SITE
# e entra no sys.path antes do import. Os argumentos passam direto ao yt-dlp.
import os
import sys

site = os.environ.get('GANGOY_DOWNLOAD_SITE')
if site:
    sys.path.insert(0, site)

import yt_dlp  # noqa: E402

if __name__ == '__main__':
    yt_dlp.main(sys.argv[1:])
