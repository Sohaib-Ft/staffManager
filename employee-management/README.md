# Employee Management System – Administrator Panel

The Main Application (`employee-management/`) is a standalone HTML5, Tailwind CSS, and Vanilla ES6+ JavaScript application that provides the Administrator Panel and employee area for StaffManager. The Laravel + Sanctum Authentication Microservice under `authentification/` handles login, password reset, and sessions only; the sole dashboard is `employee-management/pages/admin/dashboard.html`.

## Architecture & Project Structure

```text
employee-management/
├── index.html                          # Session-aware entry router (redirects by authenticated role)
├── README.md
├── pages/
│   ├── admin/
│   │   ├── index.html                  # Redirects to dashboard.html
│   │   ├── dashboard.html              # Module 1: HR KPIs, 4 dynamic charts, activity & quick actions
│   │   ├── employees.html              # Module 2: Employee CRUD, search, filters, sorting, pagination, CSV
│   │   ├── employee-details.html       # Module 2b: Detailed employee profile, attendance & leave history
│   │   ├── departments.html            # Module 3: Department CRUD, member assignment & safe reassignment delete
│   │   ├── attendance.html             # Module 4: Attendance logging, working hours calc, daily & monthly summaries
│   │   ├── leaves.html                 # Module 5: Leave review, approval/rejection, overlap prevention & logs
│   │   ├── reports.html                # Module 6: 5 dynamic reports, filters, charts, CSV export & print layout
│   │   └── settings.html               # Module 7: General branding, theme, profile display & JSON data tools
│   └── employee/
│       └── index.html                  # Employee landing placeholder
└── assets/
    ├── css/style.css                   # Typography, collapsible sidebar layout, print rules & transitions
    ├── images/
    └── js/
        ├── app.js                      # Entry session check & role router
        ├── config/
        │   ├── config.js               # Auth URLs, Local Storage keys, routes & default settings
        │   └── tailwind-config.js      # Pre-paint dark mode class bootstrap & Tailwind CDN theme config
        ├── middleware/
        │   └── auth-guard.js           # Protects admin pages via GET /api/me before rendering UI
        ├── services/
        │   ├── api.js                  # Credentialed Fetch wrapper with Sanctum CSRF handling
        │   ├── auth.service.js         # Session check, role routing, and POST /api/logout
        │   ├── activity.service.js     # Activity log (ems_activities)
        │   ├── employee.service.js     # Employee CRUD, duplicate email guard & CSV export (ems_employees)
        │   ├── department.service.js   # Department CRUD, dynamic counts & safe deletion (ems_departments)
        │   ├── attendance.service.js   # Attendance CRUD, duplicate date guard & summaries (ems_attendance)
        │   ├── leave.service.js        # Leave CRUD, approval workflow & overlap validation (ems_leaves)
        │   ├── report.service.js       # Real-time aggregation for all 5 reports
        │   └── settings.service.js     # Theme, sidebar & branding persistence (ems_settings)
        ├── components/
        │   ├── layout.js               # Auth guard gate + Sidebar/Navbar shell coordination
        │   ├── sidebar.js              # Collapsible desktop & mobile drawer navigation
        │   ├── navbar.js               # Breadcrumbs, search, notifications, theme switch & profile menu
        │   ├── modal.js                # Reusable modal & confirmation dialogs (including typed RESET)
        │   ├── notification.js         # Toast notification queue
        │   ├── data-table.js           # Sortable, paginated table + empty state helper
        │   ├── charts.js               # Pure SVG Donut, Bar, and Horizontal Bar charts with tooltips
        │   └── employee-modal.js       # Shared Add/Edit Employee modal
        ├── utils/
        │   ├── storage.js              # Centralized Local Storage wrapper with corruption recovery & ID gen
        │   ├── seed.js                 # Initial demo HR dataset generator
        │   ├── validation.js           # Field & form validation helpers
        │   ├── helpers.js              # Date math, working hours, CSV/JSON download, HTML escaping
        │   ├── formatters.js           # Dates, currency, hours, relative time & status badges
        │   └── icons.js                # Inline Lucide SVG icon helper
        └── pages/admin/                # Page controllers for each admin module
```

## Implemented Functionalities

1. **Reusable Admin Layout**: Collapsible desktop sidebar, responsive mobile drawer, breadcrumbs, global notifications popover (showing pending leave count and recent activities), Light/Dark mode toggle, and administrator profile menu with Sanctum logout.
2. **Dashboard**: 7 dynamic KPI cards (Total, Active, Inactive employees, Departments, Present Today, Absent Today, Pending Leaves), 4 SVG charts (Department Distribution, Attendance Breakdown, 6-Month Recruitment, Leave Types), Pending Leave quick actions, Today's Attendance overview, Recent Employees, and Recent Activities.
3. **Employee Management & Details**: Full CRUD with reusable modal, unique generated IDs (`EMP-XXXX`), duplicate email prevention, photo upload/URL, emergency contact, search, multi-filter (department, status, employment type), column sorting, pagination, CSV export, and dedicated `employee-details.html` profile page.
4. **Department Management**: Full CRUD, dynamic member counts, department details & bulk employee assignment modal, and safe deletion that requires reassigning members before deleting a non-empty department.
5. **Attendance Management**: Record/edit/delete attendance, automatic working hours calculation, duplicate employee+date prevention, daily statistics strip, monthly per-employee summary view, multi-filter, and CSV export.
6. **Leave Management**: View, log, approve, and reject leave requests with review notes, date-range validation, approved-leave overlap prevention, activity log auditing, status tabs, and CSV export.
7. **Reports & Analytics**: Employee, Department, Attendance, Absence, and Leave reports filtered by date range, department, and employee with live KPIs, charts, CSV export, and print-friendly layout (`@media print`).
8. **Settings & Data Management**: General workspace branding, Light/Dark mode, default sidebar preference, administrator display profile (with read-only Laravel auth notice), JSON export/import, clear business data, and strong-confirmation reset (`RESET`).

## Start Locally

Use `127.0.0.1` for all three servers so browser cookies stay same-site:

**Terminal 1 — Laravel Authentication API (`127.0.0.1:8000`):**

```powershell
cd C:\Users\hp\Desktop\staffManager\authentification
php artisan config:clear
php artisan serve --host 127.0.0.1 --port 8000
```

**Terminal 2 — Existing Login UI (`127.0.0.1:5500`):**

```powershell
cd C:\Users\hp\Desktop\staffManager\authentification\frontend
php -S 127.0.0.1:5500
```

**Terminal 3 — Main Application (`127.0.0.1:5501`):**

```powershell
cd C:\Users\hp\Desktop\staffManager\employee-management
php -S 127.0.0.1:5501
```

Open <http://127.0.0.1:5501/>. Unauthenticated visitors are redirected to <http://127.0.0.1:5500/login.html> and returned to the Employee Management System after signing in. The authenticated API role determines whether they reach the Administrator dashboard or Employee area.

## Security & Local Storage Scope

- **Authentication & Authorization**: Handled exclusively by the Laravel Sanctum microservice (`GET /api/me`, `POST /api/logout`) with HttpOnly cookies and CSRF protection (`X-XSRF-TOKEN`). No passwords, tokens, or role flags are stored in `localStorage`.
- **Business Data Persistence**: All HR business data (`ems_employees`, `ems_departments`, `ems_attendance`, `ems_leaves`, `ems_settings`, `ems_activities`) is persisted in browser `localStorage` as a temporary frontend persistence layer. Data is local to the browser and is not synchronized across devices or users.
- **External Assets**: Tailwind CSS Play CDN (`cdn.tailwindcss.com`) and the `Inter` Google Font require internet access; icons are inline Lucide SVGs and work offline.
