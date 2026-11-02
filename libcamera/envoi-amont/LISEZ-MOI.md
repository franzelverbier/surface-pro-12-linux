# Envoi du helper `ov02c10` à libcamera — ENVOYÉ le 2026-09-21

## État

**Envoyé le 2026-09-21 à 16:56 CEST**, après « oui » explicite de FR.

- Destinataire : `libcamera-devel@lists.libcamera.org`
- Expéditeur : `François Roux <info@humanlearning.ch>`
- Message-ID : `<20260921145635.978219-1-info@humanlearning.ch>`
- Réponse du serveur : `250` (accepté)

⚠️ **Les réponses risquent le dossier indésirable.** La correspondance amont arrive sur
info@humanlearning.ch et le filtre Infomaniak a déjà classé du courrier noyau en spam.
Surveiller ce dossier, le Message-ID ci-dessus sert de fil.

## Ce qui a été fait

- Commit créé sur le tag `v0.7.2` de libcamera, **ne contenant que notre fichier**
  (le correctif Arch pour Python 3.14 a été écarté du commit).
- Message rédigé sur le modèle du commit amont `0a1cff8bb` (« add ov08x40 »), qui suit
  exactement le même raisonnement : encodage du gain lu dans le pilote noyau, piédestal
  de niveau de noir, matériel d'essai.
- `utils/checkstyle.py` : **aucun écart de style**. Le seul signalement est
  « Missing reuse to run LicenseChecker », c'est-à-dire l'absence de l'outil `reuse`,
  pas un défaut du patch.
- `git send-email --dry-run` vers `libcamera-devel@lists.libcamera.org` : `Result: OK`.

## Ce qui deviendra public

| Donnée | Pourquoi |
|---|---|
| `François Roux <info@humanlearning.ch>` | exigé par le `Signed-off-by` (DCO) — seul FR peut le signer |
| Modèle et SoC (Surface Pro 12, X1P42100) | la section « Tested on » attendue par le projet |

Aucun secret technique : ni adresse IP, ni SSID, ni identifiant, ni jeton.

## La commande, si FR valide

```bash
cd <arbre libcamera>
git send-email --to=libcamera-devel@lists.libcamera.org \
               --no-chain-reply-to --suppress-cc=all \
               0001-ipa-libipa-camera_sensor_helper-add-ov02c10.patch
```

Le SMTP Infomaniak est déjà configuré dans le `.gitconfig` global.

## v2 — ENVOYÉE le 2026-10-09 à 10:25 CEST

Barnabás Pőcze a répondu le 05/10 (Message-ID `<35a59ca1-a166-482b-be5d-4ae24f58c36e@ideasonboard.com>`) :
Martin Neiva n'ayant pas renvoyé sa version depuis plus d'un mois, il fusionnera une v2 de la nôtre.
[`v2-0001-ipa-libipa-camera_sensor_helper-add-ov02c10.patch`](v2-0001-ipa-libipa-camera_sensor_helper-add-ov02c10.patch),
rebasée sur master `8103c3f`, envoyée en réponse à ce message, à libcamera-devel avec Barnabás en copie.
Message-ID : `<20261009082519.348785-1-info@humanlearning.ch>`. Serveur : `250`.

## v3 — BROUILLON (20/10/2026), pas envoyée
Réponses du 19/10 : Birk Skyum (Yoga Slim 7x, même capteur) mesure le gain linéaire en code/16 à 1,5 % près et donne son Tested-by ; Laurent Pinchart veut **garder** le paragraphe de motivation, trouve « louche » le décalage <<4 du pilote noyau (« quelqu'un avec la doc ? »), et relève que « comme les autres OmniVision de ce fichier » est faux (ov4689, ov5640, ov5693 ont d'autres niveaux de noir). Brouillon v3 qui répond aux trois points : `v3-0001-…BROUILLON.patch`. À rebaser sur master au moment de l'envoi groupé, en réponse au message de Laurent.

**02/11/2026 :** le brouillon v3 reçoit l'`Acked-by` de Barnabás (donné sur la v2, code
inchangé) et le `Tested-by` de Christian Cortner (Asus Zenbook A16, Snapdragon X2 ; 31/10,
AGC stable en 10 trames au lieu de > 120). ⚠️ Ce message-là est arrivé **hors liste**
(à FR, Barnabás en copie seulement). Toujours pas envoyée : attend l'accord de FR, puis
rebase sur master et `--in-reply-to=20261019154904.GC5830@killaraus.ideasonboard.com`.

## v3 — ENVOYÉE le 2026-11-02 à 11:05 CET

Accord de FR le 02/11. Rebasée sans conflit sur master `df8e348d` (libcamera v0.8.0, 01/11),
`checkstyle` sans écart (seul « Missing reuse »). Envoyée à libcamera-devel, Barnabás en
copie, `--suppress-cc=all`, en réponse au message de Laurent
`<20261019154904.GC5830@killaraus.ideasonboard.com>`.
Message-ID : `<20261102100533.30106-1-info@humanlearning.ch>`. Serveur : `250`.
Fichier : [`v3-0001-ipa-libipa-camera_sensor_helper-add-ov02c10.patch`](v3-0001-ipa-libipa-camera_sensor_helper-add-ov02c10.patch).
