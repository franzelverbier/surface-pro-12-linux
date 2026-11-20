#!/usr/bin/env node
// SP12 — 20/11/2026 : attendre que le réseau soit revenu avant une tâche planifiée.
//
// Un minuteur Persistent=true dont l'heure est passée pendant la veille se déclenche dès le
// réveil, avant que le Wi-Fi (ath12k rechargé) et Tailscale soient revenus : sp12-maj-box64
// (« Could not resolve host: github.com ») et wallet-heures (SSH vers le mini-PC expiré)
// échouaient ainsi chaque matin du 18 au 20/11. network-online.target n'y peut rien : il est
// déjà atteint depuis le démarrage.
//
// Usage (ExecStartPre=-…) : sp12-attendre-reseau.js <délai max en s> <cible>…
//   cible = hôte:port            connexion TCP (résolution DNS comprise)
//         = ts:<nœud>:port       nœud Tailscale, adresse obtenue par `tailscale ip -4`
// Sort en 0 dès que toutes les cibles répondent, en 1 au bout du délai (la tâche décide).
'use strict';
const net = require('net');
const { execFileSync } = require('child_process');

const [delai, ...cibles] = process.argv.slice(2);
if (!(Number(delai) > 0) || !cibles.length) { console.error('usage : sp12-attendre-reseau.js <délai s> <hôte:port | ts:nœud:port>…'); process.exit(2); }
const fin = Date.now() + Number(delai) * 1000;
const pause = ms => new Promise(r => setTimeout(r, ms));

function adresse(cible) {
  const ts = /^ts:([^:]+):(\d+)$/.exec(cible);
  if (ts) return { hote: execFileSync('tailscale', ['ip', '-4', ts[1]], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0], port: +ts[2] };
  const m = /^(.+):(\d+)$/.exec(cible);
  if (!m) throw new Error(`cible illisible : ${cible}`);
  return { hote: m[1], port: +m[2] };
}
const joignable = cible => new Promise(ok => {
  let a; try { a = adresse(cible); } catch { return ok(false); }
  const s = net.connect({ host: a.hote, port: a.port, timeout: 5000 });
  s.once('connect', () => { s.destroy(); ok(true); });
  s.once('timeout', () => { s.destroy(); ok(false); });
  s.once('error', () => ok(false));
});

(async () => {
  const debut = Date.now();
  let reste = [...cibles];
  while (true) {
    const etats = await Promise.all(reste.map(joignable));
    reste = reste.filter((_, i) => !etats[i]);
    if (!reste.length) { const s = (Date.now() - debut) / 1000; if (s >= 1) console.log(`réseau prêt après ${s.toFixed(0)} s`); process.exit(0); }
    if (Date.now() >= fin) { console.log(`toujours injoignable après ${delai} s : ${reste.join(', ')}`); process.exit(1); }
    await pause(5000);
  }
})();
