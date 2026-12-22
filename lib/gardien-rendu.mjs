// Dérush — le gardien de l'assemblage. Quand Dérush assemble lui-même du code écrit par une IA (une animation demandée
// par poser_animation : outils/rendre-animation.mjs), il le fait hors du bac à sable de cette IA, avec les droits de la
// personne. L'assemblage (webpack) ne prend donc que des fichiers du dossier de travail et du moteur de rendu :
//   · un « loader » est du code lancé pendant l'assemblage : il ne peut venir que du moteur, jamais du dossier de l'IA ;
//   · un import par un chemin absolu, ou par un lien posé dans le dossier de travail, ferait entrer dans les images
//     (ou dans l'erreur rendue à l'IA) un fichier qu'elle n'a pas le droit de lire ;
//   · le cache de l'assemblage se range dans le moteur : webpack fait confiance à ce qu'il y relit (il charge les
//     modules que ce cache lui nomme), il ne doit donc pas être dans un dossier où l'IA écrit.
//
// C'est le même contrôle que le « gardien » de modeles/kit-remotion/rendre.mjs (le rendu d'une vidéo par le relais). Ce
// script-là est recopié seul à côté du moteur et garde sa propre copie : les deux doivent rester pareils.
import fs from 'node:fs';
import path from 'node:path';

export const REFUS_RENDU = 'Rendu refusé :';
const vrai = (f) => { try { return fs.realpathSync(f); } catch { return null; } };
const dedans = (d, f) => { if (!d || !f) return false; const rel = path.relative(d, f); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };

/**
 * Le gardien (un plugin de webpack). `atelier` : le dossier de travail, celui qui contient remotion/ ; `moteur` : le
 * dossier node_modules du moteur de rendu de Dérush.
 */
export function gardienRendu({atelier, moteur}) {
  const A = vrai(atelier);
  const M = vrai(moteur);
  if (!A || !M) throw new Error(`${REFUS_RENDU} le dossier de travail ou le moteur de rendu est introuvable.`);
  const permis = (f) => { const r = vrai(f); return dedans(A, r) || dedans(M, r); };
  const refus = (quoi) => new Error(`${REFUS_RENDU} ${quoi} mène à un fichier hors du dossier de travail. Copie dans le dossier de travail ce dont le kit a besoin (un fichier de remotion/public se charge avec staticFile()).`);
  return {
    apply(compiler) {
      // Le cache de l'assemblage, dans le moteur. Il se règle ici, pas dans la retouche de configuration : Remotion pose
      // son réglage du cache après elle (ce qu'on y écrirait est perdu), et webpack ne choisit le dossier qu'après avoir
      // lancé ses plugins. Sans cela il le range sous <kit>/node_modules/.cache : chez l'IA, dès qu'elle a remplacé le
      // lien node_modules de son kit par un dossier à elle (essayé le 18 déc. 2026).
      const cache = compiler.options?.cache;
      if (cache && typeof cache === 'object') cache.cacheDirectory = path.join(M, '.cache', 'webpack');
      compiler.hooks.normalModuleFactory.tap('DerushDossierDeTravail', (usine) => usine.hooks.afterResolve.tap('DerushDossierDeTravail', (donnees) => {
        const c = donnees.createData ?? {};
        const fichier = c.resourceResolveData?.path || String(c.resource ?? '').replace(/[?#].*$/s, '');
        if (!/^data:/i.test(fichier) && !permis(fichier)) throw refus(`« ${donnees.request} »`);
        for (const l of c.loaders ?? []) if (!dedans(M, vrai(l.loader))) throw new Error(`${REFUS_RENDU} « ${donnees.request} » demande un loader qui ne vient pas du moteur de rendu (« ${path.basename(String(l.loader))} » : du code lancé hors du bac à sable). Importe le fichier sans loader.`);
      }));
      // require.context : le dossier lu doit lui aussi être dans le dossier de travail ou le moteur
      compiler.hooks.contextModuleFactory.tap('DerushDossierDeTravail', (usine) => usine.hooks.afterResolve.tap('DerushDossierDeTravail', (donnees) => {
        if (donnees) for (const d of [].concat(donnees.resource ?? [])) if (!permis(String(d))) throw refus(`« ${donnees.request ?? d} »`);
        return donnees;
      }));
    },
  };
}

/**
 * Ce qu'on donne à l'assemblage de Remotion (`webpackOverride`) : le gardien (qui range aussi le cache de l'assemblage
 * dans le moteur), et le cache « unsafeCache » coupé, pour que chaque import passe par lui.
 */
export function garderAssemblage({atelier, moteur}) {
  const gardien = gardienRendu({atelier, moteur});
  return (config) => ({...config, module: {...config.module, unsafeCache: false}, plugins: [...(config.plugins ?? []), gardien]});
}
