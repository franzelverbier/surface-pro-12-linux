#!/usr/bin/env node
// SP12 — 01/11/2026 : DTB pour le noyau 7.4, dérivé du DTB de juin (sp12-el2-cam.dtb).
//
// Le défaut démarre avec le DTB de juin (le DTB amont donne un écran noir en EL2). 7.4 change
// deux choses qu'il faut lui reporter :
//   1. QREF : le pilote tcsrcc-x1e80100 allume désormais les LDO du bloc QREF/refgen quand une
//      horloge de référence (dont celle du PCIe4, le Wi-Fi) est activée — mais seulement si le
//      nœud tcsr les nomme. Valeurs reprises de x1p42100-microsoft-sp12in.dts (7.4, d9d07e230c).
//      En 7.3, ces LDO n'étaient tenus que par les autres consommateurs (piste de la panne PHY
//      PCIe intermittente, voir systeme/PCIE-PHY-INTERMITTENT.md).
//   2. Caméras : le pilote phy-qcom-mipi-csi2 et camss en mode PHY (7.4) numérotent les voies
//      data-lanes à partir de 1 ; le DTB de juin les numérotait à partir de 0.
//   3. ⚠️ ÉCHEC 02/11 : ce DTB donne un écran noir après slbounce (2 essais), étape désactivée
//      (PHY_SOC=1 pour la réactiver). PHY CSI2 : le DTB de juin les plaçait en nœuds ENFANTS de camss (ancienne version
//      de la série de B. O'Donoghue, qui peuplait ces enfants). Le binding amont 7.4 interdit ces
//      enfants (qcom,x1e80100-camss.yaml : additionalProperties: false) et décrit le PHY comme un
//      nœud autonome : on les remonte sous soc@0, où le simple-bus les peuple. camss a « ranges; »
//      et les mêmes #address-cells/#size-cells que soc@0 : les reg restent valables.
//
// Modifie le binaire avec fdtput (pas d'aller-retour dtc), phandles lus dans __symbols__.
// Usage : node faire-dtb-74.js [source.dtb] [sortie.dtb]
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');

const SOURCE = process.argv[2] || '/boot/sp12-el2-cam.dtb';
const SORTIE = process.argv[3] || 'sp12-el2-cam-74.dtb';
const TCSR = '/soc@0/clock-controller@1fc0000';
const ISP = '/soc@0/isp@acb7000';
const PHY = ['phy@ace4000', 'phy@acec000'];

const fdtget = (...a) => execFileSync('fdtget', a, { encoding: 'utf8' }).trim();
const fdtput = (...a) => execFileSync('fdtput', a);
const phandle = label => fdtget('-t', 'x', SOURCE, fdtget('-t', 's', SOURCE, '/__symbols__', label), 'phandle');

const QREF = {
  'vdda-qrefrpt0-0p9-supply': 'vreg_l3c_0p8', 'vdda-qrefrpt1-0p9-supply': 'vreg_l3i_0p8',
  'vdda-qrefrpt2-0p9-supply': 'vreg_l3i_0p8', 'vdda-qrefrpt3-0p9-supply': 'vreg_l3j_0p8',
  'vdda-qrefrpt4-0p9-supply': 'vreg_l1d_0p8',
  'vdda-qrefrx0-0p9-supply': 'vreg_l3c_0p8', 'vdda-qrefrx1-0p9-supply': 'vreg_l3i_0p8',
  'vdda-qrefrx2-0p9-supply': 'vreg_l3i_0p8', 'vdda-qrefrx3-0p9-supply': 'vreg_l3j_0p8',
  'vdda-qrefrx4-0p9-supply': 'vreg_l1d_0p8',
  'vdda-qreftx0-0p9-supply': 'vreg_l3j_0p8', 'vdda-qreftx0-1p2-supply': 'vreg_l2j_1p2',
  'vdda-qreftx1-0p9-supply': 'vreg_l3j_0p8', 'vdda-qreftx1-1p2-supply': 'vreg_l3e_1p2',
  'vdda-refgen0-0p9-supply': 'vreg_l3i_0p8', 'vdda-refgen0-1p2-supply': 'vreg_l3e_1p2',
  'vdda-refgen2-0p9-supply': 'vreg_l3j_0p8', 'vdda-refgen2-1p2-supply': 'vreg_l2j_1p2',
};
const VOIES = {
  [`${ISP}/ports/port@0/endpoint@0`]: [1, 2, 3, 4],              // CSIPHY0, caméra arrière OV13858
  [`${ISP}/ports/port@1/endpoint@0`]: [1, 2],                    // CSIPHY4, caméra avant OV02C10
  [`${ISP}/phy@ace4000/ports/port@0/endpoint`]: [1, 2, 3, 4],
  [`${ISP}/phy@acec000/ports/port@0/endpoint`]: [1, 2],
};

fs.copyFileSync(SOURCE, SORTIE);
for (const [prop, label] of Object.entries(QREF)) fdtput('-t', 'x', SORTIE, TCSR, prop, phandle(label));
for (const [noeud, voies] of Object.entries(VOIES)) {
  const avant = fdtget('-t', 'u', SOURCE, noeud, 'data-lanes').split(/\s+/).map(Number);
  if (avant.length !== voies.length) throw new Error(`${noeud} : ${avant.length} voies dans la source, ${voies.length} attendues`);
  fdtput('-t', 'u', SORTIE, noeud, 'data-lanes', ...voies.map(String));
}
// fdtput ne déplace pas : copie récursive (octets bruts, phandle compris) puis suppression.
const liste = (n, opt) => fdtget(opt, SORTIE, n).split('\n').filter(Boolean);
const copier = (de, vers) => {
  fdtput('-c', SORTIE, vers);
  for (const prop of liste(de, '-p')) {
    const octets = fdtget('-t', 'bx', SORTIE, de, prop).split(/\s+/).filter(Boolean);
    fdtput('-t', 'bx', SORTIE, vers, prop, ...octets);
  }
  for (const enfant of liste(de, '-l')) copier(`${de}/${enfant}`, `${vers}/${enfant}`);
};
const DEPLACER = process.env.PHY_SOC === '1' ? PHY : [];
for (const phy of DEPLACER) {
  if (liste('/soc@0', '-l').includes(phy)) throw new Error(`/soc@0/${phy} existe déjà`);
  copier(`${ISP}/${phy}`, `/soc@0/${phy}`);
  fdtput('-r', SORTIE, `${ISP}/${phy}`);
}
let etiquettes = 0;
for (const etiquette of liste('/__symbols__', '-p')) {
  const chemin = fdtget('-t', 's', SORTIE, '/__symbols__', etiquette);
  const phy = DEPLACER.find(x => chemin === `${ISP}/${x}` || chemin.startsWith(`${ISP}/${x}/`));
  if (!phy) continue;
  fdtput('-t', 's', SORTIE, '/__symbols__', etiquette, chemin.replace(`${ISP}/`, '/soc@0/'));
  etiquettes++;
}
console.log(`${SORTIE} : ${Object.keys(QREF).length} alimentations QREF, ${Object.keys(VOIES).length} data-lanes renumérotés, ${DEPLACER.length} PHY remontés sous soc@0 (${etiquettes} étiquettes)`);
