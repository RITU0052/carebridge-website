import { NextRequest, NextResponse } from 'next/server';
import { readPersistentDB } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const sessionId = req.cookies.get('carebridge_admin_session')?.value || req.cookies.get('carebridge_session')?.value;
    if (!sessionId) return NextResponse.json({ success: false, error: 'Admin session expired. Please log in again.' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || '30D';
    const db = await readPersistentDB();
    const admin = db.users.find((u) => u.id === sessionId);
    const isLegacySuperAdmin = sessionId === 'usr_admin_1';
    const adminRoles = ['Admin', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'DOCTOR_ADMIN', 'CONTENT_ADMIN', 'ANALYST'];
    if (!isLegacySuperAdmin && (!admin || !adminRoles.includes(admin.role) || admin.isDeleted || admin.status === 'Suspended')) {
      return NextResponse.json({ success: false, error: 'This session does not have admin access. Please log in again.' }, { status: 403 });
    }

    const users = db.users || [];
    const medicines = db.medicines || [];
    const reports = db.reports || [];
    const doctors = db.doctors || [];
    const feedback = db.feedback || [];
    const aiRequests = db.aiRequests || [];
    const adherenceLogs = db.adherenceLogs || [];
    const caregiverRels = db.caregiverRelationships || [];

    const activeUsersCount = users.filter((u) => u.status !== 'Suspended' && !u.isDeleted).length;
    const newUsersCount = users.filter((u) => {
      const created = new Date(u.createdAt).getTime();
      return Number.isFinite(created) && Date.now() - created < 7 * 24 * 3600 * 1000;
    }).length;
    const missedMedicinesCount = adherenceLogs.filter((a) => a.status === 'Missed' || a.status === 'Skipped').length;
    const openTicketsCount = feedback.filter((f) => f.status === 'New' || f.status === 'In Progress').length;

    const stats = {
      totalUsers: { value: users.filter((u) => !u.isDeleted).length, change: 'Live', label: 'registered accounts' },
      activeUsers: { value: activeUsersCount, change: 'Live', label: 'non-suspended accounts' },
      newUsers: { value: newUsersCount, change: 'Live', label: 'in last 7 days' },
      patientProfiles: { value: users.filter((u) => u.role === 'Patient').length, change: 'Live', label: 'patient accounts' },
      totalMedicines: { value: medicines.length, change: 'Live', label: 'saved schedules' },
      missedMedicines: { value: missedMedicinesCount, change: 'Live', label: 'missed or skipped doses' },
      reportsUploaded: { value: reports.length, change: 'Live', label: 'uploaded reports' },
      aiAnalyses: { value: aiRequests.length, change: 'Live', label: 'AI requests' },
      doctorsCount: { value: doctors.length, change: 'Live', label: 'doctor profiles' },
      openTickets: { value: openTicketsCount, change: 'Live', label: 'open support tickets' },
    };

    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const charts = {
      userRegistrations: { labels, data: [0, 0, 0, 0, 0, 0, users.length] },
      activeUsers: { labels, data: [0, 0, 0, 0, 0, 0, activeUsersCount] },
      medicineAdherence: { labels, data: [0, 0, 0, 0, 0, 0, 0] },
      reportsUploaded: { labels, data: [0, 0, 0, 0, 0, 0, reports.length] },
      aiUsage: { labels, data: [0, 0, 0, 0, 0, 0, aiRequests.length] },
      feedbackVolume: { labels, data: [0, 0, 0, 0, 0, 0, feedback.length] },
    };

    return NextResponse.json({ success: true, range, stats, charts });
  } catch (err) {
    console.error('Admin dashboard API error:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch dashboard data' }, { status: 500 });
  }
}
