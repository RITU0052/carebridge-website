import { NextRequest, NextResponse } from 'next/server';
import { readPersistentDB, writePersistentDB, CaregiverRelationshipRecord, normalizePhoneNumber } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionUserId = req.cookies.get('carebridge_session')?.value;
    const patientUserId = sessionUserId || searchParams.get('userId') || 'usr_demo_1';

    const db = await readPersistentDB();
    const relationships = (db.caregiverRelationships || []).filter(
      (rel) => rel.patientUserId === patientUserId
    );

    return NextResponse.json({ success: true, caregivers: relationships });
  } catch (err) {
    console.error('Fetch caregivers error:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch caregiver permissions.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sessionUserId = req.cookies.get('carebridge_session')?.value;
    const patientUserId = sessionUserId || body.userId || 'usr_demo_1';

    const {
      caregiverName,
      caregiverEmail,
      caregiverPhone,
      relationship = 'Caregiver',
      accessLevel = 'Full Access',
      whatsappAlertsEnabled = false,
    } = body;

    if (!caregiverName?.trim() || !caregiverEmail?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Caregiver name and email address are required.' },
        { status: 400 }
      );
    }

    const normalizedEmail = caregiverEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid caregiver email address.' }, { status: 400 });
    }

    const db = await readPersistentDB();
    if (!db.caregiverRelationships) db.caregiverRelationships = [];

    const duplicate = db.caregiverRelationships.find(
      (rel) => rel.patientUserId === patientUserId && rel.caregiverEmail?.toLowerCase() === normalizedEmail
    );
    if (duplicate) {
      return NextResponse.json({ success: false, error: 'This caregiver email is already connected.' }, { status: 409 });
    }

    const newRecord: CaregiverRelationshipRecord = {
      id: 'rel_' + Math.random().toString(36).substring(2, 9),
      patientUserId,
      caregiverName: caregiverName.trim(),
      caregiverPhone: caregiverPhone ? normalizePhoneNumber(caregiverPhone) : '',
      caregiverEmail: normalizedEmail,
      relationship: typeof relationship === 'string' && relationship.trim() ? relationship.trim() : 'Caregiver',
      accessLevel: accessLevel || 'Full Access',
      whatsappAlertsEnabled: Boolean(whatsappAlertsEnabled && caregiverPhone),
      emailAlertsEnabled: true,
      createdAt: new Date().toISOString(),
    };

    db.caregiverRelationships.unshift(newRecord);
    await writePersistentDB(db);

    return NextResponse.json({ success: true, caregiver: newRecord });
  } catch (err) {
    console.error('Add caregiver error:', err);
    return NextResponse.json({ success: false, error: 'Failed to add caregiver permission.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const sessionUserId = req.cookies.get('carebridge_session')?.value;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Caregiver relationship ID required.' }, { status: 400 });
    }

    const db = await readPersistentDB();
    const relationship = (db.caregiverRelationships || []).find((rel) => rel.id === id);
    if (relationship && sessionUserId && relationship.patientUserId !== sessionUserId) {
      return NextResponse.json({ success: false, error: 'Unauthorized to revoke this caregiver access.' }, { status: 403 });
    }

    db.caregiverRelationships = (db.caregiverRelationships || []).filter((rel) => rel.id !== id);
    await writePersistentDB(db);
    return NextResponse.json({ success: true, message: 'Caregiver permission revoked successfully.' });
  } catch (err) {
    console.error('Delete caregiver error:', err);
    return NextResponse.json({ success: false, error: 'Failed to revoke caregiver permission.' }, { status: 500 });
  }
}
