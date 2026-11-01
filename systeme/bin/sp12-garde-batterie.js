#!/usr/bin/env node
// SP12 — 06/10/2026 : garde de batterie avant la veille.
//
// La nuit du 05 au 06/10, la machine s'est endormie à 5 % (1,64 Wh) et la veille
// (~1,4 W) a vidé la batterie jusqu'à la coupure matérielle. Pendant la veille,
// rien ne veille sur la batterie : UPower (extinction à 2 %) ne tourne qu'éveillé,
// et le SP12 n'a pas d'alarme RTC utilisable (surface_rtc sans alarme, RTC du PMIC
// en « qcom,no-alarm »). On décide donc à l'endormissement.
//
// Lancé par sp12-garde-batterie.service, que systemd-suspend.service exige
// (Requires=). Sur batterie et sous SEUIL % : demande l'extinction et sort en
// échec, ce qui annule la veille. Sur secteur, ou état inconnu : laisse dormir.
//
// 10/10/2026 : « systemctl poweroff » passait par logind, qui refuse toute extinction
// tant que l'opération « suspend » qu'il mène est en cours (« Action suspend already in
// progress ») : la garde n'a jamais éteint. La veille annulée, PowerDevil la redemandait
// toutes les 10 s (cache fermé) ; le soir du 09/10, 676 tours en 2 h ont mené de 27 % à 2 %.
// On demande donc l'extinction directement à systemd : poweroff.target en
// replace-irreversibly annule les jobs de veille en attente, sans passer par logind.
// Si l'extinction ne peut pas être demandée, on laisse dormir : une veille coûte ~3 %/h,
// une boucle de veilles avortées quatre fois plus.
//
// 28/10/2026 : seuil relevé de 40 à 50 %. Rien ne surveille la batterie PENDANT la veille : la
// décision prise au coucher doit couvrir une nuit entière (11 h 30 à 1,12 W ≈ 39 %).
//
// SP12_GARDE_ESSAI=1 : annule la veille sans éteindre (pour vérifier le mécanisme).
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');

// SP12_GARDE_SEUIL (drop-in systemd) permet un essai réel sans attendre d'être sous 40 %.
const SEUIL = Number(process.env.SP12_GARDE_SEUIL) || 50;   // % : 40 choisi par FR le 06/10, 50 depuis le 28/10
const bat = Object.fromEntries(
  (() => { try { return fs.readFileSync('/sys/class/power_supply/qcom-battmgr-bat/uevent', 'utf8'); } catch { return ''; } })()
    .split('\n').filter(Boolean).map(l => l.replace('POWER_SUPPLY_', '').split('=')));
const pct = 100 * Number(bat.ENERGY_NOW) / Number(bat.ENERGY_FULL);
const essai = process.env.SP12_GARDE_ESSAI === '1';

if (essai) {
  console.log(`garde batterie : ESSAI — veille annulée (${bat.STATUS}, ${pct.toFixed(0)} %), pas d'extinction`);
  process.exit(1);
}
if (bat.STATUS !== 'Discharging' || !Number.isFinite(pct)) {
  console.log(`garde batterie : ${bat.STATUS || 'état inconnu'}, ${Number.isFinite(pct) ? pct.toFixed(0) + ' %' : '? %'} — veille autorisée`);
  process.exit(0);
}
if (pct >= SEUIL) {
  console.log(`garde batterie : ${pct.toFixed(0)} % sur batterie (seuil ${SEUIL} %) — veille autorisée`);
  process.exit(0);
}
console.log(`garde batterie : ${pct.toFixed(0)} % sur batterie, sous le seuil de ${SEUIL} % — extinction au lieu de la veille`);
// 22/10/2026 : poweroff.target en replace-irreversibly est lui aussi refusé (« Transaction
// for poweroff.target/start is destructive ») tant que la transaction de veille est en cours
// (trois échecs le 19/10, 23 % → 17 %). On n'éteint donc plus DEPUIS la veille : on l'annule
// (sortie 1) et on programme l'extinction 3 s plus tard, quand logind a clos l'opération
// « suspend » (PowerDevil ne la redemande qu'après ~10 s).
//
// 28/10/2026 : bouton puis cache fermé à une seconde d'écart → deux veilles. La seconde garde
// ne pouvait pas reprogrammer (« sp12-garde-extinction.timer was already loaded ») et laissait
// dormir ; l'extinction, arrivant pendant cette veille, était refusée : endormie à 22 %.
// Une extinction déjà programmée annule donc toute nouvelle veille, et l'extinction se
// relance si une veille est encore en cours à son heure.
const dejaProgrammee = () => { try { execFileSync('/usr/bin/systemctl', ['is-active', '--quiet', 'sp12-garde-extinction.timer']); return true; } catch { return false; } };
if (dejaProgrammee()) { console.log('garde batterie : extinction déjà programmée — veille annulée'); process.exit(1); }
try {
  execFileSync('/usr/bin/systemd-run', ['--unit=sp12-garde-extinction', '--collect', '--on-active=3',
    '--timer-property=AccuracySec=100ms', '--property=Restart=on-failure', '--property=RestartSec=2',
    '/usr/bin/systemctl', 'poweroff', '--check-inhibitors=no']);
} catch (e) {
  if (dejaProgrammee()) { console.log('garde batterie : extinction déjà programmée — veille annulée'); process.exit(1); }
  console.log(`échec de l'extinction (${e.message.split('\n')[0]}) — veille autorisée plutôt qu'une boucle de veilles avortées`);
  process.exit(0);
}
process.exit(1);
