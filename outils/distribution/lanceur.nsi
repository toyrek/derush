; Dérush par IABAI • Lance Node dans le dossier du programme, sans console.
Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "Dérush"
OutFile "${TRAVAIL}/contenu/Derush.exe"
Icon "${TRAVAIL}/contenu/app/public/marque/derush.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Dérush"
VIAddVersionKey "CompanyName" "IABAI · YABAÏ"
VIAddVersionKey "FileDescription" "Dérush par IABAI"
VIAddVersionKey "LegalCopyright" "© IABAI · YABAÏ"
VIAddVersionKey "FileVersion" "${VERSION}"
Section
  SetOutPath "$EXEDIR"
  System::Call 'kernel32::CreateMutexW(p0,i0,w "Local\Derush.IABAI.EnCours")p.r0'
  nsExec::Exec '"$EXEDIR\moteur\node.exe" "$EXEDIR\app\derush.mjs" --app'
  Pop $1
  StrCmp $1 "0" termine
    MessageBox MB_OK|MB_ICONEXCLAMATION "Dérush n’a pas pu démarrer. Vérifie ton installation ou consulte le journal de Dérush dans ton dossier personnel." /SD IDOK
    SetErrorLevel 1
  termine:
SectionEnd
