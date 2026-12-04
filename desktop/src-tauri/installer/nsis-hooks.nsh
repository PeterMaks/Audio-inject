BrandingText "FLAC Meta Injector Studio • Bit-Perfect Audio Tagging"

!macro NSIS_HOOK_PREINSTALL
  nsExec::ExecToLog 'taskkill /F /IM flac-bridge.exe /T'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::ExecToLog 'taskkill /F /IM flac-bridge.exe /T'
!macroend