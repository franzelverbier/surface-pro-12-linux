# Pile 7.4 du SP12 — ordre d'application

Sur `v7.4-rc1` (6628e7d4c6, 01/11/2026), `0001-0016` dans l'ordre (`git am`).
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
| `0016` camss : peupler les PHY CSI2 | nouveau, 02/11 | voir ci-dessous |

**0016 — premier démarrage 7.4-rc1 sans caméras.** Dans **notre** DTB, les PHY CSI2 sont des
nœuds enfants du nœud CAMSS, et ni camss ni le cœur OF ne créent leurs périphériques : `devm_phy_get_by_of_node()` ne trouve jamais de fournisseur, d'où
« csiphy 0 init fail » en boucle et aucun `/dev/media`. Notre rétroportage 7.3 contenait
le `devm_of_platform_populate()` ; l'amont 7.4 et next-20261030 non. Il faut aussi
`MODULE_SOFTDEP("pre: phy-qcom-mipi-csi2")` : sans lui, udev charge le module PHY en
parallèle, camss se reporte entre-temps, défait le peuplement, et rien ne relance sa sonde.
Vérifié le 02/11 : deux caméras listées par libcamera, images nettes (avant 1920×1092,
arrière 4216×3136).

**Ce n’est PAS un défaut de l’amont (vérifié le 02/11 sur v7.4-rc1 pur) :** le binding
`qcom,x1e80100-camss.yaml` se termine par `additionalProperties: false` et n’admet aucun
enfant `phy@` ; `qcom,x1e80100-csi2-phy.yaml` décrit le PHY comme un nœud autonome
(`phy@ace4000`), donc frère de camss sous `soc@0`, peuplé par le simple-bus. Le placement
en enfants vient de notre rétroportage 7.3 (`patches/7.3/0010`, ancienne version de la
série). Le `hamoa.dtsi` de la 7.4-rc1 n’a même pas de nœud camss. Bonne correction :
sortir les PHY sous `soc@0` dans `dts/faire-dtb-74.js`, puis retirer 0016. Ne pas envoyer.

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
make LOCALVERSION= olddefconfig      # .config de départ : celui de 7.3-rc7
nice -n 19 make -j3 LOCALVERSION= Image modules
```
`kernelrelease` = `7.4.0-rc1-mainline`. Installation : `/boot/Image-7.4rc1-el2`,
`/lib/modules/7.4.0-rc1-mainline` (`INSTALL_MOD_STRIP=1`), `/boot/initramfs-7.4rc1.img`.
Entrée GRUB `essai-74rc1` (n° 5), le défaut reste `mainline-73rc7`.
