#!/usr/bin/env node
// SP12 — 23/10/2026 : qui bloque le gel des processus avant la veille ?
//
// Le soir du 22/10, 35 veilles sur 35 ont avorté : « Freezing user space processes failed
// after 20 s », toujours kded6, coincé (état D) dans une recherche de nom sur un système
// FUSE (fuse_lookup_name ← newfstatat). Le seul FUSE monté est ~/OneDrive (rclone). En
// marche normale, kded6 ne touche jamais ce montage (1,7 million de relevés de pile le 23/10,
// aucun dans fuse) : c'est la mise en veille elle-même qui déclenche cette recherche.
//
// Lancée en tâche de fond par le crochet system-sleep sp12-sonde-gel (avant la veille),
// la sonde relève pendant DUREE_S secondes tout processus en état D dont la pile passe par
// fuse, et lit le chemin demandé dans sa mémoire (argument de l'appel système). La sonde
// est elle-même gelée pendant la tentative ; elle reprend au dégel et voit le processus
// encore coincé. Lignes ajoutées à JOURNAL. Lecture seule.
'use strict';
const fs = require('fs');

const DUREE_S = Number(process.argv[2]) || 90;
const JOURNAL = '/data/sp12data/diag/gel-fuse.jsonl';
const AT_FDCWD = 0xffffff9c;   // -100 sur 32 bits
// arm64 : appels système dont l'argument 1 est un chemin (dirfd, chemin, …)
const AVEC_CHEMIN = { 56: 'openat', 79: 'newfstatat', 291: 'statx', 48: 'faccessat', 439: 'faccessat2',
  78: 'readlinkat', 8: 'getxattr', 11: 'lgetxattr', 34: 'mkdirat' };

const lire = p => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const lien = p => { try { return fs.readlinkSync(p); } catch { return '?'; } };

function chemin(pid, adresse) {
  let fd;
  try {
    fd = fs.openSync(`/proc/${pid}/mem`, 'r');
    const b = Buffer.alloc(4096);
    fs.readSync(fd, b, 0, b.length, adresse);
    return b.subarray(0, b.indexOf(0)).toString();
  } catch (e) { return `? (${e.code || e.message})`; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

function examiner(pid, tid) {
  const stat = lire(`/proc/${pid}/task/${tid}/stat`);
  if (!stat || stat.slice(stat.lastIndexOf(')') + 2, stat.lastIndexOf(')') + 3) !== 'D') return null;
  const pile = lire(`/proc/${pid}/task/${tid}/stack`) || '';
  if (!/fuse/.test(pile)) return null;
  const sc = (lire(`/proc/${pid}/task/${tid}/syscall`) || '').trim().split(' ');
  const nr = Number(sc[0]), args = sc.slice(1, 7).map(x => parseInt(x, 16));
  const r = { pid: Number(pid), tid: Number(tid), comm: (lire(`/proc/${pid}/comm`) || '').trim(),
    appel: AVEC_CHEMIN[nr] || `nr ${nr}`,
    pile: pile.split('\n').filter(Boolean).slice(0, 8).map(l => l.replace(/^\[<.*?>\] /, '').replace(/\+0x.*/, '')) };
  if (AVEC_CHEMIN[nr]) {
    r.chemin = chemin(pid, args[1]);
    if (!r.chemin.startsWith('/')) r.depuis = (args[0] & 0xffffffff) === AT_FDCWD ? lien(`/proc/${pid}/cwd`) : lien(`/proc/${pid}/fd/${args[0]}`);
  }
  return r;
}

const vus = new Set();
const fin = Date.now() + DUREE_S * 1000;
const noter = o => fs.appendFileSync(JOURNAL, JSON.stringify({ t: new Date().toISOString(), ...o }) + '\n');
noter({ sonde: 'début', duree_s: DUREE_S });
const tour = () => {
  for (const pid of fs.readdirSync('/proc').filter(x => /^\d+$/.test(x))) {
    let taches; try { taches = fs.readdirSync(`/proc/${pid}/task`); } catch { continue; }
    for (const tid of taches) {
      const r = examiner(pid, tid);
      if (!r) continue;
      const cle = `${r.tid}:${r.chemin}`;
      if (!vus.has(cle)) { vus.add(cle); noter(r); }
    }
  }
  if (Date.now() < fin) setTimeout(tour, 200); else noter({ sonde: 'fin', coinces: vus.size });
};
tour();
