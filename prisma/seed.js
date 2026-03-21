const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

// ─── Doctor list (ordered for Sunday/holiday rotation) ──────────────────────
const DOCTORS = [
  'SILVA GLORIA',
  'ABADIA CLAUDIA MERCEDES',
  'ARARAT HARVEY',
  'ARBELAEZ FERNANDO',
  'ASTUDILLO JAIME',
  'BONILLA CARLOS ALBERTO',
  'BORRERO SUSANA',
  'BUSTAMMANTE ANGELA',
  'CANDAMIL ANGELA MARIA',
  'CARDONA JUAN GERARDO',
  'CIFUENTES LEON ANTONIO',
  'CRUZ ADRIANA',
  'CRUZ CAMILO',
  'DE LA CRUZ CESAR A',
  'DE LAS SALAS EDGARDO',
  'DIAZ CARLOS HUGO',
  'DURAN DIANA',
  'ENRIQUEZ LUIS',
  'FAJARDO MARIA MERCEDES',
  'GALLEGO EDGAR',
  'GARCIA LUIS ALBERTO',
  'GOMEZ JUAN MANUEL',
  'GONZALEZ VANESSA',
  'GUTIERREZ ALFREDO',
  'HERNANDEZ JULIO CESAR',
  'HERRERA MONICA',
  'JARAMILLO OSCAR EDUARDO',
  'LONDOÑO ALEJANDRO',
  'LOZANO LYDA CONSTANZA',
  'MORENO JUAN DAVID',
  'MUÑOZ JAIME EDMUNDO',
  'OCHOA SERGIO DANIEL',
  'OSORIO ANA MARIA',
  'OSORIO CLAUDIA ELENA',
  'PACHON MAURICIO',
  'PALACIO LILIANA',
  'PAZ MARIA XIMENA',
  'PELAEZ DIEGO',
  'PEREZ MARTHA ELENA',
  'RAMIREZ JORGE ANDRES',
  'RODRIGUEZ ROBERTO',
  'RUBIANO GUSTAVO',
  'SANABRIA CARLOS',
  'SANCHEZ CONSTANZA',
  'SOTO ISABEL CRISTINA',
  'TORRES ANA MARIA',
  'URUETA VICTOR LEON',
  'VARGAS JORGE',
  'MORENO RAMIRO',
  'VELEZ PAOLA',
  'VIDAL CARLOS A',
  'YORY GUILLERMO',
  'ZUÑIGA EDUARDO',
];

// ─── Saturday rotation (8 weeks × 13 rooms) ────────────────────────────────
// Names map to doctors above or independent Saturday-only doctors.
// Each row is a room (1-13), each column is a week (1-8).
const SATURDAY_ROTATION = [
  // Room 1
  ['OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA'],
  // Room 2
  ['PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA'],
  // Room 3
  ['PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA'],
  // Room 4
  ['ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME'],
  // Room 5
  ['MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO'],
  // Room 6
  ['GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL'],
  // Room 7 (rotates)
  ['LOZANO LYDA CONSTANZA', 'OCHOA SERGIO DANIEL', 'ABADIA CLAUDIA MERCEDES', 'DIAZ CARLOS HUGO', 'LOZANO LYDA CONSTANZA', 'OCHOA SERGIO DANIEL', 'ABADIA CLAUDIA MERCEDES', 'DIAZ CARLOS HUGO'],
  // Room 8 (rotates)
  ['LONDOÑO ALEJANDRO', 'DE LA CRUZ CESAR A', 'GARCIA LUIS ALBERTO', 'GALLEGO EDGAR', 'LONDOÑO ALEJANDRO', 'ENRIQUEZ LUIS', 'DURAN DIANA', 'DE LAS SALAS EDGARDO'],
  // Room 9 (rotates)
  ['CANDAMIL ANGELA MARIA', 'CRUZ CAMILO', 'CRUZ ADRIANA', 'CARDONA JUAN GERARDO', 'CANDAMIL ANGELA MARIA', 'BORRERO SUSANA', 'BONILLA CARLOS ALBERTO', 'ARBELAEZ FERNANDO'],
  // Room 10 (rotates)
  ['CIFUENTES LEON ANTONIO', 'ARARAT HARVEY', 'CIFUENTES LEON ANTONIO', 'OSORIO ANA MARIA', 'CIFUENTES LEON ANTONIO', 'HERRERA MONICA', 'CIFUENTES LEON ANTONIO', 'GONZALEZ VANESSA'],
  // Room 11 (rotates)
  ['URUETA VICTOR LEON', 'BONILLA CARLOS ALBERTO', 'VELEZ PAOLA', 'VARGAS JORGE', 'URUETA VICTOR LEON', 'TORRES ANA MARIA', 'SOTO ISABEL CRISTINA', 'SANCHEZ CONSTANZA'],
  // Room 12 (rotates)
  ['JARAMILLO OSCAR EDUARDO', 'SANABRIA CARLOS', 'RAMIREZ JORGE ANDRES', 'PEREZ MARTHA ELENA', 'JARAMILLO OSCAR EDUARDO', 'PELAEZ DIEGO', 'PACHON MAURICIO', 'OSORIO ANA MARIA'],
  // Room 13 (rotates)
  ['MUÑOZ JAIME EDMUNDO', 'HERRERA MONICA', 'YORY GUILLERMO', 'GUTIERREZ ALFREDO', 'MUÑOZ JAIME EDMUNDO', 'BUSTAMMANTE ANGELA', 'GONZALEZ VANESSA', 'FAJARDO MARIA MERCEDES'],
];

// ─── Weekday availability templates ─────────────────────────────────────────
// A = AM Mon-Fri, B = PM Mon-Fri, C = AM+PM Mon-Fri, D = AM Mon-Sat
const AVAILABILITY_TEMPLATES = {
  A: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['AM'] },
  B: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['PM'] },
  C: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['AM', 'PM'] },
  D: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['AM'] },
};

const TEMPLATE_ASSIGNMENTS = [
  'C', 'A', 'A', 'A', 'A', 'A', 'A', 'C', 'A', 'B',
  'A', 'B', 'A', 'A', 'A', 'A', 'C', 'A', 'A', 'B',
  'A', 'C', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'C',
  'A', 'A', 'A', 'A', 'C', 'A', 'A', 'B', 'A', 'A',
  'A', 'A', 'A', 'B', 'A', 'A', 'A', 'B', 'A', 'A',
  'A', 'C', 'A',
];

// ─── Colombian Holidays 2026-2027 ──────────────────────────────────────────
const COLOMBIAN_HOLIDAYS = [
  { date: '2026-01-01', name: 'Año Nuevo' },
  { date: '2026-01-12', name: 'Día de los Reyes Magos' },
  { date: '2026-03-23', name: 'Día de San José' },
  { date: '2026-04-02', name: 'Jueves Santo' },
  { date: '2026-04-03', name: 'Viernes Santo' },
  { date: '2026-05-01', name: 'Día del Trabajo' },
  { date: '2026-05-18', name: 'Ascensión del Señor' },
  { date: '2026-06-08', name: 'Corpus Christi' },
  { date: '2026-06-15', name: 'Sagrado Corazón' },
  { date: '2026-06-29', name: 'San Pedro y San Pablo' },
  { date: '2026-07-20', name: 'Día de la Independencia' },
  { date: '2026-08-07', name: 'Batalla de Boyacá' },
  { date: '2026-08-17', name: 'Asunción de la Virgen' },
  { date: '2026-10-12', name: 'Día de la Raza' },
  { date: '2026-11-02', name: 'Todos los Santos' },
  { date: '2026-11-16', name: 'Independencia de Cartagena' },
  { date: '2026-12-08', name: 'Inmaculada Concepción' },
  { date: '2026-12-25', name: 'Navidad' },
  { date: '2027-01-01', name: 'Año Nuevo' },
  { date: '2027-01-11', name: 'Día de los Reyes Magos' },
  { date: '2027-03-22', name: 'Día de San José' },
  { date: '2027-03-25', name: 'Jueves Santo' },
  { date: '2027-03-26', name: 'Viernes Santo' },
  { date: '2027-05-01', name: 'Día del Trabajo' },
  { date: '2027-05-10', name: 'Ascensión del Señor' },
  { date: '2027-05-31', name: 'Corpus Christi' },
  { date: '2027-06-07', name: 'Sagrado Corazón' },
  { date: '2027-07-05', name: 'San Pedro y San Pablo' },
  { date: '2027-07-20', name: 'Día de la Independencia' },
  { date: '2027-08-07', name: 'Batalla de Boyacá' },
  { date: '2027-08-16', name: 'Asunción de la Virgen' },
  { date: '2027-10-18', name: 'Día de la Raza' },
  { date: '2027-11-01', name: 'Todos los Santos' },
  { date: '2027-11-15', name: 'Independencia de Cartagena' },
  { date: '2027-12-08', name: 'Inmaculada Concepción' },
  { date: '2027-12-25', name: 'Navidad' },
];

async function main() {
  console.log('🌱 Starting seed...\n');

  // ── 1. Create coordinator ──
  const coordinatorPassword = await bcrypt.hash('admin123', 10);
  const coordinator = await prisma.user.upsert({
    where: { email: 'coordinador@guardiana.com' },
    update: {},
    create: {
      name: 'COORDINADOR',
      email: 'coordinador@guardiana.com',
      password: coordinatorPassword,
      role: 'COORDINATOR',
      active: true,
    },
  });
  console.log(`✅ Coordinador creado: ${coordinator.email}`);

  // ── 2. Create doctors with rotationOrder ──
  const defaultPassword = await bcrypt.hash('doctor123', 10);
  const doctorMap = {}; // name → user record

  for (let i = 0; i < DOCTORS.length; i++) {
    const name = DOCTORS[i];
    const nameParts = name.toLowerCase().split(' ');
    const email = `${nameParts[nameParts.length - 1]}.${nameParts[0]}@guardiana.com`;

    const doctor = await prisma.user.upsert({
      where: { email },
      update: { rotationOrder: i + 1 },
      create: {
        name,
        email,
        password: defaultPassword,
        role: 'DOCTOR',
        active: true,
        rotationOrder: i + 1, // 1-based rotation order
      },
    });

    doctorMap[name] = doctor;

    // Set weekday availability
    const template = AVAILABILITY_TEMPLATES[TEMPLATE_ASSIGNMENTS[i] || 'A'];
    for (const day of template.days) {
      for (const shift of template.shifts) {
        await prisma.availability.upsert({
          where: {
            userId_dayOfWeek_shift: {
              userId: doctor.id,
              dayOfWeek: day,
              shift,
            },
          },
          update: {},
          create: {
            userId: doctor.id,
            dayOfWeek: day,
            shift,
          },
        });
      }
    }

    console.log(`  👤 ${name} (${email}) - Rotation #${i + 1} - Template ${TEMPLATE_ASSIGNMENTS[i]}`);
  }

  console.log(`\n✅ ${DOCTORS.length} doctores creados con disponibilidad`);

  // ── 3. Seed Saturday rotation ──
  console.log('\n📅 Seeding Saturday rotation (8 weeks × 13 rooms)...');

  for (let room = 0; room < SATURDAY_ROTATION.length; room++) {
    for (let week = 0; week < 8; week++) {
      const doctorName = SATURDAY_ROTATION[room][week];
      const doctor = doctorMap[doctorName];

      if (!doctor) {
        console.warn(`  ⚠️  Doctor not found for Saturday rotation: "${doctorName}" (room ${room + 1}, week ${week + 1})`);
        continue;
      }

      await prisma.saturdayRotation.upsert({
        where: {
          weekNumber_roomNumber: {
            weekNumber: week + 1,
            roomNumber: room + 1,
          },
        },
        update: { userId: doctor.id },
        create: {
          weekNumber: week + 1,
          roomNumber: room + 1,
          userId: doctor.id,
        },
      });
    }
  }
  console.log('✅ Saturday rotation seeded');

  // ── 4. Seed Colombian holidays ──
  console.log('\n🇨🇴 Seeding Colombian holidays...');

  for (const h of COLOMBIAN_HOLIDAYS) {
    await prisma.colombianHoliday.upsert({
      where: { date: new Date(h.date + 'T00:00:00Z') },
      update: {},
      create: {
        date: new Date(h.date + 'T00:00:00Z'),
        name: h.name,
      },
    });
  }
  console.log(`✅ ${COLOMBIAN_HOLIDAYS.length} holidays seeded`);

  // ── Summary ──
  console.log('\n📋 Credenciales:');
  console.log('  Coordinador: coordinador@guardiana.com / admin123');
  console.log('  Doctores: [email generado] / doctor123');
  console.log('\n📧 Formato de email para doctores: apellido.nombre@guardiana.com');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
