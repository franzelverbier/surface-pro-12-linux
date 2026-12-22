# Pile 7.4 du SP12 — ordre d'application

**État au 22/12/2026 : sur `v7.4` finale (87b69755cf, 20/12/2026), `0001-0017` dans l'ordre
(`git am`).** Défaut GRUB = `essai-74` ; `essai-74rc6` puis `essai-74rc1` en repli.
`0001-0016` rebasés sur rc6 (08/12) puis sur v7.4 (21/12) sans conflit ; seul le contexte du
`0012` change (`devm_kzalloc_obj` dans ov13858.c, réexporté le 22/12). Contrôlé : les 17
fichiers appliqués sur v7.4 redonnent `sp12-74` à l'octet. Étiquettes dans `/data/linux-7.4` : `sp12-74-rc1`, `sp12-74-rc6`,
`sp12-74-final-16` (v7.4 sans le `0017`).

À l'origine : sur `v7.4-rc1` (6628e7d4c6, 01/11/2026).
Arbre de travail : `/data/linux-7.4` (worktree de `/data/linux-7.3`, branche `sp12-74`).

Préparée sur linus/master `cbbddb6b08` (31/10) pendant la fenêtre de fusion, puis
`git rebase --onto v7.4-rc1 cbbddb6b08 sp12-74` le 02/11 : sans conflit, les 109 commits
de la fin de fenêtre ne touchent aucun fichier de la pile.

| Patch | Origine | Remarque |
|---|---|---|
| `0001` ath12k CSA + RTC SAM | 7.3 `base/0001` | hors arbre |
| `0002-0004` DTS SP12 | 7.3 `base/0002-0004` | `0003` (voies à partir de 0) annulé par `0015` |
| `0005` attach ADSP/CDSP | 7.3 `0003` | |
| `0006-0011` SMP2P | 7.3 `0004-0009` | trois conflits résolus à la main (cast `u32 __iomem *` de l'amont gardé) |
| `0012` camss X1P42100 | 7.3 `0010`, refait | l'amont 7.4 a sa propre API PHY (`phy-qcom-mipi-csi2`, B. O'Donoghue) : on garde ses fichiers et on ne greffe que les ressources X1P42100 et le compatible ; capteurs adaptés au nouvel argument `v4l2_subdev_client_info *` des opérations de pad (7eef49c164) |
| `0013` pm8941-pwrkey KEY_WAKEUP | 7.3 `0011` | |
| `0014` qmp-pcie : réessai puis report | 7.3 `0014` | voir `systeme/PCIE-PHY-INTERMITTENT.md` |
| `0015` revert `0003` | nouveau | camss en mode PHY numérote les voies à partir de 1 |
| `0016` camss : peupler les PHY CSI2 | nouveau | retiré puis rétabli le 02/11, voir ci-dessous |
| `0017` SMMU-500 TLBIVAL | amont 7.5, e1fc47d7e665 | repris le 22/12 ; à retirer au passage à 7.5 |

**0017** — sur les SMMU-500 de Qualcomm (`qcom,x1e80100-smmu-500` compris, le compatible de
notre DTB), l'invalidation d'une plage ne vide que sa première page : un périphérique peut
encore accéder à de la mémoire libérée. Piste, **non prouvée**, pour les gels sans trace ;
comptage des gels à reprendre depuis le 22/12 (sous rc6 : un gel dur et une veille sans
retour, le 14/12). Le vote de bande passante du SMMU GPU (fc543b428340, 7.5 aussi) attend :
il demande une propriété `interconnects` absente du DTB.

**⚠️ 02/11, 18 h 30 — ÉCHEC, 0016 RÉTABLI.** Le DTB à PHY sous `soc@0` donne un **écran noir
juste après le bandeau de slbounce**, deux fois de suite, sans rien au journal ni dans
ramoops (en-têtes FDT sains). Retour arrière : DTB à PHY enfants + module avec 0016
réinstallés ; DTB fautif gardé en `/boot/sp12-el2-cam-74.dtb.phy-soc-ecran-noir-20261102`.
L'étape 3 de `faire-dtb-74.js` est donc à NE PAS utiliser tant que la cause n'est pas connue,
et la pile installée reste `0001-0016`. Ce qui suit décrit la tentative.

**0016 — retiré le 02/11, remplacé par une correction du DTB.** Au premier démarrage
7.4-rc1, aucune caméra (« csiphy 0 init fail » en boucle) : dans le DTB de juin, les PHY CSI2
étaient des nœuds **enfants** de camss (ancienne version de la série de B. O'Donoghue, que
notre rétroportage 7.3 `0010` complétait par un `devm_of_platform_populate()`). Le 0016
réintroduisait ce peuplement (+ `MODULE_SOFTDEP`). Ce n'était **pas** un défaut de l'amont
(vérifié sur v7.4-rc1 pur) : `qcom,x1e80100-camss.yaml` a `additionalProperties: false` et
`qcom,x1e80100-csi2-phy.yaml` décrit un nœud autonome. `dts/faire-dtb-74.js` remonte donc
les deux PHY sous `soc@0` (copie octet pour octet, `phandle` compris, `__symbols__` mis à
jour), où le simple-bus les peuple, et camss redevient celui de l'amont. Le 0016 reste dans
l'étiquette `sp12-74-avec-0016` de `/data/linux-7.4` ; module et DTB précédents sauvegardés
en `*.avec-0016-20261102` et `/boot/sp12-el2-cam-74.dtb.phy-enfants-20261102`.

Sortis de la pile (en mainline 7.4) : 7.3 `0012` pwrseq « power off WLAN at probe »
(dbd674ccf3) et `0013` PDC Purwa (086eac130a, le DTB déclare bien `qcom,x1p42100-pdc`).
Comparé au défaut 7.3-rc7, les seuls fichiers que la pile ne touche plus sont ceux-là et
ceux de l'API PHY caméra, désormais en amont.

## DTB

Le noyau démarre avec le DTB de juin, adapté par `dts/faire-dtb-74.js` :
alimentations QREF/refgen sur le nœud tcsr (7.4 les allume avec l'horloge de référence
du PCIe4, piste de la panne PHY Wi-Fi) et voies `data-lanes` renumérotées à partir de 1.
`sudo node dts/faire-dtb-74.js /boot/sp12-el2-cam.dtb /boot/sp12-el2-cam-74.dtb`

## Construction

```
make LOCALVERSION= olddefconfig      # .config : kernel/config-7.4.0-mainline-el2 (BT_RFCOMM_TTY=y)
nice -n 19 make -j3 LOCALVERSION= Image modules
```
`kernelrelease` = `7.4.0-mainline`. Installation : `/boot/Image-7.4-el2`,
`/lib/modules/7.4.0-mainline` (`INSTALL_MOD_STRIP=1`), `/boot/initramfs-7.4.img`.
Entrée GRUB `essai-74` (7ᵉ ligne du menu), défaut depuis le 22/12/2026.
