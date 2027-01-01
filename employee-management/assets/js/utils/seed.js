import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../config/config.js';
import { syncAllApprovedLeavesToAttendance } from '../services/attendance.service.js';
import { addDaysISO, calculateWorkingHours, getDaysBetweenInclusive, getTodayISO } from './helpers.js';
import { hasStorageKey, readStorage, writeCollection, writeStorage } from './storage.js';

// Construit un jeu de données RH de démonstration complet avec dates relatives à aujourd'hui.
export function buildDemoDataset() {
    const today = getTodayISO();
    const d1 = addDaysISO(today, -1);
    const d2 = addDaysISO(today, -2);
    const d3 = addDaysISO(today, -3);
    const d4 = addDaysISO(today, -4);

    // Build month strings relative to today for realistic recruitment & attendance history
    const now = new Date();
    // Calcule une date ISO passée en reculant d'un certain nombre de mois.
    const monthOffset = (monthsAgo, day = 12) => {
        const dt = new Date(now.getFullYear(), now.getMonth() - monthsAgo, day);
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const departments = [
        {
            id: 'DEP-001',
            name: 'Engineering',
            description: 'Core platform architecture, web applications, cloud infrastructure, and quality engineering.',
            managerId: 'EMP-0001',
            createdAt: '2023-03-15',
            status: 'Active',
        },
        {
            id: 'DEP-002',
            name: 'Product & Design',
            description: 'Product strategy, UX research, design systems, and customer journey design.',
            managerId: 'EMP-0004',
            createdAt: '2023-04-01',
            status: 'Active',
        },
        {
            id: 'DEP-003',
            name: 'People & HR',
            description: 'Talent acquisition, employee onboarding, compensation, and workplace operations.',
            managerId: 'EMP-0007',
            createdAt: '2023-02-10',
            status: 'Active',
        },
        {
            id: 'DEP-004',
            name: 'Finance & Legal',
            description: 'Financial planning, payroll compliance, procurement, and corporate governance.',
            managerId: 'EMP-0009',
            createdAt: '2023-05-20',
            status: 'Active',
        },
        {
            id: 'DEP-005',
            name: 'Customer Operations',
            description: 'Enterprise onboarding, technical support, and customer retention programs.',
            managerId: 'EMP-0011',
            createdAt: '2024-01-08',
            status: 'Active',
        },
    ];

    const employees = [
        {
            id: 'EMP-0001',
            firstName: 'Nadia',
            lastName: 'Benali',
            email: 'nadia.benali@northstar.io',
            phone: '+1 (415) 555-0142',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1990-07-18',
            address: '420 Market St, San Francisco, CA',
            jobTitle: 'VP of Engineering',
            departmentId: 'DEP-001',
            employmentType: 'Full-time',
            hireDate: monthOffset(5, 8),
            salary: 168000,
            status: 'Active',
            emergencyContact: { name: 'Karim Benali', phone: '+1 (415) 555-0198', relationship: 'Spouse' },
        },
        {
            id: 'EMP-0002',
            firstName: 'Marcus',
            lastName: 'Chen',
            email: 'marcus.chen@northstar.io',
            phone: '+1 (415) 555-0164',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1993-11-04',
            address: '88 Howard St, San Francisco, CA',
            jobTitle: 'Senior Backend Engineer',
            departmentId: 'DEP-001',
            employmentType: 'Full-time',
            hireDate: monthOffset(4, 14),
            salary: 142000,
            status: 'Active',
            emergencyContact: { name: 'Linda Chen', phone: '+1 (415) 555-0111', relationship: 'Mother' },
        },
        {
            id: 'EMP-0003',
            firstName: 'Elena',
            lastName: 'Rostova',
            email: 'elena.rostova@northstar.io',
            phone: '+1 (415) 555-0177',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1996-02-22',
            address: '310 Valencia St, San Francisco, CA',
            jobTitle: 'Frontend Engineer',
            departmentId: 'DEP-001',
            employmentType: 'Full-time',
            hireDate: monthOffset(1, 5),
            salary: 124000,
            status: 'Active',
            emergencyContact: { name: 'Victor Rostov', phone: '+1 (415) 555-0183', relationship: 'Brother' },
        },
        {
            id: 'EMP-0004',
            firstName: 'David',
            lastName: 'Okafor',
            email: 'david.okafor@northstar.io',
            phone: '+1 (415) 555-0129',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1989-09-12',
            address: '1550 Bryant St, San Francisco, CA',
            jobTitle: 'Head of Product Design',
            departmentId: 'DEP-002',
            employmentType: 'Full-time',
            hireDate: monthOffset(5, 19),
            salary: 152000,
            status: 'Active',
            emergencyContact: { name: 'Amara Okafor', phone: '+1 (415) 555-0130', relationship: 'Spouse' },
        },
        {
            id: 'EMP-0005',
            firstName: 'Sofia',
            lastName: 'Martinez',
            email: 'sofia.martinez@northstar.io',
            phone: '+1 (415) 555-0153',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1995-05-30',
            address: '712 Polk St, San Francisco, CA',
            jobTitle: 'Product Designer',
            departmentId: 'DEP-002',
            employmentType: 'Full-time',
            hireDate: monthOffset(2, 10),
            salary: 118000,
            status: 'Active',
            emergencyContact: { name: 'Carlos Martinez', phone: '+1 (415) 555-0154', relationship: 'Father' },
        },
        {
            id: 'EMP-0006',
            firstName: 'Lucas',
            lastName: 'Meyer',
            email: 'lucas.meyer@northstar.io',
            phone: '+1 (415) 555-0188',
            photo: '',
            gender: 'Male',
            dateOfBirth: '2001-08-14',
            address: '2040 Chestnut St, San Francisco, CA',
            jobTitle: 'UX Research Intern',
            departmentId: 'DEP-002',
            employmentType: 'Intern',
            hireDate: monthOffset(0, 4),
            salary: 54000,
            status: 'Active',
            emergencyContact: { name: 'Hannah Meyer', phone: '+1 (415) 555-0189', relationship: 'Sister' },
        },
        {
            id: 'EMP-0007',
            firstName: 'Claire',
            lastName: 'Dubois',
            email: 'claire.dubois@northstar.io',
            phone: '+1 (415) 555-0115',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1988-03-27',
            address: '620 Sutter St, San Francisco, CA',
            jobTitle: 'People Operations Lead',
            departmentId: 'DEP-003',
            employmentType: 'Full-time',
            hireDate: monthOffset(4, 3),
            salary: 129000,
            status: 'Active',
            emergencyContact: { name: 'Thomas Dubois', phone: '+1 (415) 555-0116', relationship: 'Spouse' },
        },
        {
            id: 'EMP-0008',
            firstName: 'Omar',
            lastName: 'Haddad',
            email: 'omar.haddad@northstar.io',
            phone: '+1 (415) 555-0136',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1994-12-09',
            address: '945 Folsom St, San Francisco, CA',
            jobTitle: 'Technical Recruiter',
            departmentId: 'DEP-003',
            employmentType: 'Contract',
            hireDate: monthOffset(2, 18),
            salary: 92000,
            status: 'Active',
            emergencyContact: { name: 'Salma Haddad', phone: '+1 (415) 555-0137', relationship: 'Mother' },
        },
        {
            id: 'EMP-0009',
            firstName: 'Hannah',
            lastName: 'Brooks',
            email: 'hannah.brooks@northstar.io',
            phone: '+1 (415) 555-0148',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1987-06-15',
            address: '1200 California St, San Francisco, CA',
            jobTitle: 'Finance Controller',
            departmentId: 'DEP-004',
            employmentType: 'Full-time',
            hireDate: monthOffset(3, 7),
            salary: 146000,
            status: 'Active',
            emergencyContact: { name: 'Paul Brooks', phone: '+1 (415) 555-0149', relationship: 'Spouse' },
        },
        {
            id: 'EMP-0010',
            firstName: 'Tariq',
            lastName: 'Al-Mansoor',
            email: 'tariq.mansoor@northstar.io',
            phone: '+1 (415) 555-0171',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1992-01-20',
            address: '501 Townsend St, San Francisco, CA',
            jobTitle: 'Payroll & Compliance Specialist',
            departmentId: 'DEP-004',
            employmentType: 'Part-time',
            hireDate: monthOffset(1, 16),
            salary: 78000,
            status: 'Inactive',
            emergencyContact: { name: 'Layla Al-Mansoor', phone: '+1 (415) 555-0172', relationship: 'Sister' },
        },
        {
            id: 'EMP-0011',
            firstName: 'Priya',
            lastName: 'Nair',
            email: 'priya.nair@northstar.io',
            phone: '+1 (415) 555-0192',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1991-10-03',
            address: '330 Berry St, San Francisco, CA',
            jobTitle: 'Director of Customer Operations',
            departmentId: 'DEP-005',
            employmentType: 'Full-time',
            hireDate: monthOffset(3, 22),
            salary: 136000,
            status: 'Active',
            emergencyContact: { name: 'Rohan Nair', phone: '+1 (415) 555-0193', relationship: 'Spouse' },
        },
        {
            id: 'EMP-0012',
            firstName: 'Jonas',
            lastName: 'Lindqvist',
            email: 'jonas.lindqvist@northstar.io',
            phone: '+1 (415) 555-0160',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1997-04-11',
            address: '890 Brannan St, San Francisco, CA',
            jobTitle: 'Solutions Specialist',
            departmentId: 'DEP-005',
            employmentType: 'Full-time',
            hireDate: monthOffset(0, 9),
            salary: 88000,
            status: 'Active',
            emergencyContact: { name: 'Astrid Lindqvist', phone: '+1 (415) 555-0161', relationship: 'Mother' },
        },
        {
            id: 'EMP-0013',
            firstName: 'Amira',
            lastName: 'Zaki',
            email: 'amira.zaki@northstar.io',
            phone: '+1 (415) 555-0105',
            photo: '',
            gender: 'Female',
            dateOfBirth: '1994-07-02',
            address: '410 Mission St, San Francisco, CA',
            jobTitle: 'DevOps Engineer',
            departmentId: 'DEP-001',
            employmentType: 'Full-time',
            hireDate: monthOffset(2, 3),
            salary: 138000,
            status: 'Active',
            emergencyContact: { name: 'Youssef Zaki', phone: '+1 (415) 555-0106', relationship: 'Brother' },
        },
        {
            id: 'EMP-0014',
            firstName: 'Noah',
            lastName: 'Bennett',
            email: 'noah.bennett@northstar.io',
            phone: '+1 (415) 555-0122',
            photo: '',
            gender: 'Male',
            dateOfBirth: '1990-02-28',
            address: '101 Spear St, San Francisco, CA',
            jobTitle: 'Customer Success Manager',
            departmentId: 'DEP-005',
            employmentType: 'Full-time',
            hireDate: monthOffset(4, 21),
            salary: 102000,
            status: 'Inactive',
            emergencyContact: { name: 'Grace Bennett', phone: '+1 (415) 555-0123', relationship: 'Spouse' },
        },
    ];

    const rawAttendance = [
        // Today
        { employeeId: 'EMP-0001', date: today, checkIn: '08:52', checkOut: '17:30', status: 'Present', notes: 'On schedule' },
        { employeeId: 'EMP-0002', date: today, checkIn: '09:05', checkOut: '17:45', status: 'Present', notes: '' },
        { employeeId: 'EMP-0003', date: today, checkIn: '09:42', checkOut: '18:00', status: 'Late', notes: 'Transit delay' },
        { employeeId: 'EMP-0004', date: today, checkIn: '08:58', checkOut: '17:15', status: 'Present', notes: '' },
        { employeeId: 'EMP-0005', date: today, checkIn: '09:00', checkOut: '13:15', status: 'Half-day', notes: 'Afternoon medical appointment' },
        { employeeId: 'EMP-0006', date: today, checkIn: '09:10', checkOut: '17:00', status: 'Present', notes: '' },
        { employeeId: 'EMP-0007', date: today, checkIn: '08:45', checkOut: '17:20', status: 'Present', notes: '' },
        { employeeId: 'EMP-0008', date: today, checkIn: '', checkOut: '', status: 'Absent', notes: 'Unplanned absence' },
        { employeeId: 'EMP-0009', date: today, checkIn: '08:55', checkOut: '17:35', status: 'Present', notes: '' },
        { employeeId: 'EMP-0011', date: today, checkIn: '09:28', checkOut: '17:50', status: 'Late', notes: 'Client call from home first' },
        { employeeId: 'EMP-0012', date: today, checkIn: '09:02', checkOut: '17:15', status: 'Present', notes: '' },
        { employeeId: 'EMP-0013', date: today, checkIn: '', checkOut: '', status: 'On Leave', leaveId: 'LVE-0004', notes: 'Approved Sick Leave' },

        // Previous days
        { employeeId: 'EMP-0001', date: d1, checkIn: '08:50', checkOut: '17:40', status: 'Present', notes: '' },
        { employeeId: 'EMP-0002', date: d1, checkIn: '09:00', checkOut: '17:30', status: 'Present', notes: '' },
        { employeeId: 'EMP-0003', date: d1, checkIn: '09:04', checkOut: '17:20', status: 'Present', notes: '' },
        { employeeId: 'EMP-0004', date: d1, checkIn: '09:30', checkOut: '17:45', status: 'Late', notes: '' },
        { employeeId: 'EMP-0007', date: d1, checkIn: '08:55', checkOut: '17:10', status: 'Present', notes: '' },
        { employeeId: 'EMP-0011', date: d1, checkIn: '09:00', checkOut: '13:30', status: 'Half-day', notes: '' },
        { employeeId: 'EMP-0013', date: d1, checkIn: '', checkOut: '', status: 'On Leave', leaveId: 'LVE-0004', notes: 'Approved Sick Leave' },

        { employeeId: 'EMP-0001', date: d2, checkIn: '08:58', checkOut: '17:25', status: 'Present', notes: '' },
        { employeeId: 'EMP-0002', date: d2, checkIn: '09:35', checkOut: '18:10', status: 'Late', notes: '' },
        { employeeId: 'EMP-0005', date: d2, checkIn: '09:00', checkOut: '17:15', status: 'Present', notes: '' },
        { employeeId: 'EMP-0009', date: d2, checkIn: '08:45', checkOut: '17:30', status: 'Present', notes: '' },
        { employeeId: 'EMP-0012', date: d2, checkIn: '09:05', checkOut: '17:20', status: 'Present', notes: '' },

        { employeeId: 'EMP-0003', date: d3, checkIn: '09:02', checkOut: '17:25', status: 'Present', notes: '' },
        { employeeId: 'EMP-0004', date: d3, checkIn: '09:00', checkOut: '17:30', status: 'Present', notes: '' },
        { employeeId: 'EMP-0008', date: d3, checkIn: '09:12', checkOut: '17:40', status: 'Present', notes: '' },

        { employeeId: 'EMP-0001', date: d4, checkIn: '08:55', checkOut: '17:30', status: 'Present', notes: '' },
        { employeeId: 'EMP-0007', date: d4, checkIn: '09:00', checkOut: '17:15', status: 'Present', notes: '' },
    ];

    const attendance = rawAttendance.map((rec, idx) => ({
        id: `ATT-${String(idx + 1).padStart(4, '0')}`,
        ...rec,
        workingHours: rec.status === 'Absent' ? 0 : calculateWorkingHours(rec.checkIn, rec.checkOut),
    }));

    const rawLeaves = [
        {
            id: 'LVE-0001',
            employeeId: 'EMP-0002',
            leaveType: 'Annual Leave',
            startDate: addDaysISO(today, 5),
            endDate: addDaysISO(today, 9),
            reason: 'Family spring trip planned in advance; sprint handoff complete with Elena.',
            requestDate: addDaysISO(today, -2),
            status: 'Pending',
            reviewedBy: '',
            reviewedAt: '',
            reviewNote: '',
        },
        {
            id: 'LVE-0002',
            employeeId: 'EMP-0005',
            leaveType: 'Personal Leave',
            startDate: addDaysISO(today, 3),
            endDate: addDaysISO(today, 4),
            reason: 'Relocation and lease signing appointments.',
            requestDate: addDaysISO(today, -1),
            status: 'Pending',
            reviewedBy: '',
            reviewedAt: '',
            reviewNote: '',
        },
        {
            id: 'LVE-0003',
            employeeId: 'EMP-0012',
            leaveType: 'Sick Leave',
            startDate: addDaysISO(today, 1),
            endDate: addDaysISO(today, 2),
            reason: 'Scheduled dental procedure and recovery.',
            requestDate: today,
            status: 'Pending',
            reviewedBy: '',
            reviewedAt: '',
            reviewNote: '',
        },
        {
            id: 'LVE-0004',
            employeeId: 'EMP-0013',
            leaveType: 'Sick Leave',
            startDate: d1,
            endDate: addDaysISO(today, 1),
            reason: 'Seasonal flu recovery.',
            requestDate: d2,
            status: 'Approved',
            reviewedBy: 'Administrator',
            reviewedAt: d2,
            reviewNote: 'Approved. Rest well and coordinate on-call coverage.',
        },
        {
            id: 'LVE-0005',
            employeeId: 'EMP-0004',
            leaveType: 'Annual Leave',
            startDate: addDaysISO(today, -18),
            endDate: addDaysISO(today, -14),
            reason: 'Annual vacation.',
            requestDate: addDaysISO(today, -25),
            status: 'Approved',
            reviewedBy: 'Administrator',
            reviewedAt: addDaysISO(today, -24),
            reviewNote: 'Approved.',
        },
        {
            id: 'LVE-0006',
            employeeId: 'EMP-0008',
            leaveType: 'Unpaid Leave',
            startDate: addDaysISO(today, 14),
            endDate: addDaysISO(today, 18),
            reason: 'Extended personal travel during Q2 hiring peak.',
            requestDate: addDaysISO(today, -5),
            status: 'Rejected',
            reviewedBy: 'Administrator',
            reviewedAt: addDaysISO(today, -4),
            reviewNote: 'Declined due to critical Q2 onboarding interviews. Please propose alternate dates.',
        },
    ];

    const leaves = rawLeaves.map((lv) => ({
        ...lv,
        days: getDaysBetweenInclusive(lv.startDate, lv.endDate),
    }));

    const nowMs = Date.now();
    const activities = [
        {
            id: 'ACT-0001',
            type: 'info',
            module: 'employees',
            title: 'New employee onboarded',
            description: 'Jonas Lindqvist joined Customer Operations as Solutions Specialist.',
            actor: 'Administrator',
            timestamp: new Date(nowMs - 45 * 60 * 1000).toISOString(),
        },
        {
            id: 'ACT-0002',
            type: 'success',
            module: 'leaves',
            title: 'Leave request approved',
            description: 'Approved Sick Leave (3 days) for Amira Zaki.',
            actor: 'Administrator',
            timestamp: new Date(nowMs - 3 * 3600 * 1000).toISOString(),
        },
        {
            id: 'ACT-0003',
            type: 'warning',
            module: 'attendance',
            title: 'Daily attendance recorded',
            description: 'Logged morning check-ins across Engineering and Product & Design.',
            actor: 'Administrator',
            timestamp: new Date(nowMs - 6 * 3600 * 1000).toISOString(),
        },
        {
            id: 'ACT-0004',
            type: 'error',
            module: 'leaves',
            title: 'Leave request rejected',
            description: 'Rejected Unpaid Leave (5 days) for Omar Haddad.',
            actor: 'Administrator',
            timestamp: new Date(nowMs - 28 * 3600 * 1000).toISOString(),
        },
    ];

    return { departments, employees, attendance, leaves, activities };
}

// Injecte les données de démonstration dans le stockage local uniquement lors de la première initialisation.
export function ensureDemoDataSeeded() {
    const meta = readStorage(STORAGE_KEYS.SEED_META, null);
    if (meta && meta.initialized) {
        syncAllApprovedLeavesToAttendance();
        return false;
    }

    // Also avoid overwriting if user already has business keys populated
    const alreadyHasData = [
        STORAGE_KEYS.EMPLOYEES,
        STORAGE_KEYS.DEPARTMENTS,
        STORAGE_KEYS.ATTENDANCE,
        STORAGE_KEYS.LEAVES,
    ].some((key) => hasStorageKey(key));

    if (alreadyHasData) {
        writeStorage(STORAGE_KEYS.SEED_META, { initialized: true, mode: 'existing', updatedAt: new Date().toISOString() });
        syncAllApprovedLeavesToAttendance();
        return false;
    }

    const demo = buildDemoDataset();
    writeCollection(STORAGE_KEYS.DEPARTMENTS, demo.departments);
    writeCollection(STORAGE_KEYS.EMPLOYEES, demo.employees);
    writeCollection(STORAGE_KEYS.ATTENDANCE, demo.attendance);
    writeCollection(STORAGE_KEYS.LEAVES, demo.leaves);
    writeCollection(STORAGE_KEYS.ACTIVITIES, demo.activities);

    if (!hasStorageKey(STORAGE_KEYS.SETTINGS)) {
        writeStorage(STORAGE_KEYS.SETTINGS, structuredClone(DEFAULT_SETTINGS));
    }

    syncAllApprovedLeavesToAttendance();

    writeStorage(STORAGE_KEYS.SEED_META, {
        initialized: true,
        mode: 'demo',
        updatedAt: new Date().toISOString(),
    });
    return true;
}

// Réinitialise toutes les collections du stockage local avec des données de démonstration neuves.
export function loadDemoDataFresh() {
    const demo = buildDemoDataset();
    writeCollection(STORAGE_KEYS.DEPARTMENTS, demo.departments);
    writeCollection(STORAGE_KEYS.EMPLOYEES, demo.employees);
    writeCollection(STORAGE_KEYS.ATTENDANCE, demo.attendance);
    writeCollection(STORAGE_KEYS.LEAVES, demo.leaves);
    writeCollection(STORAGE_KEYS.ACTIVITIES, demo.activities);
    syncAllApprovedLeavesToAttendance();
    writeStorage(STORAGE_KEYS.SEED_META, {
        initialized: true,
        mode: 'demo',
        updatedAt: new Date().toISOString(),
    });
}
