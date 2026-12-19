; Custom NSIS include (electron-builder.yml nsis.include), for app-builder-lib 26.x templates.
;
; Goal: when the app runs this installer as an update ("Restart to update" calls
; quitAndInstall(false, true), which starts it with `--updated --force-run`, no /S), the user sees
; only the progress window: no page waits for a click, and the app starts again by itself.
; A fresh install (no --updated) is unchanged: install-mode page, folder page, finish page with
; "Run StreamSecurityGuard".
;
; What the stock assisted installer (assistedInstaller.nsh) shows with --updated, and the fix:
;   license page       - none configured (and skipped when updated by skipPageIfUpdated)
;   PAGE_INSTALL_MODE  - NOT skipped when updated: its pre function aborts only for /allusers,
;                        /currentuser, or $isForceMachineInstall / $isForceCurrentInstall set by
;                        the customInstallMode macro below.
;   MUI_PAGE_DIRECTORY - skipped when updated (skipPageIfUpdated)
;   MUI_PAGE_INSTFILES - the progress window. MUI_PAGE_FINISH being in the script makes MUI call
;                        SetAutoClose true, so it moves on by itself when done.
;   MUI_PAGE_FINISH    - NOT skipped when updated, and a non-silent assisted install starts the
;                        app only from its "Run" checkbox (installSection.nsh runs the app for
;                        --force-run only together with /S). Replaced by customFinishPage below.

; Updating: keep the existing install mode without asking (per-user, the only mode this app
; offers without admin rights; per-machine only for an install that is per-machine already).
!macro customInstallMode
  ${if} ${isUpdated}
    ${if} $hasPerMachineInstallation == "1"
    ${andIf} $hasPerUserInstallation == "0"
      StrCpy $isForceMachineInstall "1"
    ${else}
      StrCpy $isForceCurrentInstall "1"
    ${endif}
  ${endif}
!macroend

; The stock finish page (same StartApp and "Run" checkbox as assistedInstaller.nsh), plus a pre
; function: when updating, start the app (for --force-run) and skip the page, which ends the
; installer right after the progress window.
!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function SkipFinishPageIfUpdated
    ${if} ${isUpdated}
      ${if} ${isForceRun}
        ; Same as installSection.nsh's doStartApp: hide first, so the app opens in front.
        HideWindow
        Call StartApp
      ${endif}
      Abort
    ${endif}
  FunctionEnd

  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipFinishPageIfUpdated
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !insertmacro MUI_PAGE_FINISH
!macroend
