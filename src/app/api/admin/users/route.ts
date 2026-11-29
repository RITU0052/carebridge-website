import { NextRequest, NextResponse } from 'next/server';
import { readPersistentDB } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const sessionId = req.cookies.get('carebridge_admin_session')?.value || req.cookies.get('carebridge_session')?.value;
    if (!sessionId) return NextResponse.json({ success: false, error: 'Admin session expired. Please log in again.' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').toLowerCase();
    const status = searchParams.get('status') || 'ALL';
    const role = searchParams.get('role') || 'ALL';
    const sortBy = searchParams.get('sortBy') || 'createdAt';

    // Registration stores accounts in Neon; read the same durable database here.
    const db = await readPersistentDB();
    const admin = db.users.find((u) => u.id === sessionId);
    const isLegacySuperAdmin = sessionId === 'usr_admin_1';
    const adminRoles = ['Admin', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'DOCTOR_ADMIN', 'CONTENT_ADMIN', 'ANALYST'];
    if (!isLegacySuperAdmin && (!admin || !adminRoles.includes(admin.role) || admin.isDeleted || admin.status === 'Suspended')) {
      return NextResponse.json({ success: false, error: 'This session does not have admin access. Please log in again.' }, { status: 403 });
    }
    let users = [...(db.users || [])];

    if (search) users = users.filter((u) =>
      (u.name || '').toLowerCase().includes(search) ||
      (u.email || '').toLowerCase().includes(search) ||
      (u.id || '').toLowerCase().includes(search)
    );

    if (status === 'Deleted') users = users.filter((u) => u.isDeleted);
    else if (status !== 'ALL') users = users.filter((u) => !u.isDeleted && (u.status === status || (!u.status && status === 'Active')));
    else users = users.filter((u) => !u.isDeleted);

    if (role !== 'ALL') users = users.filter((u) => u.role === role);

    users.sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'lastActive') return (b.lastLoginAt || b.createdAt || '').localeCompare(a.lastLoginAt || a.createdAt || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return NextResponse.json({
      success: true,
      count: users.length,
      users: users.map((u) => ({
        id: u.id, name: u.name, email: u.email, role: u.role,
        isVerified: u.isVerified, status: u.status || 'Active',
        isDeleted: Boolean(u.isDeleted),
        lastLoginAt: u.lastLoginAt || u.createdAt, createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    console.error('Admin fetch users error:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch users' }, { status: 500 });
  }
}
