# 🤖 Bot Telegram des revendeurs KAMER VPN

Le bot permet à n'importe qui de devenir revendeur tout seul, sans que tu aies à intervenir :

1. Il ouvre le bot et choisit un **pack** (par exemple Starter : 5 000 F = 100 Go de stock).
2. Il donne son **nom** et son **numéro Orange Money**.
3. Il appuie sur **📲 Payer**. Le code `#150*46*3848123*5000*2#` s'ouvre avec le bon montant. Il tape seulement son code secret.
4. Ton téléphone marchand reçoit le SMS, et Sms Forwarder le transmet comme d'habitude.
5. Le bot crée alors automatiquement :
   - son compte du panel (identifiant et mot de passe) ;
   - son stock de Go ;
   - son code revendeur (par exemple ALIBOU60) ;
   - son lien de vente et son QR code.

   Tout lui est envoyé dans Telegram.

Si le SMS n'arrive pas, le revendeur appuie sur « J'ai payé ». Tu reçois alors un message avec les boutons ✅ Valider / ❌ Refuser.

**Seul toi peux valider.** Un revendeur ne peut jamais valider un paiement.

---

## Installation (une seule fois)

### 1. Supabase → SQL Editor

Exécute **dans l'ordre**, un fichier à la fois :

`supabase_bot_1.sql` → `supabase_bot_2.sql` → … → `supabase_bot_11.sql`

Chaque fichier doit afficher « Success ». Tu peux relancer un fichier sans risque.

Mets aussi sur GitHub le nouveau `supabase_paiement_2.sql`. Tu n'as pas besoin de le relancer : `supabase_bot_2.sql` contient déjà la même mise à jour. Il sert seulement si tu réinstalles un jour.

### 2. GitHub (panel)

- Remplace `index.html` par le nouveau.
- Ajoute le nouveau fichier `r/pay.html` : bouton « Add file », puis tape `r/pay.html` comme nom.

### 3. Dans le panel → Paiements → 🤖 Bot Telegram des revendeurs

1. **Ajoute tes packs** (bouton + Ajouter) :
   - nom ;
   - prix ;
   - Go donnés ;
   - commission à vie par Go.

   Exemples :
   - Starter : 5 000 F → 100 Go, 50 F/Go
   - Pro : 20 000 F → 450 Go, 60 F/Go
2. Vérifie le **lien de téléchargement de l'appli**.
3. Appuie sur **🔌 Connecter le bot à Telegram**.

Le bot utilise **le même bot que tes notifications** : aucun nouveau jeton n'est nécessaire.

Après la connexion, son lien `t.me/...` s'affiche : c'est ce lien que tu partages pour recruter des revendeurs.

### 4. Test

Ouvre le bot et envoie `/start`.

Comme ton Id Telegram est celui de l'admin, tu vois le **menu admin**. Pour tester le parcours revendeur, utilise un autre compte Telegram.

---

## Menus

**Futur revendeur**

- 📦 Choisir un pack
- ℹ️ Comment ça marche
- 🔗 J'ai déjà un compte (lier mon compte)

**Revendeur**

- 🔗 Mon lien & QR : à partager ou à imprimer.
- 🎟 Créer un code : un code client pour un forfait, pris sur son stock.
- 💰 Mes gains : ventes, commission, montant déjà versé.
- 💸 Versement : demande de paiement, et choix du numéro MoMo de versement.
- 🛒 Recharger mon stock : achète un nouveau pack ; le stock est ajouté automatiquement.
- 🌐 Mon panel : lien du panel, identifiant, nouveau mot de passe.
- ❓ Aide

**Toi (admin)**

- 🔔 À confirmer : valide ou refuse les « J'ai payé ».
- 💸 Versements : marque les demandes comme payées ou refusées. Le revendeur est prévenu.
- 🧑‍💼 Revendeurs : liste, stock et ventes.
- 📦 Packs

**Commandes rapides**

Les commandes `/lien`, `/code`, `/gains`, `/versement`, `/stock`, `/panel`, `/packs` et `/aide` fonctionnent aussi.

---

## Revendeurs déjà créés dans le panel

Le revendeur va dans **Paiements → 📲 Mon Telegram → Lier mon Telegram**, puis appuie sur « Ouvrir le bot ».

Il peut aussi envoyer `/lier CODE` au bot. Le code est valable 30 minutes.

## Notifications automatiques au revendeur

- 💵 Chaque vente faite avec son lien ou son code, avec la commission gagnée.
- ✅ Quand son versement est payé, ou ❌ s'il est refusé.
- 📦 Quand son stock est rechargé.

## En cas de problème

- **Le bot ne répond pas** : panel → Bot → Reconnecter. Vérifie que « Bot actif » est coché.
- Les dernières erreurs s'affichent dans la carte du bot (« Dernières erreurs du bot »).
- **Paiement non détecté** : vérifie que Sms Forwarder fonctionne. Sinon, valide depuis 🔔 À confirmer.
- **Ne mets jamais** le jeton du bot dans un fichier GitHub.
