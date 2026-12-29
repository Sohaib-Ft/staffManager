export const AUTH_SERVICE_URL = 'http://127.0.0.1:8000';
export const API_BASE_URL = `${AUTH_SERVICE_URL}/api`;
export const AUTH_LOGIN_URL = './login.html';

export const STORAGE_KEYS = {
    EMPLOYEES: 'ems_employees',
    DEPARTMENTS: 'ems_departments',
    ATTENDANCE: 'ems_attendance',
    LEAVES: 'ems_leaves',
    SETTINGS: 'ems_settings',
    LANGUAGE: 'ems_language',
    ACTIVITIES: 'ems_activities',
    SEED_META: 'ems_seed_meta',
};

export const DEFAULT_SETTINGS = {
    appName: 'StaffManager',
    companyName: 'Northstar Technologies',
    companyLogo: '',
    theme: 'light',
    sidebarCollapsed: false,
    adminProfile: {
        displayName: '',
        photo: '',
        title: 'HR Administrator',
    },
};

export const ADMIN_NAV_ITEMS = [
    {
        id: 'dashboard',
        label: 'Dashboard',
        labelKey: 'nav.dashboard',
        href: 'dashboard.html',
        icon: 'layout-dashboard',
    },
    {
        id: 'employees',
        label: 'Employees',
        labelKey: 'nav.employees',
        href: 'employees.html',
        icon: 'users',
    },
    {
        id: 'departments',
        label: 'Departments',
        labelKey: 'nav.departments',
        href: 'departments.html',
        icon: 'building-2',
    },
    {
        id: 'attendance',
        label: 'Attendance',
        labelKey: 'nav.attendance',
        href: 'attendance.html',
        icon: 'clock',
    },
    {
        id: 'leaves',
        label: 'Leaves',
        labelKey: 'nav.leaves',
        href: 'leaves.html',
        icon: 'calendar-days',
    },
    {
        id: 'reports',
        label: 'Reports',
        labelKey: 'nav.reports',
        href: 'reports.html',
        icon: 'bar-chart-3',
    },
    {
        id: 'settings',
        label: 'Settings',
        labelKey: 'nav.settings',
        href: 'settings.html',
        icon: 'settings',
    },
];

export const EMPLOYEE_NAV_ITEMS = [
    {
        id: 'dashboard',
        label: 'Dashboard',
        labelKey: 'nav.dashboard',
        href: 'index.html',
        icon: 'layout-dashboard',
    },
    {
        id: 'attendance',
        label: 'Attendance',
        labelKey: 'nav.attendance',
        href: 'attendance.html',
        icon: 'clock',
    },
    {
        id: 'leaves',
        label: 'Leaves',
        labelKey: 'nav.leaves',
        href: 'leaves.html',
        icon: 'calendar-days',
    },
    {
        id: 'reports',
        label: 'Reports',
        labelKey: 'nav.reports',
        href: 'reports.html',
        icon: 'bar-chart-3',
    },
    {
        id: 'settings',
        label: 'Settings',
        labelKey: 'nav.settings',
        href: 'settings.html',
        icon: 'settings',
    },
];
