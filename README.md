# Modern’Alu — Suivi de Chantier Local & Serveur MCP

Application web locale (solo, sans authentification, base SQLite unique) remplaçant le workspace Notion **Modern’Alu** :

- **Pôle A (Opérationnel)** : Cockpit (`À compléter`, tâches urgentes, livraisons proches, planning), Chantiers (Tableau & Pipeline + fiche complète), Commandes (règle métier **Installux = Départ** vs **Livré**), Planning Fab/Pose, Liste de tâches, Boîte à outils (**Dessins**, **Dr Store**, **Calculateur Volet Roulant**).
- **Pont `MA - Bon de Commande`** : éditeur intégré servant les modèles PDF, la signature et le tampon en lecture seule depuis `C:\Users\jpduheron\Documents\Projets\MA - Bon de Commande` (sans les copier dans ce dépôt). Lorsqu'un bon est enregistré, la commande est créée/mise à jour dans le suivi du chantier.
- **Pôle B (Département / Marchés Publics)** : Dossiers BC Genevois-Est & D Arve, éditeur de devis BPU avec calcul temps réel `Tarif MA (-3 %)`, `Tarif Roguet`, `Marge Roguet` et lignes hors-BPU à coefficient, catalogue BPU (590 articles), bâtiments & interlocuteurs.
- **Serveur MCP local (`stdio`)** branché directement sur la même base SQLite.

---

## Démarrage rapide

### Au quotidien (double-clic)
Double-cliquez sur **`Lancer-ModernAlu.bat`** : il démarre le serveur local sur **`http://localhost:3456`** et l'ouvre dans votre navigateur.

### En ligne de commande
```powershell
# Compiler le frontend (à refaire uniquement après modification du code React)
npm run build

# Lancer l'application complète sur http://localhost:3456
npm start

# Mode développement (API + Vite avec rechargement à chaud)
npm run dev
```

---

## Base de données & Sauvegarde

- Toutes vos données sont stockées dans un unique fichier SQLite :
  `data/modern-alu.db`
- Pour sauvegarder tout votre suivi, il suffit de copier ce fichier (ex. sur votre NAS, OneDrive ou clé USB).
- Le répertoire source `data/notion-dump/` contient l'export Notion initial et peut être réimporté de manière idempotente via :
  ```powershell
  npm run import:notion
  ```

---

## Configuration du serveur MCP local

Ajoutez le bloc suivant dans la configuration MCP de votre client (Antigravity, Claude Desktop, Cursor, etc.) :

```json
{
  "mcpServers": {
    "modern-alu": {
      "command": "node",
      "args": [
        "c:\\Users\\jpduheron\\Documents\\Projets\\Suivi de chantier\\mcp-server\\index.mjs"
      ]
    }
  }
}
```

### Outils MCP exposés
- **Chantiers** : `lister_chantiers`, `detail_chantier`, `creer_ou_maj_chantier`
- **Commandes** : `lister_commandes`, `creer_commande`, `maj_commande`
- **Tâches** : `lister_taches`, `creer_tache`, `maj_tache`
- **Planning** : `lister_planning`, `creer_planning`
- **Département & BPU** : `lister_chantiers_departement`, `rechercher_bpu`
