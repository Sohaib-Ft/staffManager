# StaffManager – Système de Gestion des Employés

StaffManager est une application web de gestion des ressources humaines (HRM) destinée aux PME. Elle centralise la gestion des employés, départements, postes, présences et congés via une interface responsive et multilingue.

## Objectifs

- Centraliser les informations du personnel.
- Organiser les employés par département et poste.
- Suivre les présences, absences et demandes de congé.
- Fournir un tableau de bord avec indicateurs et statistiques RH.
- Sécuriser l'accès via un service d'authentification indépendant.
- Proposer une interface en français, anglais et arabe (avec support RTL).

## Architecture

### Frontend

Développé avec **HTML5**, **CSS3**, **JavaScript natif (ES6+)** et **Bootstrap 5**. Il utilise **Bootstrap Icons**, **Chart.js**, **jsPDF** et **SweetAlert2**. Les données métier sont chargées depuis des fichiers JSON et persistées dans `localStorage`.

### Microservice d'authentification

Développé avec **Laravel** et **Laravel Sanctum**, avec sa propre base de données **MySQL** (`auth_db`). Il expose une API REST responsable de la connexion, de la vérification des identifiants, de la génération/révocation des tokens et de la récupération de l'utilisateur connecté.

### Gestion des données métier

Les données RH sont initialisées depuis des fichiers JSON et gérées côté frontend avec `localStorage`, permettant les opérations CRUD sans backend métier supplémentaire. La base MySQL reste dédiée à l'authentification.

## Fonctionnalités

### Authentification
Connexion par e-mail et mot de passe, vérification côté Laravel, token Sanctum stocké dans `localStorage`, protection des pages, récupération du profil connecté, déconnexion avec révocation du token, et gestion des rôles **administrateur** et **utilisateur**.

### Employés
Fiche complète (identité, contact, date d'embauche, département, poste, salaire, statut) avec ajout, consultation, modification, suppression, recherche, filtrage, export CSV et génération PDF.

### Départements et postes
CRUD complet avec description, responsable, dates, intitulés, salaires min/max, et consultation des employés associés.

### Présences
Suivi quotidien (employé, date, heures d'arrivée/départ, statut : présent, absent, en retard) avec CRUD et filtres par date, employé ou statut.

### Congés
Demandes de congé (employé, type, dates, motif, statut : en attente, approuvé, refusé) avec création, consultation, modification et traitement selon les permissions.

## Tableau de bord

Six indicateurs : total employés, employés actifs, départements, postes, présences du jour et congés en attente.

Cinq graphiques : répartition par département (pie), présences (donut), employés par poste (bar), recrutements mensuels (line) et demandes de congé mensuelles (area).

Filtres dynamiques : jour, semaine, mois, année et département.

## Fonctionnalités communes aux modules CRUD

- Formulaires avec validation et erreurs en temps réel.
- Tableaux paginés (10, 25 ou 50 éléments), recherche instantanée, filtres et tri.
- Détails, modification, suppression avec confirmation et notifications.
- Export CSV et génération de PDF.

## Internationalisation et paramètres

Trois langues : français (défaut), anglais et arabe (RTL). La page Settings permet de choisir la langue, activer le mode sombre/clair, gérer les préférences d'affichage et consulter les informations du compte. La langue choisie est conservée dans `localStorage`.

## Rôles et permissions

- **Administrateur** : accès au tableau de bord, gestion des employés, départements, postes, présences, congés et paramètres.
- **Utilisateur** : consultation des informations autorisées, de ses propres présences, création/consultation de ses demandes de congé et accès au tableau de bord selon ses permissions.

## Structure du projet

```text
StaffManager/
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── pages/        # employees, departments, positions, attendance, leaves, settings
│   ├── css/style.css
│   ├── js/           # app, auth, dashboard, modules CRUD, settings
│   └── data/         # fichiers JSON initiaux
└── auth-service/     # microservice Laravel + Sanctum
```

## Technologies

| Technologie | Utilisation |
|---|---|
| HTML5 / CSS3 | Structure et mise en forme |
| JavaScript ES6+ | Logique applicative |
| Bootstrap 5 & Icons | Interface responsive et icônes |
| Chart.js | Graphiques |
| jsPDF | Génération PDF |
| SweetAlert2 | Alertes et confirmations |
| Laravel + Sanctum | Authentification par tokens |
| MySQL | Base de données d'authentification |
| JSON / localStorage | Données métier et session |

## API d'authentification

| Méthode | Endpoint | Description |
|---|---|---|
| POST | `/api/login` | Authentifier et générer un token |
| POST | `/api/register` | Enregistrer un utilisateur (si activé) |
| GET | `/api/me` | Informations de l'utilisateur connecté |
| POST | `/api/logout` | Révoquer le token courant |

Les endpoints protégés attendent :

```http
Authorization: Bearer YOUR_TOKEN
Accept: application/json
```

## Installation et lancement

### Prérequis

PHP 8.2+, Composer, MySQL, un serveur web local (ex. WAMP) et un navigateur moderne.

### Microservice d'authentification

```bash
cd auth-service
composer install
```

Configurer le fichier `.env` (connexion MySQL, base `auth_db`), créer la base puis :

```bash
php artisan migrate
php artisan install:api
php artisan db:seed
php artisan serve
```

Le service est accessible sur `http://127.0.0.1:8000`.

### Frontend

Ouvrir le dossier `frontend` avec un serveur local (ex. Live Server) et vérifier que l'URL de l'API correspond au microservice Laravel.

### Comptes de démonstration

Les comptes de démonstration (administrateur et utilisateur) sont créés par le seeder. Leurs identifiants ne sont pas documentés ici : se référer à l'environnement local ou contacter l'équipe du projet pour les obtenir de manière sécurisée.

## Concepts JavaScript mis en œuvre

Manipulation du DOM, `addEventListener` et délégation d'événements, `localStorage`, `JSON.parse()`/`JSON.stringify()`, `fetch()`, `async/await` et Promises, méthodes de tableaux (`map`, `filter`, `reduce`, `find`, `sort`), fonctions fléchées, paramètres par défaut et gestion d'erreurs avec `try/catch`.

## Sécurité et limites

Le microservice Laravel centralise la vérification des identifiants et la gestion des tokens. Les mots de passe doivent être stockés sous forme de hash et l'API doit utiliser HTTPS en production.

Le stockage du token dans `localStorage` est une approche pédagogique simple, mais exposée en cas de faille XSS ; une application de production devrait adopter une stratégie de session plus sécurisée.

Les données métier étant stockées dans `localStorage`, les opérations CRUD sont locales au navigateur et les contrôles de rôles côté frontend ne constituent pas une autorisation serveur. Une protection complète nécessiterait un backend dédié vérifiant les tokens et les permissions.
