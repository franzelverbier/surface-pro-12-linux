#!/usr/bin/env node
// SP12 — 28/10/2026 : mise à jour de box64-git hors de Shelly.
//
// box64-git (émulateur x86_64 du lanceur Emotiv) ne passe pas par les constructions isolées
// de Shelly : le 19/10 elle échouait, le 28/10 Shelly calculait la nouvelle version puis ne
// la construisait jamais, sans message. makepkg, lui, fonctionne. box64-git est donc dans
// IgnorePkg (Shelly le respecte) et ce script le reconstruit :
//   - depuis le dépôt AUR cloné dans ~/build/emotiv/box64-git ;
//   - seulement si l'amont a bougé ET que la version installée a plus de AGE_MIN_J jours
//     (box64 reçoit des commits presque tous les jours) ;
//   - sur 3 cœurs, en priorité basse : tablette sans ventilateur.
//
// Lancé toutes les 4 h par sp12-maj-box64.timer (ne construit que sur secteur), ou à la main :
//   sudo node sp12-maj-box64.js [--force]   (--force : ignore secteur, âge et version)
// Journal de construction : ~/build/emotiv/makepkg-auto.log
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');

const UTILISATEUR = 'franz';
const DEPOT = '/home/franz/build/emotiv/box64-git';
const JOURNAL = '/home/franz/build/emotiv/makepkg-auto.log';
const AMONT = 'https://github.com/ptitSeb/box64';
const AGE_MIN_J = 7;
const force = process.argv.includes('--force');

if (process.getuid() !== 0) { console.error('à lancer en root (sudo) : la construction passe à franz, l\'installation demande root'); process.exit(2); }

// Sur secteur ? Le chargeur arrive par USB-C (ucsi), pas par « Mains » : on lit l'état de la batterie.
const surSecteur = () => { try { return !/^POWER_SUPPLY_STATUS=Discharging$/m.test(fs.readFileSync('/sys/class/power_supply/qcom-battmgr-bat/uevent', 'utf8')); } catch { return false; } };
const sortie = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...o }).trim();
const enUtilisateur = (cmd, args, o = {}) => sortie('/usr/bin/runuser', ['-u', UTILISATEUR, '--', cmd, ...args], { cwd: DEPOT, ...o });

const installe = sortie('/usr/bin/pacman', ['-Q', 'box64-git']).split(' ')[1];          // 0.4.5.1.r359.g66dafa533-1
const commitInstalle = (/\.g([0-9a-f]+)-/.exec(installe) || [])[1];
const date = sortie('/usr/bin/pacman', ['-Qi', 'box64-git'], { env: { LC_ALL: 'C' } }).match(/^Install Date\s*:\s*(.+)$/m)[1];
const ageJ = (Date.now() - new Date(date).getTime()) / 86400e3;
let commitAmont;
try { commitAmont = enUtilisateur('/usr/bin/git', ['ls-remote', AMONT, 'HEAD']).split(/\s/)[0]; }
catch { console.log('amont injoignable (réseau ?) — rien à faire'); process.exit(0); }

if (!force && !surSecteur()) { console.log('sur batterie — on attend le secteur (tablette sans ventilateur)'); process.exit(0); }
console.log(`box64-git installé ${installe} (il y a ${ageJ.toFixed(1)} j), amont ${commitAmont.slice(0, 9)}`);
if (!force && commitAmont.startsWith(commitInstalle)) { console.log('déjà à jour'); process.exit(0); }
if (!force && ageJ < AGE_MIN_J) { console.log(`installé il y a moins de ${AGE_MIN_J} j — on attend`); process.exit(0); }

// Recette AUR à jour (makepkg réécrit pkgver dans PKGBUILD : on annule avant de tirer),
// puis construction propre (-C) sans installation (makepkg n'a pas sudo).
enUtilisateur('/usr/bin/git', ['checkout', '--', 'PKGBUILD']);
enUtilisateur('/usr/bin/git', ['pull', '--ff-only', '-q']);
const avant = new Set(fs.readdirSync(DEPOT));
fs.writeFileSync(JOURNAL, `=== ${new Date().toISOString()} : construction depuis ${installe}\n`);
fs.chownSync(JOURNAL, Number(sortie('/usr/bin/id', ['-u', UTILISATEUR])), Number(sortie('/usr/bin/id', ['-g', UTILISATEUR])));
try {
  execFileSync('/usr/bin/runuser', ['-u', UTILISATEUR, '--', '/usr/bin/nice', '-n', '19', '/usr/bin/makepkg', '-fC', '--noconfirm'], {
    cwd: DEPOT, env: { ...process.env, HOME: '/home/franz', MAKEFLAGS: '-j3', LANG: 'fr_CH.UTF-8' },
    stdio: ['ignore', fs.openSync(JOURNAL, 'a'), fs.openSync(JOURNAL, 'a')] });
} catch (e) { console.log(`échec de makepkg (code ${e.status}) — voir ${JOURNAL}`); process.exit(1); }

const paquet = fs.readdirSync(DEPOT).filter(f => /^box64-git-.*\.pkg\.tar\.(zst|xz)$/.test(f) && !avant.has(f))
  .map(f => ({ f, t: fs.statSync(`${DEPOT}/${f}`).mtimeMs })).sort((a, b) => b.t - a.t)[0];
if (!paquet) { console.log('makepkg a réussi mais aucun nouveau paquet trouvé'); process.exit(1); }
execFileSync('/usr/bin/pacman', ['-U', '--noconfirm', `${DEPOT}/${paquet.f}`], { stdio: 'inherit' });
console.log(`installé : ${paquet.f}`);
// Ne garder que le paquet installé et le précédent.
fs.readdirSync(DEPOT).filter(f => /^box64-git-.*\.pkg\.tar\.(zst|xz)$/.test(f))
  .map(f => ({ f, t: fs.statSync(`${DEPOT}/${f}`).mtimeMs })).sort((a, b) => b.t - a.t).slice(2)
  .forEach(({ f }) => fs.unlinkSync(`${DEPOT}/${f}`));
