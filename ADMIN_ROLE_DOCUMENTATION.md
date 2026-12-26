# StaffManager — Documentation du rôle Administrator

> Documentation basée sur le code présent dans le dépôt. Les libellés de statut et les valeurs de formulaire ci-dessous sont ceux utilisés par l’application. « Implémenté » désigne le comportement réellement codé, pas seulement une entrée de menu ou une description du README.

## 1. Rôle Admin — résumé

Le rôle `admin` accède à une interface RH locale qui gère les fiches employé, les départements, les présences, les congés, les rapports et des préférences d’espace de travail. Les pages métier lisent et modifient des collections dans le `localStorage` du navigateur; elles ne communiquent pas avec une API RH. L’authentification est séparée et assurée par Laravel/Sanctum.

Le menu Admin est défini dans [`employee-management/assets/js/config/config.js`](employee-management/assets/js/config/config.js). Il contient Dashboard, Employees, Departments, Attendance, Leaves, Reports et Settings. Le détail d’un employé est une page auxiliaire, non une entrée du menu. Aucune entrée Position, Payroll ou gestion des comptes n’y figure.

### État d’implémentation

| Domaine | État observé |
|---|---|
| Dashboard Admin | Implémenté : indicateurs, 4 graphiques, activité et actions rapides |
| Employés | CRUD local implémenté, détails, filtres et export CSV |
| Départements | CRUD local implémenté, affectation/réaffectation d’employés |
| Présences | CRUD local implémenté, récapitulatif mensuel et export CSV |
| Congés | Création, consultation et décision d’approbation/refus implémentées; pas de modification ni suppression d’une demande dans l’interface |
| Reports & Analytics | 5 rapports calculés côté navigateur, impression navigateur et export CSV |
| Settings | Préférences, profil d’affichage Admin, sauvegarde/import/export et réinitialisation locale |
| Employee Portal | Très partiel : identité de session et déconnexion uniquement |
| Positions | Absent comme entité/module; le titre de poste est un champ texte d’employé |
| Payroll | Absent comme processus; seul un salaire annuel est stocké et agrégé dans des vues/rapports |
| Notifications | Partiel : badge local lié aux congés en attente et journal d’activité; pas de livraison de notifications à l’Employee |

## 2. Dashboard Admin

Source principale : [`employee-management/assets/js/pages/admin/dashboard.js`](employee-management/assets/js/pages/admin/dashboard.js); données calculées par les services Attendance, Department, Employee, Leave et Activity.

### Indicateurs

| Indicateur | Calcul / source |
|---|---|
| Total Employees | Nombre de fiches employé, tous statuts confondus |
| Active Employees | Fiches dont `status === "Active"`; le sous-texte indique leur part du total |
| Inactive Employees | Statuts `Inactive` ou `Terminated`; `On Leave` n’est pas inclus dans ce chiffre |
| Total Departments | Nombre de départements; le sous-texte compte ceux dont le statut est `Active` |
| Present Today | Présences `Present` + `Late` + `Half-day` à la date locale courante |
| Absent Today | Nombre de lignes Attendance `Absent` pour aujourd’hui; ce ne sont pas des absences générées automatiquement |
| Pending Leaves | Nombre total de demandes dont le statut est `Pending`; sous-texte : jours approuvés cumulés |

Le panneau de présence du jour montre les comptes `Present`, `Late`, `Half-day`, `Absent`, le nombre de fiches enregistrées et la couverture `fiches enregistrées / employés actifs`. Les heures totales ne sont pas un KPI du Dashboard.

### Graphiques et panneaux

1. **Employees by Department** — donut, effectif affecté par département, sans exclure les employés inactifs.
2. **Attendance Statistics** — donut des statuts sur toutes les fiches Attendance stockées, pas seulement aujourd’hui.
3. **Monthly Recruitment** — barres des embauches pour les six mois calendaires courants précédents, à partir de `hireDate`.
4. **Leave Request Statistics** — barres par type de congé sur l’ensemble des demandes.
5. **Pending Leave Requests** — jusqu’à 4 demandes en attente (service trié par date de demande), avec boutons Approve et Reject.
6. **Today's Attendance Overview** — détails opérationnels des comptes de présence du jour.
7. **Recent Employees** — jusqu’à 5 fiches triées par date d’embauche décroissante.
8. **Recent Activities** — jusqu’à 6 évènements récents du journal local.

Les quatre graphiques sont rendus par [`employee-management/assets/js/components/charts.js`](employee-management/assets/js/components/charts.js). Les panneaux relient aux pages de gestion.

### Actions rapides

- Add Employee : ouvre le formulaire de création.
- Record Attendance : ouvre le formulaire de présence.
- Review Leaves : ouvre le filtre des demandes Pending.
- View Reports : ouvre Reports & Analytics.
- Approve / Reject sur les demandes en attente : modifie le statut sans note depuis le Dashboard, journalise l’action et rafraîchit l’affichage.

Le Dashboard n’a pas de sélecteur jour/semaine/mois/année/département dans son code. La recherche globale est une navigation de recherche, pas un filtre analytique du Dashboard.

## 3. Modules et fonctionnalités Admin

### 3.1 Employee Management

Sources : [`employee-management/assets/js/pages/admin/employees.js`](employee-management/assets/js/pages/admin/employees.js), [`employee-management/assets/js/pages/admin/employee-details.js`](employee-management/assets/js/pages/admin/employee-details.js), [`employee-management/assets/js/components/employee-modal.js`](employee-management/assets/js/components/employee-modal.js), [`employee-management/assets/js/services/employee.service.js`](employee-management/assets/js/services/employee.service.js).

**Objectif métier.** Tenir un répertoire RH de fiches employé, les rattacher à un département et consulter des données d’emploi, de contact, de rémunération, de présence et de congé.

**Opérations et actions disponibles.**

- **Create / Read / Update / Delete** sur les fiches locales.
- ID généré séquentiellement au format `EMP-####` avec contrôle des collisions.
- Répertoire filtrable par département, statut et type d’emploi; recherche sur nom, e-mail, intitulé de poste et département; tri et pagination.
- Consultation d’une fiche détaillée, édition, suppression confirmée et export CSV des résultats filtrés.
- Cartes du répertoire : effectif total, effectif actif, inactif/sorti et somme de salaire des fiches actuellement filtrées (« Filtered Payroll »).
- Détail : contact/personnel, salaire, heures cumulées des présences et jours de congé approuvés; jusqu’à 6 présences et 5 congés récents affichés.

**Champs du formulaire.**

| Groupe | Champs |
|---|---|
| Personnel | `firstName`, `lastName`, `email`, `phone`, `gender`, `dateOfBirth`, `address`, `photo` |
| Emploi | `jobTitle`, `departmentId`, `employmentType`, `status`, `hireDate`, `salary` annuel en USD |
| Contact d’urgence (objet imbriqué) | `name`, `phone`, `relationship` |

Photo : URL ou image convertie en data URL locale; fichier de plus de 400 KB refusé. `jobTitle` est du texte libre, pas une relation Position.

**Validations métier.** Prénom, nom, e-mail, téléphone, titre, département, type d’emploi, date d’embauche, salaire et statut requis. E-mail au format contrôlé et unicité insensible à la casse après trim; téléphone selon une regex de 7 à 20 caractères autorisés; salaire numérique non négatif. Téléphone de contact d’urgence contrôlé s’il est renseigné. Le genre, la date de naissance, l’adresse, la photo, le lien URL de la photo et la cohérence temporelle entre naissance et embauche ne sont pas validés par le service.

**Valeurs prévues.**

- Types : `Full-time`, `Part-time`, `Contract`, `Intern`.
- Statuts : `Active`, `Inactive`, `On Leave`, `Terminated`.
- Genre : `Female`, `Male`, `Non-binary`, `Prefer not to say`.

**Relations et suppression.** `departmentId` relie la fiche au département; les présences et congés référencent l’employé par `employeeId`; un département peut pointer vers un employé via `managerId`. Supprimer un employé supprime localement ses présences et demandes de congé, puis vide tout `managerId` qui le référence. L’e-mail de la fiche n’est pas relié à un compte Laravel par le code.

### 3.2 Department Management

Sources : [`employee-management/assets/js/pages/admin/departments.js`](employee-management/assets/js/pages/admin/departments.js), [`employee-management/assets/js/services/department.service.js`](employee-management/assets/js/services/department.service.js).

**Objectif métier.** Organiser les fiches employé par département et afficher effectif, actifs, manager et date de création.

**Opérations et actions disponibles.**

- Create / Read / Update / Delete des départements, ID généré `DEP-###`.
- Fiche détaillée des membres et de leur statut; sélection de plusieurs employés non-membres et action Assign Selected.
- Suppression directe avec confirmation si aucun membre; si membres présents, choix obligatoire d’un département de destination avant suppression. Sans autre département, suppression refusée.
- Filtre par statut, recherche globale sur le nom du département ou le manager, tri et pagination.
- Pas de bouton d’export CSV dans ce module.

**Formulaire et validations.** Champs `name` (requis, unique insensible à la casse après trim), `description`, `managerId`, `status` requis (`Active` ou `Inactive`) et `createdAt` (date). L’existence du manager fourni n’est pas validée dans le service.

**Relations et effets.** `managerId` pointe vers un employé; `employee.departmentId` est l’affectation inverse. Les compteurs de membres/actifs et `managerName` sont calculés à l’affichage, non stockés comme attributs métier. La réaffectation lors d’une suppression met à jour le `departmentId` des employés avant de retirer le département.

### 3.3 Attendance Management

Sources : [`employee-management/assets/js/pages/admin/attendance.js`](employee-management/assets/js/pages/admin/attendance.js), [`employee-management/assets/js/services/attendance.service.js`](employee-management/assets/js/services/attendance.service.js), [`employee-management/assets/js/utils/helpers.js`](employee-management/assets/js/utils/helpers.js).

**Objectif métier.** Enregistrer manuellement une présence par employé et par date, avec heures, durée calculée et statut.

**Opérations et actions disponibles.** Create / Read / Update / Delete; filtres employé, date exacte, mois et statut; recherche globale sur nom/statut; tri, pagination, export CSV; bascule Attendance Log / Monthly Summary. Le résumé mensuel par employé affiche jours enregistrés, comptes par statut et heures totales.

**Champs.** `employeeId`, `date`, `status`, `checkIn`, `checkOut`, `notes`. Les heures calculées apparaissent en aperçu et sont stockées dans `workingHours`.

**Validations et calculs.**

- Employé, date et statut requis; une seule fiche pour une paire employé/date.
- Si le statut n’est pas `Absent`, `checkIn` doit être fourni. `checkOut` reste facultatif; lorsqu’arrivée et départ sont tous deux fournis, départ doit être strictement postérieur à l’arrivée.
- `Absent` force `checkIn` et `checkOut` à vide et `workingHours` à 0.
- Les heures sont calculées en décimal, arrondies à deux décimales. Si une des deux heures manque, résultat 0; les horaires traversant minuit ne sont pas pris en charge.
- Statuts : `Present`, `Absent`, `Late`, `Half-day`.

Le résumé quotidien ne crée pas de lignes absentes pour les employés sans fiche. `presentEffective` (présent + retard + demi-journée) et les comptes de statuts sont dérivés des lignes. Le résumé mensuel fait ses agrégats sur les enregistrements du mois sélectionné.

### 3.4 Leave Management

Sources : [`employee-management/assets/js/pages/admin/leaves.js`](employee-management/assets/js/pages/admin/leaves.js), [`employee-management/assets/js/services/leave.service.js`](employee-management/assets/js/services/leave.service.js), [`employee-management/assets/js/utils/helpers.js`](employee-management/assets/js/utils/helpers.js).

**Objectif métier.** Enregistrer une demande au nom d’un employé et permettre à l’Admin de la consulter, l’approuver ou la refuser.

**Opérations et actions disponibles.**

- Create : formulaire Admin « New Leave Request » crée toujours une demande `Pending`.
- Read : tableau, filtres et détail avec demandeur, dates, durée, motif, décision et note.
- Décision : Approve / Reject dans le tableau, le détail ou le Dashboard; une note est saisissable depuis le détail. Le raccourci tableau/Dashboard enregistre une note vide.
- Export CSV des demandes filtrées.
- **Pas de modification des champs d’une demande ni de suppression dans l’interface Admin actuelle** : ce module n’est pas un CRUD complet.

**Champs.** `employeeId`, `leaveType`, `startDate`, `endDate`, `reason`; champs système `id`, `days`, `requestDate`, `status`, `reviewedBy`, `reviewedAt`, `reviewNote`.

**Validations, statuts et workflow.**

- Employé, type, dates et motif requis; fin de période ne peut précéder le début.
- `days` est le nombre de jours calendaires inclus, sans exclusion de week-ends/jours fériés.
- Une période approuvée ne peut chevaucher une autre période approuvée du même employé. Les demandes Pending/Rejected ne bloquent pas une nouvelle demande.
- Une approbation re-vérifie la validité des dates et l’absence de chevauchement approuvé.
- Types : `Annual Leave`, `Sick Leave`, `Personal Leave`, `Unpaid Leave`, `Other`.
- Statuts : `Pending` → `Approved` ou `Rejected`. Le service n’impose pas de transition seulement depuis Pending; l’interface n’affiche les contrôles de décision que pour Pending.
- La décision renseigne le nom du réviseur (profil d’affichage Admin, sinon nom authentifié, sinon `Administrator`), `reviewedAt` et la note; elle ajoute aussi une activité locale.

**Limites.** Aucun compteur de droits/solde, politique d’accumulation, calcul de jours ouvrés, annulation Employee ni notification à l’Employee n’est implémenté. Le formulaire Admin sélectionne un employé mais n’assure pas une validation métier de l’existence de son identifiant au-delà de l’interface.

### 3.5 Payroll Management

**État : partiel (données de rémunération seulement), pas de module de paie.**

Le formulaire employé stocke `salary` comme salaire annuel en USD. Le répertoire calcule la somme des salaires des résultats filtrés; les rapports Employee/Department agrègent ces valeurs sous les libellés Annual Payroll, Average Salary, Combined Payroll et Payroll Allocation. Ces sommes ne représentent pas une paie exécutée.

Non identifié dans le code source : période de paie, bulletin de salaire, retenues, impôts, avantages, virement/paiement, approbation de paie, historique de paie ou endpoint de paie. Aucune table ni service Payroll distinct n’est présent.

### 3.6 Reports & Analytics

Sources : [`employee-management/assets/js/pages/admin/reports.js`](employee-management/assets/js/pages/admin/reports.js), [`employee-management/assets/js/services/report.service.js`](employee-management/assets/js/services/report.service.js).

**Objectif métier.** Calculer localement des indicateurs de personnel, d’organisation, de présence, d’exceptions et de congé.

| Rapport | Contenu / KPIs principaux |
|---|---|
| Employee Report | Nombre correspondant, actifs, somme annuelle des salaires, salaire moyen; répartition par statut et type |
| Department Report | Nombre de départements, membres affectés, départements actifs, somme annuelle des salaires; effectif et paie par département |
| Attendance Report | Total de fiches, taux ` (fiches - absences) / fiches`, heures, retards + demi-journées; statuts et fiches par département |
| Absence Report | Exceptions = tout statut autre que Present; absences complètes, retards, demi-journées; détail par département |
| Leave Report | Demandes, en attente, approuvées, jours approuvés; répartitions par statut et type |

Filtres UI communs : date de début/fin, département, employé; sélection de type de rapport et recherche sur le titre. Export CSV et bouton Print (impression navigateur). Les graphiques sont donut + barres horizontales. Pas de génération PDF côté code de rapport.

Le filtrage dépend du rapport : dates d’embauche pour Employees; date de fiche pour Attendance/Absences; date de début de congé pour Leaves; le calcul Department ne filtre pas selon les dates malgré l’affichage du filtre. Les données proviennent des mêmes collections `localStorage`, sans API ni couche analytique serveur.

### 3.7 Settings

Sources : [`employee-management/assets/js/pages/admin/settings.js`](employee-management/assets/js/pages/admin/settings.js), [`employee-management/assets/js/services/settings.service.js`](employee-management/assets/js/services/settings.service.js), [`employee-management/assets/js/config/config.js`](employee-management/assets/js/config/config.js).

**Préférences d’espace de travail.**

- Général : `appName`, `companyName` (requis par le gestionnaire d’évènement), `companyLogo` (URL ou fichier).
- Apparence : thème `light`/`dark` et sidebar `expanded`/`collapsed`.
- Profil d’affichage Admin : `displayName`, `title`, `photo`. Le nom/e-mail/role du compte authentifié sont affichés en lecture seule. Mot de passe, e-mail de connexion et rôle ne sont pas modifiables depuis Settings.
- Images locales : fichiers d’au plus 400 KB encodés en data URL.

**Gestion des données locales.**

- Export JSON : télécharge employés, départements, présences, congés, activités et paramètres.
- Import JSON : requiert au minimum des tableaux `employees`, `departments`, `attendance`, `leaves`; remplace les collections présentes, reprend activités si fournies et applique les paramètres si fournis. Le contrôle porte sur la structure de premier niveau, pas sur chaque objet métier ou ses relations.
- Clear Business Data : vide employés, départements, présences, congés et activités; conserve Settings.
- Reset Application Data : demande de saisir `RESET`, rétablit paramètres par défaut et dataset de démonstration.
- Affiche des compteurs de fiches locales.

La langue n’est pas une préférence implémentée dans ce module; une interface multilingue n’est pas identifiée dans le code.

### 3.8 Autres fonctions de l’interface Admin

- **Détails employé** (`pages/admin/employee-details.html`, `pages/admin/employee-details.js`) : lecture des données et raccourcis d’édition/suppression; ce n’est pas un dossier de consultation Employee.
- **Recherche globale** (`assets/js/components/search.js`) : recherche adaptée à la vue courante; depuis les pages Admin elle est gérée par le callback de la page ou mène au répertoire employé.
- **Tableaux partagés** (`assets/js/components/data-table.js`) : tri, pagination, choix 10/25/50 lignes et états vides.
- **Toasts, confirmations et modales** (`components/notification.js`, `components/modal.js`) : feedback et confirmations UI, pas des messages persistés dans un centre de notification.
- **Activité** (`services/activity.service.js`) : journal local plafonné à 100 éléments avec type, module, titre, description, acteur et timestamp.
- **Badge/centre de notifications Admin** (`components/navbar.js`) : badge = nombre de demandes Pending; liste = jusqu’à 5 activités récentes. Ce n’est ni une file distincte d’évènements ni un canal de notification Employee.

## 4. Modèle de données et relations

Toutes les entités métier ci-dessous sont des objets JSON dans le stockage local du navigateur, sous des clés centralisées dans `employee-management/assets/js/config/config.js`. Les enrichissements d’affichage (nom complet, nom de département, compteurs, heures) sont calculés par les services, non des tables relationnelles.

| Entité / clé | Champs persistés observés | Relations |
|---|---|---|
| Employee / `ems_employees` | `id`, `firstName`, `lastName`, `email`, `phone`, `photo`, `gender`, `dateOfBirth`, `address`, `jobTitle`, `departmentId`, `employmentType`, `hireDate`, `salary`, `status`, `emergencyContact{name, phone, relationship}` | `departmentId` → Department; identifiant référencé par Attendance, Leave et le `managerId` de Department |
| Department / `ems_departments` | `id`, `name`, `description`, `managerId`, `createdAt`, `status` | `managerId` → Employee; Employees pointent en retour par `departmentId` |
| Attendance / `ems_attendance` | `id`, `employeeId`, `date`, `checkIn`, `checkOut`, `workingHours`, `status`, `notes` | `employeeId` → Employee |
| Leave / `ems_leaves` | `id`, `employeeId`, `leaveType`, `startDate`, `endDate`, `days`, `reason`, `requestDate`, `status`, `reviewedBy`, `reviewedAt`, `reviewNote` | `employeeId` → Employee |
| Activity / `ems_activities` | `id`, `type`, `module`, `title`, `description`, `actor`, `timestamp` | Références sous forme de texte à l’acteur/module; pas de FK |
| Settings / `ems_settings` | `appName`, `companyName`, `companyLogo`, `theme`, `sidebarCollapsed`, `adminProfile{displayName, photo, title}` | Pas d’entité compte; profil de présentation uniquement |
| Seed metadata / `ems_seed_meta` | `initialized`, `mode`, `updatedAt` | Contrôle d’initialisation locale |
| Compte authentifié / table Laravel `users` | `id`, `name`, `email`, `email_verified_at`, hash `password`, `role`, timestamps et remember token | Aucune relation code-source entre User et Employee métier |

Les données démo sont assemblées dans [`employee-management/assets/js/utils/seed.js`](employee-management/assets/js/utils/seed.js), non lues depuis des fichiers JSON. `ensureDemoDataSeeded()` les charge seulement si la metadata n’indique pas une initialisation et qu’aucune clé métier n’est déjà présente; sinon elle conserve les données trouvées. Le stockage est par navigateur/origine et non synchronisé entre comptes, navigateurs ou appareils.

## 5. Règles métier et workflows

### Règles transversales observées

- Les IDs métier sont des chaînes préfixées (`EMP`, `DEP`, `ATT`, `LVE`, `ACT`) générées localement; absence de contrainte FK côté serveur.
- Les activités sont enregistrées par plusieurs mutations métier, sans journal d’audit serveur.
- Suppression d’un employé : supprime ses Attendance et Leave et retire les références `managerId`.
- Suppression d’un département avec membres : exige une destination existante et transfère tous ses membres avant suppression.
- Présences : unicité locale employé/date; aucune génération automatique d’absence pour les employés sans ligne.
- Congés : durée calendaire inclusive; seuls les congés déjà Approved empêchent un chevauchement pour le même employé.
- `salary` est annuel en USD; aucune règle de période/fréquence de paie.
- Les règles métier sont des validations JavaScript côté client, pas des validations sur une API métier.

### Workflow Admin — cycle du congé

| Étape | Acteur / action | État et effet |
|---|---|---|
| 1 | Admin ouvre New Leave Request, choisit employé, type, dates et motif | Le service valide champs, période et chevauchement approuvé |
| 2 | L’application crée une demande | ID `LVE-####`, durée calendaire inclusive, `Pending`, champs de revue vides |
| 3 | Admin consulte la demande depuis le tableau, le Dashboard ou le badge | Lecture des détails et de l’historique de revue |
| 4a | Admin approuve | Passe à `Approved` si dates/chevauchement valides; enregistre réviseur/date/note et activité |
| 4b | Admin refuse | Passe à `Rejected`; enregistre réviseur/date/note et activité |
| 5 | Le Dashboard, les filtres et rapports recalculent leurs agrégats | Aucun envoi de notification à l’employé n’est identifié |

### Workflow Admin — réorganisation

`Admin crée/modifie un département → assigne des employés (departmentId) → consulte les effectifs et le manager → pour supprimer un département occupé, choisit une destination → les employés sont réaffectés → le département source est supprimé.`

### Workflow Admin — enregistrement de présence

`Admin sélectionne un employé et une date → entre statut et heures → le service refuse un doublon employé/date et valide les heures → workingHours est calculé ou fixé à 0 pour Absent → Dashboard, résumé mensuel et rapports relisent la collection locale.`

### Workflow de compte

`Formulaire de connexion → Laravel valide l’email/mot de passe et crée une session → le frontend récupère /api/me → role admin mène au Dashboard Admin; role user (alias Employee dans le frontend) mène à la page Employee. Déconnexion → POST /api/logout et redirection login.`

## 6. Permissions et limites d’accès

| Rôle | Comportement dans le code |
|---|---|
| `admin` | `requireRole('admin')` protège la page de redirection et chaque page Admin dans le frontend; le menu affiche les écrans Admin |
| `user` | Valeur de rôle en base; `auth.service.js` la convertit en rôle applicatif `employee` et `requireRole('employee')` l’accepte |
| `employee` | Alias accepté par le frontend pour la page Employee; la migration Laravel définit toutefois `role` comme enum `admin`/`user` |

La garde de rôle est exécutée côté JavaScript après `/api/me`. Dans le backend inspecté, les routes métier n’existent pas; les collections locales sont manipulées directement depuis le navigateur. Ainsi, cette garde améliore le routage/UI mais n’équivaut pas à une autorisation serveur sur les données métier. Il n’existe pas de permission granulée (manager, département, self-only) dans le code métier.

Non identifié dans le code source :

- Une liaison entre l’adresse e-mail de la fiche Employee et un compte Laravel.
- Une règle qui limite un Employee à consulter uniquement sa propre fiche ou ses propres congés/présences.
- Une page Admin de création, désactivation ou changement de rôle des comptes utilisateurs.
- Une validation serveur Admin/Employee pour les mutations métier.

## 7. Interactions Admin / Employee

### Capacités observées et état de l’Employee

La page Employee (`employee-management/pages/employee/index.html` et `employee-management/assets/js/pages/employee/index.js`) affiche le nom et l’e-mail du compte authentifié et permet la déconnexion. Elle n’appelle aucun service Employee, Attendance ou Leave.

| Fonction | Ce que l’Admin fait réellement | Employee peut consulter/modifier dans le portail actuel | Action Employee vers Admin / validation |
|---|---|---|---|
| Fiche employé | Crée, lit, modifie ou supprime les champs RH de la fiche | Le portail n’affiche ni cette fiche RH ni salaire, statut, poste ou département; pas d’édition | Demande/canal : Non identifié dans le code source. Les modifications nécessitant l’Admin : Non identifié dans le code source |
| Affectation et départements | Crée/modifie/supprime des départements, choisit manager, assigne et réaffecte les employés | Pas de consultation de département/équipe | Demande de mutation ou validation Employee : Non identifié dans le code source |
| Présence | Enregistre, modifie, supprime et consulte toutes les lignes; exporte et agrège | Pas d’écran de pointage, de feuille personnelle ou de correction | Demande de correction/validation Admin : Non identifié dans le code source |
| Congé | Crée une demande au nom d’un employé, consulte et approuve/refuse les demandes Pending | Aucun formulaire de demande, historique ou statut visible côté Employee | Le workflow de demande Employee n’est pas implémenté; validation Admin est représentée uniquement par la décision sur une demande locale déjà créée |
| Salaire/paie | Modifie le salaire annuel sur la fiche et voit des sommes analytiques | Aucun bulletin ni salaire dans la page Employee | Demande de changement de salaire / approbation : Non identifié dans le code source |
| Profil et connexion | Modifie le profil d’affichage Admin; gère le compte Admin via le microservice et non Settings | Employee peut afficher son nom/e-mail authentifiés et se déconnecter | Changement de profil Employee : Non identifié dans le code source; réinitialisation du mot de passe existe via auth, hors portail métier |
| Rapports | Consulte les données agrégées globales et exporte/ imprime | Aucun rapport Employee dédié | Demande d’accès/correction : Non identifié dans le code source |

Les formulaires de congé Admin et les actions d’approbation ne constituent pas une soumission Employee : le formulaire choisit un employé arbitraire dans une liste et stocke la demande dans le `localStorage` de l’origine. Aucun acteur Employee n’est rattaché à cette mutation.

### Pistes à développer pour un rôle Employee cohérent — non implémentées

Les éléments ci-dessous sont des conséquences de l’écart fonctionnel observé, pas des fonctionnalités existantes :

1. Une vue « Mes informations » dérivée du compte authentifié et d’une liaison fiable compte ↔ fiche Employee, avec liste explicite des champs personnels modifiables.
2. Consultation de ses propres présences et de leur historique; si une correction est autorisée, demande traçable plutôt que modification directe des données Admin.
3. Soumission de demande de congé par l’employé authentifié, sans champ libre permettant de choisir un autre `employeeId`; suivi du statut, de la note de revue et possibilité d’annulation selon règles à décider.
4. Notifications de décision de congé et traitement d’une décision Admin dans une source commune (serveur), plutôt que des états de navigateur indépendants.
5. Des contrôles d’accès côté API limitant l’Employee à ses données propres et maintenant les décisions Admin exclusivement administratives.

Avant d’implémenter ces pistes, les règles de modification de profil, d’annulation, d’accès au salaire, de corrections Attendance, de soldes de congé et de visibilité des motifs doivent être définies. Non identifié dans le code source : les politiques métier correspondantes.

## 8. Architecture technique, stockage et authentification

### Organisation utile

| Emplacement | Rôle |
|---|---|
| `employee-management/pages/admin/*.html` | Shell HTML des pages Admin; charge le module ES propre à la page |
| `employee-management/pages/employee/index.html` | Page Employee minimale |
| `employee-management/assets/js/pages/admin/*.js` | Orchestration de vue et évènements par module |
| `employee-management/assets/js/pages/employee/index.js` | Vérification de rôle, identité affichée et déconnexion |
| `employee-management/assets/js/components/` | Layout, navbar, sidebar, tables, modales, graphiques, recherche et toasts |
| `employee-management/assets/js/services/` | Services métier locaux (employee, department, attendance, leave, report, settings, activity) et client d’API d’auth |
| `employee-management/assets/js/utils/` | Stockage, validation, formatage, helpers, dataset démo et skeletons |
| `authentification/routes/api.php` | Routes du microservice d’authentification |
| `authentification/app/Http/Controllers/AuthController.php` | Connexion, déconnexion, profil courant, reset mot de passe |
| `authentification/app/Models/User.php` + `database/migrations/` | Modèle User, enum de rôle, sessions et migration Sanctum |
| `authentification/frontend/` | Écrans login, forgot-password, reset-password et client API/auth |

Les pages Admin utilisent `initAdminPage()` (`components/layout.js`) : initialise thème/sidebar, rend le shell et skeleton, appelle `requireRole('admin')`, initialise éventuellement les données de démo, puis rend le module. Une erreur de session/API donne un état d’erreur avec retry.

### Stockage et transports

- CRUD métier : `readCollection` / `writeCollection` (`utils/storage.js`) lisent/écrivent JSON dans `localStorage`. Les clés sont `ems_employees`, `ems_departments`, `ems_attendance`, `ems_leaves`, `ems_settings`, `ems_activities`, `ems_seed_meta`.
- La couche stockage récupère une valeur JSON corrompue avec un fallback et journalise un avertissement; les écritures échouées lèvent une erreur. Les collections inattendues non-array sont réinitialisées en tableau vide.
- Authentification : frontend appelle l’API Laravel à `http://127.0.0.1:8000/api`, avec `credentials: include`, cookies de session et jeton CSRF `X-XSRF-TOKEN` pour les méthodes non sûres. Les données de rôle/profil ne servent pas à stocker les données RH.
- Le code actuel n’utilise pas un token Bearer stocké pour la session. `User` a le trait `HasApiTokens` et une table personal access tokens existe, mais aucun appel `createToken()` n’est identifié dans le flux inspecté.
- Données démo produites par JavaScript (`utils/seed.js`) et non par fichiers JSON métier.

### API et endpoints présents

Base frontend observée : `http://127.0.0.1:8000/api`. Les méthodes et chemins correspondent à `authentification/routes/api.php`.

| Méthode | Endpoint | Accès / rôle |
|---|---|---|
| GET | `/api/` | Public; retourne les métadonnées/état du service |
| POST | `/api/login` | Public, throttle `5/min`; valide email/mot de passe, ouvre la session et retourne `name`, `email`, `role` |
| POST | `/api/forgot-password` | Public, throttle `5/min`; demande un lien de réinitialisation |
| POST | `/api/reset-password` | Public, throttle `5/min`; token, email, password min. 8 et confirmation; révoque les jetons après reset |
| GET | `/api/me` | Protégé `auth:sanctum`; profil utilisateur courant |
| GET | `/api/user` | Protégé `auth:sanctum`; utilisateur courant |
| POST | `/api/logout` | Protégé `auth:sanctum`; invalide la session et, si applicable, supprime le PAT courant |

`/sanctum/csrf-cookie` est utilisé pour initialiser le cookie CSRF; il est fourni par Sanctum, non déclaré comme route métier dans `routes/api.php`. `bootstrap/app.php` active `statefulApi()`. Le reset par e-mail génère un lien vers `reset-password.html`; la configuration de reset annonce une expiration de 60 minutes.

Non identifié dans le code source : endpoints CRUD API pour Employees, Departments, Attendance, Leaves, Reports, Settings, Positions ou Payroll; route `/api/register`; politique serveur qui autorise `admin` mais refuse `user` sur une mutation RH.

## 9. Fonctionnalités absentes ou partielles et divergences documentaires

| Sujet | Conclusion fondée sur le code |
|---|---|
| Positions | Aucun service, page, modèle ou objet Position identifié. `jobTitle` est une chaîne libre dans Employee. |
| Payroll | Aucun module de traitement de paie. Agrégations calculées à partir de `salary` annuel uniquement. |
| Portail Employee | Page d’identité authentifiée et bouton logout seulement; pas de CRUD Employee self-service, demandes, attendance ou rapports. |
| CRUD Leave complet | Création, lecture et décision; pas de mise à jour/suppression des demandes dans l’interface. |
| API RH | Aucune route métier Laravel; données gérées sur le client dans `localStorage`. |
| Notifications Employee | Aucun canal d’envoi/centre Employee; UI Admin présente badge Pending et activités récentes. |
| Langues | Pas de mécanisme i18n/langue observé dans le code consulté; des chaînes UI sont en anglais et certaines chaînes d’état vide en français. |
| PDF des rapports | Le code Reports imprime la page avec `window.print()` et exporte CSV; génération PDF non identifiée. |
| Permissions serveur/self-service | Non identifié dans le code source; contrôle des rôles effectué par les pages frontend et l’API d’auth ne sert pas les données métier. |
| Import sécurisé des entités | Le JSON import vérifie des tableaux de premier niveau mais pas la validité métier de chaque ligne ou les relations. |

Le [`README.md`](README.md) décrit une architecture antérieure ou plus ambitieuse sur plusieurs points. Le code courant ne confirme pas les fichiers JSON initiaux, le CRUD Positions, l’enregistrement des tokens Bearer dans `localStorage`, la route Register ni la page Employee en self-service. Le Dashboard courant affiche 7 KPIs et 4 graphiques; il n’a pas les filtres globaux jour/semaine/mois/année/département annoncés dans le README. Les fonctionnalités ci-dessus sont documentées selon le code, non selon la seule description du README.

## 10. Références principales

- Navigation/configuration : [`employee-management/assets/js/config/config.js`](employee-management/assets/js/config/config.js)
- Dashboard : [`employee-management/assets/js/pages/admin/dashboard.js`](employee-management/assets/js/pages/admin/dashboard.js)
- Données et validations métier : `employee-management/assets/js/services/` (employee, department, attendance, leave, report, settings, activity)
- Garde et session frontend : [`employee-management/assets/js/middleware/auth-guard.js`](employee-management/assets/js/middleware/auth-guard.js), [`employee-management/assets/js/services/auth.service.js`](employee-management/assets/js/services/auth.service.js), [`employee-management/assets/js/services/api.js`](employee-management/assets/js/services/api.js)
- Employee UI : [`employee-management/pages/employee/index.html`](employee-management/pages/employee/index.html), [`employee-management/assets/js/pages/employee/index.js`](employee-management/assets/js/pages/employee/index.js)
- Auth backend : [`authentification/routes/api.php`](authentification/routes/api.php), [`authentification/app/Http/Controllers/AuthController.php`](authentification/app/Http/Controllers/AuthController.php), [`authentification/app/Models/User.php`](authentification/app/Models/User.php)
- Auth frontend/runtime : `authentification/frontend/js/auth.js`, `authentification/frontend/js/api.js`, `authentification/bootstrap/app.php`, `authentification/config/sanctum.php`, `authentification/config/auth.php`, `authentification/app/Providers/AppServiceProvider.php`
- Schéma d’auth : `authentification/database/migrations/0001_01_01_000000_create_users_table.php`, `authentification/database/migrations/2026_12_18_222012_create_personal_access_tokens_table.php`
- Stockage, validation et données de démonstration : `employee-management/assets/js/utils/storage.js`, `employee-management/assets/js/utils/validation.js`, `employee-management/assets/js/utils/seed.js`
