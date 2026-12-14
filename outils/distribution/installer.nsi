; Dérush • installation personnelle, sans élévation de droits ni modification du PATH.
Unicode true
RequestExecutionLevel user
ManifestDPIAware true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"
!define CLE "Software\Microsoft\Windows\CurrentVersion\Uninstall\IABAI.Derush"
!define MUI_ICON "${TRAVAIL}/contenu/app/public/marque/derush.ico"
!define MUI_UNICON "${MUI_ICON}"
Name "Dérush"
Caption "Dérush ${VERSION} par IABAI"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\Derush"
SetCompressor /SOLID lzma
SetCompressorDictSize 32
ShowInstDetails nevershow
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Dérush"
VIAddVersionKey "CompanyName" "IABAI · YABAÏ"
VIAddVersionKey "FileDescription" "Installer Dérush"
VIAddVersionKey "LegalCopyright" "© IABAI · YABAÏ"
VIAddVersionKey "FileVersion" "${VERSION}"

!define MUI_WELCOMEPAGE_TITLE "Bienvenue dans Dérush"
!define MUI_WELCOMEPAGE_TEXT "Monte tes vidéos avec ton IA. Dérush restera gratuit et open source.$\r$\n$\r$\nCet installateur reconnaît ton PC (Intel, AMD ou ARM) et pose la version ${VERSION} qui lui convient, pour ton compte Windows, avec un raccourci dans Démarrer. Tes projets et tes réglages restent dans ton dossier personnel.$\r$\n$\r$\nAu premier lancement, une connexion Internet peut être nécessaire pour préparer les outils vidéo."
!define MUI_WELCOMEPAGE_NEXTBUTTON "Installer"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Dérush est installé"
!define MUI_FINISHPAGE_TEXT "Retrouve Dérush dans le menu Démarrer. Essaie le montage « Japon en train » sans compte ou choisis ton IA dans Connexions."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Derush.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Ouvrir Dérush"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Ajouter un raccourci sur le Bureau"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION bureau
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

!macro verifierFerme
  System::Call 'kernel32::OpenMutexW(i 0x100000,i0,w "Local\Derush.IABAI.EnCours")p.r0'
  ${If} $0 != 0
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_OK|MB_ICONEXCLAMATION "Quitte Dérush avant de continuer. Tes projets resteront en place." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend

Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Derush"
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP|MB_OK "Dérush a besoin de Windows 10 ou plus récent." /SD IDOK
    Abort
  ${EndIf}
  ; Le même fichier pour tous les PC. Il regarde le vrai processeur, pas celui que Windows imite pour ce programme.
  ${If} ${IsNativeARM64}
    ${IfNot} ${AtLeastBuild} 22000
      MessageBox MB_ICONSTOP|MB_OK "Sur un PC ARM, Dérush a besoin de Windows 11 ou plus récent." /SD IDOK
      Abort
    ${EndIf}
  ${Else}
    ${IfNot} ${IsNativeAMD64}
      MessageBox MB_ICONSTOP|MB_OK "Dérush a besoin d’un Windows 64 bits (Intel, AMD ou ARM)." /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
  !insertmacro verifierFerme
  IfFileExists "$INSTDIR\*.*" 0 libre
  IfFileExists "$INSTDIR\app\distribution.json" libre
    MessageBox MB_ICONSTOP|MB_OK "Ce dossier contient déjà d’autres fichiers. Dérush les laisse en place." /SD IDOK
    Abort
  libre:
FunctionEnd

Function bureau
  CreateShortcut "$DESKTOP\Dérush par IABAI.lnk" "$INSTDIR\Derush.exe"
FunctionEnd

Section "Dérush"
  !insertmacro verifierFerme
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${TRAVAIL}/contenu/*"
  ; Sur un PC ARM : le uv de ce processeur, et la marque qui fait prendre à Dérush ses outils vidéo natifs.
  ; Les deux fichiers remplacent ceux du PC x64, aux mêmes endroits : la désinstallation n’a rien de plus à retirer.
  ${If} ${IsNativeARM64}
    SetOutPath "$INSTDIR\moteur"
    File "${TRAVAIL}/arm64/uv.exe"
    SetOutPath "$INSTDIR\app"
    File "${TRAVAIL}/arm64/distribution.json"
    SetOutPath "$INSTDIR"
  ${EndIf}
  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  CreateShortcut "$SMPROGRAMS\Dérush par IABAI.lnk" "$INSTDIR\Derush.exe"
  WriteRegStr HKCU "${CLE}" "DisplayName" "Dérush par IABAI"
  WriteRegStr HKCU "${CLE}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${CLE}" "Publisher" "IABAI · YABAÏ"
  WriteRegStr HKCU "${CLE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CLE}" "DisplayIcon" "$INSTDIR\Derush.exe"
  WriteRegStr HKCU "${CLE}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegDWORD HKCU "${CLE}" "NoModify" 1
  WriteRegDWORD HKCU "${CLE}" "NoRepair" 1
SectionEnd

Function un.onInit
  ${If} $INSTDIR != "$LOCALAPPDATA\Programs\Derush"
    Abort
  ${EndIf}
  !insertmacro verifierFerme
FunctionEnd
Section "Uninstall"
  !insertmacro verifierFerme
  SetShellVarContext current
  Delete "$SMPROGRAMS\Dérush par IABAI.lnk"
  Delete "$DESKTOP\Dérush par IABAI.lnk"
  !include "${TRAVAIL}/retirer.nsh"
  Delete "$INSTDIR\Desinstaller.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${CLE}"
SectionEnd
