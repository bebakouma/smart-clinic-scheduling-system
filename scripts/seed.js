const path = require('path');

// This script lives outside backend/, so load packages from backend/node_modules.
const backendDir = path.join(__dirname, '..', 'backend');
const load = (name) => require(require.resolve(name, { paths: [backendDir] }));

require(require.resolve('dotenv', { paths: [backendDir] })).config({ path: path.join(backendDir, '.env') });
const { PrismaClient } = load('@prisma/client');
const bcrypt = load('bcryptjs');
const prisma = new PrismaClient();

const MIN_PASSWORD_LENGTH = 8; // same rule as the register validator

/**
 * Creates the first admin account (Task 26).
 *
 * Registration through the API is admin-only, so the first admin has to come
 * from here. Credentials come from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD
 * (never hardcoded). If an admin already exists, nothing is created, so running
 * the seed again does not add a second admin or change the password.
 *
 * @returns {Promise<void>}
 * @throws when no admin exists and the variables are missing or too weak
 */
async function ensureFirstAdmin() {
  const existingAdmin = await prisma.user.findFirst({ where: { role: 'admin' } });
  if (existingAdmin) {
    console.log('An admin account already exists; skipping admin creation');
    return;
  }

  const email = (process.env.SEED_ADMIN_EMAIL || '').trim();
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  if (!email || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `No admin account exists. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD ` +
      `(at least ${MIN_PASSWORD_LENGTH} characters) and run the seed again.`
    );
  }

  await prisma.user.create({
    data: {
      email,
      password_hash: await bcrypt.hash(password, 10),
      role: 'admin',
      name: process.env.SEED_ADMIN_NAME || 'Clinic Admin'
    }
  });
  // Log the email only, never the password.
  console.log(`Created the first admin account (${email})`);
}

async function main() {
  console.log('Seeding database...');

  // Admin first: if the credentials are missing, stop before adding sample data.
  await ensureFirstAdmin();

  // Create patients
  const patients = await Promise.all([
    prisma.patient.create({
      data: {
        first_name: 'John',
        last_name: 'Smith',
        date_of_birth: new Date('1985-03-15'),
        phone: '555-0101',
        email: 'john.smith@example.com',
        preferred_contact_method: 'email'
      }
    }),
    prisma.patient.create({
      data: {
        first_name: 'Jane',
        last_name: 'Doe',
        date_of_birth: new Date('1990-07-22'),
        phone: '555-0102',
        email: 'jane.doe@example.com',
        preferred_contact_method: 'sms'
      }
    }),
    prisma.patient.create({
      data: {
        first_name: 'Robert',
        last_name: 'Johnson',
        date_of_birth: new Date('1978-11-08'),
        phone: '555-0103',
        email: 'r.johnson@example.com',
        preferred_contact_method: 'phone'
      }
    })
  ]);

  console.log(`Created ${patients.length} patients`);

  // Create appointments (future dates)
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  nextWeek.setHours(14, 0, 0, 0);

  const appointments = await Promise.all([
    prisma.appointment.create({
      data: {
        patient_id: patients[0].id,
        provider_name: 'Dr. Williams',
        appointment_type: 'General Checkup',
        appointment_datetime: tomorrow,
        status: 'scheduled'
      }
    }),
    prisma.appointment.create({
      data: {
        patient_id: patients[1].id,
        provider_name: 'Dr. Brown',
        appointment_type: 'Follow-up',
        appointment_datetime: nextWeek,
        status: 'confirmed'
      }
    }),
    prisma.appointment.create({
      data: {
        patient_id: patients[2].id,
        provider_name: 'Dr. Williams',
        appointment_type: 'General Checkup',
        appointment_datetime: tomorrow,
        status: 'scheduled',
        notes: 'Patient requested morning slot'
      }
    })
  ]);

  console.log(`Created ${appointments.length} appointments`);

  // Create waitlist entry
  const waitlistEntry = await prisma.waitlistEntry.create({
    data: {
      patient_id: patients[1].id,
      requested_appointment_type: 'General Checkup',
      preferred_date: tomorrow,
      preferred_time_range: 'morning',
      status: 'waiting'
    }
  });

  console.log('Created 1 waitlist entry');

  // Create intake form
  const intakeForm = await prisma.intakeForm.create({
    data: {
      patient_id: patients[0].id,
      appointment_id: appointments[0].id,
      reason_for_visit: 'Annual physical exam',
      insurance_provider: 'Blue Cross',
      insurance_member_id: 'BC-12345',
      allergies: 'Penicillin',
      medications: 'Lisinopril 10mg daily',
      emergency_contact_name: 'Mary Smith',
      emergency_contact_phone: '555-0199'
    }
  });

  console.log('Created 1 intake form');
  console.log('Seeding complete!');
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(`Seed failed: ${err.message}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { ensureFirstAdmin, prisma };
