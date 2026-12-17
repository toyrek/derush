#!/bin/sh
# Dérush par IABAI — installer sur Mac par une commande, sans passer par le navigateur.
#
#   curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.sh | sh
#
# Le script reçoit l'image disque de la dernière version publiée, compare son empreinte SHA-256 à celle de la
# version, pose « Dérush » dans Applications, puis l'ouvre. Il ne demande aucun mot de passe et ne change aucun
# réglage du Mac. Le même fichier va aux puces Apple et Intel.
#
# Pourquoi une commande : tant que Dérush n'est pas notarisé par Apple, macOS refuse la première ouverture d'une
# app reçue par un navigateur (« Élément Dérush non ouvert »), parce que le navigateur marque le fichier comme
# « téléchargé d'internet ». Reçu par curl, le fichier ne porte pas cette marque. Ce script vérifie que le fichier
# est bien celui de la version publiée ; il ne remplace pas la vérification de l'éditeur par Apple.
#
# Avec --telecharger, il s'arrête après la vérification. Avec --sans-ouvrir, il installe sans ouvrir Dérush.
#
# Tout tient dans une fonction appelée à la dernière ligne : un script reçu à moitié ne lance rien.
set -eu

SOURCE="${DERUSH_SOURCE:-https://github.com/toyrek/derush/releases/latest/download}"
GUIDE="https://github.com/toyrek/derush/blob/main/docs/TELECHARGER.md"
SIGNALER="https://github.com/toyrek/derush/issues"
NOM="Derush-macOS.dmg"

dire() { printf '%s\n' "$*"; }
arreter() { printf '%s\n' "$*" >&2; exit 1; }

installer_derush() {
  seulement=0
  ouvrir=1
  for option in "$@"; do
    case "$option" in
      --telecharger) seulement=1 ;;
      --sans-ouvrir) ouvrir=0 ;;
      -h|--help|aide)
        dire "Installe Dérush sur ce Mac (macOS 13 ou plus récent, puce Apple ou Intel)."
        dire "  sh Derush-macOS.sh                 reçoit l'image disque, la vérifie, pose Dérush dans Applications et l'ouvre"
        dire "  sh Derush-macOS.sh --sans-ouvrir   la même chose, sans ouvrir Dérush à la fin"
        dire "  sh Derush-macOS.sh --telecharger   reçoit et vérifie seulement, puis dit où est l'image disque"
        return 0 ;;
      *) arreter "Option inconnue : $option (essaie --help)." ;;
    esac
  done
  if [ "${DERUSH_SANS_OUVRIR:-0}" = "1" ]; then ouvrir=0; fi

  # 1. Un Mac, sous macOS 13 ou plus récent.
  [ "$(uname -s)" = "Darwin" ] || arreter "Ce script installe Dérush sur un Mac. Pour Windows et Linux : $GUIDE"
  systeme="$(sw_vers -productVersion 2>/dev/null || echo 0)"
  majeur="${systeme%%.*}"
  case "$majeur" in "" | *[!0-9]*) majeur=0 ;; esac
  [ "$majeur" -ge 13 ] || arreter "Dérush demande macOS 13 ou plus récent (ce Mac : macOS $systeme)."
  for outil in curl shasum hdiutil ditto awk; do
    command -v "$outil" >/dev/null 2>&1 || arreter "La commande $outil manque sur ce Mac : Dérush ne peut pas être installé par ce script. Le guide : $GUIDE"
  done

  # 2. Où poser Dérush : Applications, sinon le dossier Applications du compte (sans droits d'administrateur).
  if [ -n "${DERUSH_DESTINATION:-}" ]; then destination="$DERUSH_DESTINATION"
  elif [ -w /Applications ]; then destination="/Applications"
  else destination="$HOME/Applications"
  fi
  app="$destination/Dérush.app"
  if [ "$seulement" -eq 0 ] && [ -e "$app" ]; then
    # Seule une application téléchargée se remplace. Celle des sources suit son dossier, mis à jour par Git.
    if [ ! -f "$app/Contents/Resources/app/distribution.json" ]; then
      arreter "« $app » existe déjà et ne vient pas d'un téléchargement : une installation depuis les sources se met à jour dans Connexions → Version. Rien n'a été changé."
    fi
    if pgrep -f "$app/Contents/" >/dev/null 2>&1; then
      arreter "Dérush est ouvert, ou travaille encore en arrière-plan. Quitte-le (menu Dérush → Quitter Dérush), puis relance cette commande."
    fi
  fi

  # 3. Un dossier de travail, retiré à la fin quoi qu'il arrive. L'image est refermée, et l'app en place est rendue
  #    si le remplacement s'est arrêté en route.
  base="${TMPDIR:-/tmp}"
  dossier="$(mktemp -d "${base%/}/derush-installation.XXXXXX")"
  fichier="$dossier/$NOM"
  disque="$dossier/disque"
  garder=0
  monte=0
  nouveau=""
  ancien=""
  ranger() {
    if [ "$monte" -eq 1 ]; then hdiutil detach "$disque" -quiet -force >/dev/null 2>&1 || true; fi
    if [ -n "$nouveau" ] && [ -e "$nouveau" ]; then rm -rf "$nouveau"; fi
    if [ -n "$ancien" ] && [ -e "$ancien" ] && [ ! -e "$app" ]; then mv "$ancien" "$app" || true; fi
    if [ "$garder" -eq 0 ]; then rm -rf "$dossier"; fi
  }
  trap ranger EXIT

  # 4. Les empreintes publiées avec la version, puis l'image disque.
  if [ -t 2 ]; then suivi="--progress-bar"; else suivi="-sS"; fi
  recevoir() { curl -fL --retry 2 $suivi -o "$2" "$1"; }
  recevoir "$SOURCE/SHA256SUMS.txt" "$dossier/SHA256SUMS.txt" || arreter "Impossible de lire la dernière version de Dérush. Vérifie ta connexion à internet, puis réessaie."
  attendue="$(awk -v n="$NOM" '$2 == n { print $1; exit }' "$dossier/SHA256SUMS.txt")"
  case "$attendue" in
    "" | *[!0-9a-f]*) arreter "La dernière version publiée ne donne pas l'empreinte de $NOM. Réessaie plus tard, ou télécharge le fichier depuis https://github.com/toyrek/derush/releases/latest" ;;
  esac
  [ "${#attendue}" -eq 64 ] || arreter "L'empreinte publiée pour $NOM est incomplète. Réessaie plus tard."
  dire "Réception de Dérush pour Mac…"
  recevoir "$SOURCE/$NOM" "$fichier" || arreter "Le fichier n'est pas arrivé en entier. Vérifie ta connexion et la place libre, puis réessaie."
  obtenue="$(shasum -a 256 "$fichier" | cut -d ' ' -f 1)"
  if [ "$obtenue" != "$attendue" ]; then
    arreter "L'empreinte du fichier reçu ne correspond pas à celle de la version publiée : rien n'a été installé. Réessaie ; si cela recommence, préviens l'équipe ($SIGNALER)."
  fi
  dire "Fichier vérifié (SHA-256 $obtenue)."

  if [ "$seulement" -eq 1 ]; then
    garder=1
    dire "Rien n'est installé pour l'instant. L'image disque vérifiée est ici :"
    dire "  $fichier"
    dire "Pour installer : ouvre-la, puis glisse Dérush dans Applications. Ou relance cette commande sans --telecharger."
    return 0
  fi

  # 5. L'image s'ouvre sans fenêtre du Finder. L'app est copiée à côté de sa place, puis mise à sa place d'un
  #    coup : une copie interrompue ne laisse jamais une app à moitié posée.
  hdiutil attach "$fichier" -nobrowse -readonly -noautoopen -mountpoint "$disque" -quiet || arreter "macOS n'a pas pu ouvrir l'image disque : rien n'a été installé. Réessaie ; si cela recommence, préviens l'équipe ($SIGNALER)."
  monte=1
  [ -d "$disque/Dérush.app" ] || arreter "L'image disque ne contient pas Dérush : rien n'a été installé. Préviens l'équipe ($SIGNALER)."
  mkdir -p "$destination" || arreter "Impossible de créer le dossier $destination : rien n'a été installé."
  nouveau="$destination/.Dérush-en-cours-$$.app"
  rm -rf "$nouveau"
  dire "Installation dans ${destination}…"
  ditto "$disque/Dérush.app" "$nouveau" || arreter "La copie dans $destination n'a pas abouti (place libre, droits du dossier) : rien n'a été changé."
  hdiutil detach "$disque" -quiet >/dev/null 2>&1 || hdiutil detach "$disque" -quiet -force >/dev/null 2>&1 || true
  monte=0
  if [ -e "$app" ]; then
    ancien="$destination/.Dérush-avant-$$.app"
    rm -rf "$ancien"
    mv "$app" "$ancien" || arreter "macOS n'a pas laissé remplacer l'ancienne version : rien n'a été changé. Quitte Dérush, glisse l'ancienne app à la corbeille, puis relance cette commande."
  fi
  mv "$nouveau" "$app" || arreter "macOS n'a pas laissé poser Dérush dans $destination. L'ancienne version est remise en place."
  nouveau=""
  if [ -n "$ancien" ]; then
    # L'ancienne version : effacée, sinon mise à la corbeille, sinon signalée (rien n'est laissé sans le dire).
    if ! rm -rf "$ancien" 2>/dev/null; then
      if mv "$ancien" "$HOME/.Trash/Dérush (ancienne version $$).app" 2>/dev/null; then dire "L'ancienne version est dans la corbeille."
      else dire "L'ancienne version n'a pas pu être retirée. Elle est ici : $ancien"
      fi
    fi
    ancien=""
  fi

  # 6. C'est fait.
  version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist" 2>/dev/null || true)"
  dire ""
  dire "Dérush${version:+ $version} est installé : $app"
  if [ "$ouvrir" -eq 1 ]; then
    dire "Il s'ouvre. Essaie « Japon en train » sans compte, puis branche ton IA dans Connexions."
    open "$app" || dire "Ouvre Dérush depuis le dossier Applications."
  else
    dire "Ouvre-le depuis le dossier Applications. Essaie « Japon en train » sans compte, puis branche ton IA dans Connexions."
  fi
}

installer_derush "$@"
