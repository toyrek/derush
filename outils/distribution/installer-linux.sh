#!/bin/sh
# Dérush par IABAI — installer sur Debian, Ubuntu et leurs dérivés, avec le paquet fait pour cet ordinateur.
#
#   curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh | sh
#
# Le script regarde le processeur (Intel ou AMD, ARM), reçoit le bon paquet de la dernière version publiée,
# compare son empreinte SHA-256 à celle de la version, puis demande à apt de l'installer. Le mot de passe est
# demandé par sudo, jamais par ce script. Avec --telecharger, il s'arrête après la vérification et écrit la
# commande d'installation : à toi (ou à ton IA, avec ton accord) de la lancer.
#
# Tout tient dans une fonction appelée à la dernière ligne : un script reçu à moitié ne lance rien.
set -eu

SOURCE="${DERUSH_SOURCE:-https://github.com/toyrek/derush/releases/latest/download}"
GUIDE="https://github.com/toyrek/derush/blob/main/INSTALLER.md"

dire() { printf '%s\n' "$*"; }
arreter() { printf '%s\n' "$*" >&2; exit 1; }

installer_derush() {
  seulement=0
  for option in "$@"; do
    case "$option" in
      --telecharger) seulement=1 ;;
      -h|--help|aide)
        dire "Installe Dérush avec le paquet fait pour le processeur de cet ordinateur (Debian, Ubuntu et dérivés)."
        dire "  sh Derush-Linux.sh                 reçoit le paquet, le vérifie, puis l'installe avec apt"
        dire "  sh Derush-Linux.sh --telecharger   reçoit et vérifie seulement, puis écrit la commande d'installation"
        return 0 ;;
      *) arreter "Option inconnue : $option (essaie --help)." ;;
    esac
  done

  # 1. Le processeur, tel que le gestionnaire de paquets le nomme.
  if ! command -v dpkg >/dev/null 2>&1 || ! command -v apt-get >/dev/null 2>&1; then
    arreter "Ce script installe le paquet .deb de Dérush (Debian, Ubuntu et leurs dérivés). Sur une autre distribution, installe Dérush depuis les sources : $GUIDE"
  fi
  processeur="${DERUSH_ESSAI_ARCH:-$(dpkg --print-architecture)}"
  case "$processeur" in
    amd64) nom="Derush-Linux-amd64.deb" ; puce="Intel ou AMD 64 bits" ;;
    arm64) nom="Derush-Linux-arm64.deb" ; puce="ARM 64 bits" ;;
    *) arreter "Dérush n'a pas de paquet pour ce processeur ($processeur). Installe-le depuis les sources : $GUIDE" ;;
  esac
  dire "Cet ordinateur : processeur $puce. Le paquet qui lui va : $nom"

  # 2. De quoi recevoir et vérifier.
  if [ -t 2 ]; then suivi="--progress-bar"; else suivi="-sS"; fi
  if command -v curl >/dev/null 2>&1; then
    recevoir() { curl -fL --retry 2 $suivi -o "$2" "$1"; }
  elif command -v wget >/dev/null 2>&1; then
    recevoir() { wget -q -O "$2" "$1"; }
  else
    arreter "Il faut curl ou wget pour recevoir Dérush. Par exemple : sudo apt-get install -y curl"
  fi
  command -v sha256sum >/dev/null 2>&1 || arreter "La commande sha256sum manque : sudo apt-get install -y coreutils"

  # Un dossier que apt peut lire : dans le dossier personnel, il préviendrait qu'il travaille « sans bac à sable ».
  dossier="$(mktemp -d "${TMPDIR:-/tmp}/derush-installation.XXXXXX")"
  chmod 755 "$dossier"
  fichier="$dossier/$nom"
  garder=0
  trap 'if [ "$garder" -eq 0 ]; then rm -rf "$dossier"; fi' EXIT

  # 3. Les empreintes publiées avec la version, puis le paquet.
  recevoir "$SOURCE/SHA256SUMS.txt" "$dossier/SHA256SUMS.txt" || arreter "Impossible de lire la dernière version de Dérush. Vérifie ta connexion à internet, puis réessaie."
  attendue="$(awk -v n="$nom" '$2 == n { print $1; exit }' "$dossier/SHA256SUMS.txt")"
  case "$attendue" in
    "" | *[!0-9a-f]*) arreter "La dernière version publiée ne donne pas l'empreinte de $nom. Réessaie plus tard, ou télécharge le paquet depuis https://github.com/toyrek/derush/releases/latest" ;;
  esac
  [ "${#attendue}" -eq 64 ] || arreter "L'empreinte publiée pour $nom est incomplète. Réessaie plus tard."
  dire "Réception de $nom…"
  recevoir "$SOURCE/$nom" "$fichier" || arreter "Le paquet n'est pas arrivé en entier. Vérifie ta connexion et la place libre, puis réessaie."
  obtenue="$(sha256sum "$fichier" | cut -d ' ' -f 1)"
  if [ "$obtenue" != "$attendue" ]; then
    arreter "L'empreinte du paquet reçu ne correspond pas à celle de la version publiée : rien n'a été installé. Réessaie ; si cela recommence, préviens l'équipe (https://github.com/toyrek/derush/issues)."
  fi
  chmod 644 "$fichier"
  dire "Paquet vérifié (SHA-256 $obtenue)."

  # 4. L'installation, par apt : FFmpeg et les bibliothèques du navigateur de rendu viennent avec.
  if [ "$(id -u)" -eq 0 ]; then droits=""; else droits="sudo "; fi
  commande="${droits}apt-get install -y $fichier"
  if [ "$seulement" -eq 1 ]; then
    garder=1
    dire "Rien n'est installé pour l'instant. Pour installer Dérush :"
    dire "  $commande"
    return 0
  fi
  if [ -n "$droits" ] && ! command -v sudo >/dev/null 2>&1; then
    garder=1
    arreter "La commande sudo manque. En tant qu'administrateur, lance : apt-get install -y $fichier"
  fi
  dire "Installation avec apt (ton mot de passe peut être demandé) :"
  dire "  $commande"
  if ! ${droits}apt-get install -y "$fichier"; then
    garder=1
    arreter "L'installation n'a pas abouti. Le paquet vérifié reste ici. Pour réessayer : $commande"
  fi
  dire ""
  dire "Dérush est installé. Ouvre-le depuis le menu des applications, ou lance : derush --app"
  dire "Essaie « Japon en train » sans compte, puis branche ton IA dans Connexions."
}

installer_derush "$@"
