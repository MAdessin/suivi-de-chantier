---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components/Layout.tsx","src/styles/tokens.css","src/styles/app.css","src/pages/DashboardPage.tsx","src/pages/TachesPage.tsx"]
---

# Surface Brief — Application Modern’Alu (Shell, Cockpit & Vues Métier)

- **Mode** : Operate (code-led)
- **Périmètre** : `src/App.tsx`, `src/components/Layout.tsx`, `src/components/AuthGate.tsx`, `src/components/QuickTacheModal.tsx`, `src/styles/tokens.css`, `src/styles/app.css`, `src/pages/DashboardPage.tsx`, `src/pages/TachesPage.tsx` et ensemble des 12 vues SPA.
- **Objectif** : Pilotage bureau dense et structuré (tableaux, BPU, commandes PDF, planning) + compagnon mobile terrain fiable avec navigation basse segmentée au pouce et saisie ultra-rapide de tâches chantier.

## Direction contract

THESIS: Un poste de pilotage de menuiserie aluminium structuré sur une rampe tonale neutre à 11 zones, refusant le dashboard SaaS blanc-gris arrondi façon Notion au profit d’une discipline graphique d’atelier lisible en plein soleil.
OWN-WORLD: Rampe neutre Zone 0 (`#0f1010`) à Zone 11 (`#ffffff`), filets nets `1px` et coins architecturaux (`2–4px`), jaune-citron Modern’Alu (`#e6eb00` sur encre `#141508`) comme unique marqueur de marque et d’action (traduisant le magenta dichroïque de la source), `Barlow Condensed` pour les légendes et en-têtes suivis, `Public Sans` en zone claire uniquement, `JetBrains Mono` tabulaire pour cotes/codes/dates/montants, hachures 45° (à compléter) et croisées 90° (retards/conflits) cantonnés aux bordures hors texte.
STORY: Dès l’ouverture, l’utilisateur lit le nombre de chantiers par étape, repère sans couleur les retards hachurés, filtre ou ouvre un tiroir superposé sans perdre la liste, et saisit une tâche terrain en deux gestes sur mobile.
FIRST VIEWPORT: Desktop — rail sombre Zone 1 fixe à gauche (`236px` : MODERN ALU, `+ Bon de commande`, `Ctrl+K`, Pôles A & B), en-tête de vue avec `+ Tâche terrain`, rampe horizontale des 7 états + Dépt en bande continue, puis grille 2 colonnes haute densité. Mobile — barre haute sombre compacte (Menu, MODERN ALU, Recherche, `+ Tâche`), rampe d’états compacte, cartes nettes à filet gauche d’état, et barre de navigation basse segmentée persistante (`Cockpit | Chantiers | Commandes | Planning | Tâches`).
FORM: Challenger retenu `operate-b-exposure-record-zone-sheets` (Feuille de Zone & Tiroirs Superposés), seed:a082aabee1f561d8.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
