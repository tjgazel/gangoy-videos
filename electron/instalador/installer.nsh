; Remoção de arquivos do desinstalador (endurecer-app, D12).
; O electron-builder insere esta macro no lugar da remoção padrão de $INSTDIR.
; - Atualização (${isUpdated}): apaga tudo em $INSTDIR menos ferramentas\ e dados\. Em ferramentas\ ficam
;   Python, ffmpeg, ComfyUI e modelos (GBs); dados\ guarda o ponteiro do workspace. O instalador novo grava os arquivos por cima.
; - Desinstalação de verdade: apaga $INSTDIR inteiro, inclusive ferramentas\ (reinstalável).
;   O workspace (projetos + banco) fica fora da instalação e não é tocado.
; Atenção: quem roda esta macro é o desinstalador da versão JÁ instalada; a proteção vale
; a partir da atualização seguinte à primeira versão que a contém.
!macro customRemoveFiles
  ; Sai de $INSTDIR para que as pastas possam ser removidas.
  SetOutPath $TEMP
  ${if} ${isUpdated}
    Push $R0
    Push $R1
    FindFirst $R0 $R1 "$INSTDIR\*.*"
    gangoy_remover_loop:
      StrCmp $R1 "" gangoy_remover_fim
      StrCmp $R1 "." gangoy_remover_proximo
      StrCmp $R1 ".." gangoy_remover_proximo
      StrCmp $R1 "ferramentas" gangoy_remover_proximo
      StrCmp $R1 "dados" gangoy_remover_proximo
      IfFileExists "$INSTDIR\$R1\*.*" 0 gangoy_remover_arquivo
        RMDir /r "$INSTDIR\$R1"
        Goto gangoy_remover_proximo
      gangoy_remover_arquivo:
        ; O próprio desinstalador pode estar em uso; o erro é ignorado e o novo o substitui.
        Delete "$INSTDIR\$R1"
      gangoy_remover_proximo:
        FindNext $R0 $R1
        Goto gangoy_remover_loop
    gangoy_remover_fim:
    FindClose $R0
    ClearErrors
    Pop $R1
    Pop $R0
  ${else}
    RMDir /r $INSTDIR
  ${endif}
!macroend
