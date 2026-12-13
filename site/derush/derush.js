// Ce repère reste local. On laisse le choix de l’architecture à la personne.
const appareil = navigator.userAgentData?.platform || navigator.userAgent;
const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Mac/i.test(appareil) && navigator.maxTouchPoints > 1);
const famille = /Windows/i.test(appareil) ? 'windows' : /Mac/i.test(appareil) ? 'mac' : /Linux/i.test(appareil) ? 'linux' : '';
if (mobile) document.querySelector('.conseil').hidden = false;
else if (famille) document.getElementById(famille).classList.add('ici');

// Le lecteur HTML fonctionne aussi sans script et reprend la main dès la lecture.
const film = document.querySelector('video');
const lire = document.querySelector('.lire');
const montage = document.querySelector('.montage');
const curseur = montage.querySelector('input');
const temps = document.querySelector('#temps');
let image = 0;
const deux = n => String(n).padStart(2, '0');
function avancer() {
  const duree = film.duration || 16;
  const t = Math.min(duree, film.currentTime);
  curseur.value = t;
  const secondes = Math.floor(t);
  temps.textContent = deux(Math.floor(secondes / 60)) + ':' + deux(secondes % 60);
  curseur.setAttribute('aria-valuetext', Math.round(t * 10) / 10 + ' secondes sur 16');
  montage.style.setProperty('--position', (t * 100 / duree) + '%');
}
function animer() {
  avancer();
  if (!film.paused && !film.ended) image = requestAnimationFrame(animer);
}
function controles() {
  lire.hidden = true;
  film.controls = true;
}
if (film.canPlayType('video/mp4')) {
  film.controls = false;
  lire.hidden = false;
  montage.hidden = false;
  lire.addEventListener('click', () => {
    controles();
    film.focus({preventScroll: true});
    film.play().catch(controles);
  });
  film.addEventListener('error', controles);
  film.addEventListener('play', () => { controles(); cancelAnimationFrame(image); animer(); });
  film.addEventListener('pause', () => { cancelAnimationFrame(image); avancer(); });
  film.addEventListener('seeked', avancer);
  film.addEventListener('ended', avancer);
  curseur.addEventListener('input', () => {
    controles();
    // Une position choisie avant le chargement doit aussi fonctionner sur Safari.
    const ajuster = () => { film.currentTime = Number(curseur.value); avancer(); };
    if (film.readyState >= 1) ajuster();
    else {
      film.onloadedmetadata = () => { film.onloadedmetadata = null; ajuster(); };
      if (film.networkState !== 2) film.load();
    }
  });
}
