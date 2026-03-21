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

// Additional doctors that appear in the emergency rotation but not in the main list
const EXTRA_DOCTORS = [
  'LEMA EDUARDO',
  'FERNANDEZ HUGO',
  'POSSO MONICA',
  'SAKAMOTO GENJI',
  'GONZALEZ ALVARO',
];

// ─── Saturday rotation (8 weeks × 13 rooms) ────────────────────────────────
const SATURDAY_ROTATION = [
  ['OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA', 'OSORIO CLAUDIA ELENA'],
  ['PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA', 'PALACIO LILIANA'],
  ['PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA', 'PAZ MARIA XIMENA'],
  ['ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME', 'ASTUDILLO JAIME'],
  ['MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO', 'MORENO RAMIRO'],
  ['GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL', 'GOMEZ JUAN MANUEL'],
  ['LOZANO LYDA CONSTANZA', 'OCHOA SERGIO DANIEL', 'ABADIA CLAUDIA MERCEDES', 'DIAZ CARLOS HUGO', 'LOZANO LYDA CONSTANZA', 'OCHOA SERGIO DANIEL', 'ABADIA CLAUDIA MERCEDES', 'DIAZ CARLOS HUGO'],
  ['LONDOÑO ALEJANDRO', 'DE LA CRUZ CESAR A', 'GARCIA LUIS ALBERTO', 'GALLEGO EDGAR', 'LONDOÑO ALEJANDRO', 'ENRIQUEZ LUIS', 'DURAN DIANA', 'DE LAS SALAS EDGARDO'],
  ['CANDAMIL ANGELA MARIA', 'CRUZ CAMILO', 'CRUZ ADRIANA', 'CARDONA JUAN GERARDO', 'CANDAMIL ANGELA MARIA', 'BORRERO SUSANA', 'BONILLA CARLOS ALBERTO', 'ARBELAEZ FERNANDO'],
  ['CIFUENTES LEON ANTONIO', 'ARARAT HARVEY', 'CIFUENTES LEON ANTONIO', 'OSORIO ANA MARIA', 'CIFUENTES LEON ANTONIO', 'HERRERA MONICA', 'CIFUENTES LEON ANTONIO', 'GONZALEZ VANESSA'],
  ['URUETA VICTOR LEON', 'BONILLA CARLOS ALBERTO', 'VELEZ PAOLA', 'VARGAS JORGE', 'URUETA VICTOR LEON', 'TORRES ANA MARIA', 'SOTO ISABEL CRISTINA', 'SANCHEZ CONSTANZA'],
  ['JARAMILLO OSCAR EDUARDO', 'SANABRIA CARLOS', 'RAMIREZ JORGE ANDRES', 'PEREZ MARTHA ELENA', 'JARAMILLO OSCAR EDUARDO', 'PELAEZ DIEGO', 'PACHON MAURICIO', 'OSORIO ANA MARIA'],
  ['MUÑOZ JAIME EDMUNDO', 'HERRERA MONICA', 'YORY GUILLERMO', 'GUTIERREZ ALFREDO', 'MUÑOZ JAIME EDMUNDO', 'BUSTAMMANTE ANGELA', 'GONZALEZ VANESSA', 'FAJARDO MARIA MERCEDES'],
];

// ─── Emergency rotation: 4-week cycle ───────────────────────────────────────
// Extracted from March/April 2026 tables.
// Week 1 anchor: Monday March 2, 2026
// Format: { AM: [doc1, doc2, doc3?], PM: [...], CENIZO: [doc], NOCHE: [doc1, doc2] }
// Short names map to doctors via nameMap (see below)

const EMERGENCY_ROTATION = {
  1: { // Week 1 (Mar 2-8, Mar 30-Apr 5, etc.)
    MONDAY:    { AM: ['OCHOA', 'JARAMILLO'], PM: ['OCHOA', 'LEMA'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['VARGAS', 'GONZALES'] },
    TUESDAY:   { AM: ['DURAN', 'FERNANDEZ'], PM: ['DURAN', 'CANDAMIL'], CENIZO: ['RAMIREZ'], NOCHE: ['POSSO', 'LEMA'] },
    WEDNESDAY: { AM: ['DURAN', 'CANDAMIL'], PM: ['GONZALES', 'RAMIREZ'], CENIZO: ['CARDONA'], NOCHE: ['DIAZ', 'VARGAS'] },
    THURSDAY:  { AM: ['DURAN', 'HERRERA'], PM: ['HERRERA', 'LEMA'], CENIZO: ['ABADIA'], NOCHE: ['GONZALES', 'VELEZ'] },
    FRIDAY:    { AM: ['LEMA', 'OCHOA'], PM: ['GONZALES', 'LEMA'], CENIZO: ['RAMIREZ'], NOCHE: ['ABADIA', 'SAKAMOTO'] },
    SATURDAY:  { AM: ['GONZALES', 'FERNANDEZ'], PM: ['GONZALES', 'VELEZ'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['CARDONA', 'DURAN'] },
    SUNDAY:    { AM: ['OCHOA', 'VELEZ', 'GONZALEZ VANESSA'], PM: ['OCHOA', 'VELEZ', 'GONZALEZ VANESSA'], NOCHE: ['GONZALES', 'BUSTAMMANTE'] },
  },
  2: { // Week 2 (Mar 9-15, Apr 6-12, etc.)
    MONDAY:    { AM: ['CANDAMIL', 'JARAMILLO'], PM: ['CANDAMIL', 'BUSTAMMANTE'], CENIZO: ['RAMIREZ'], NOCHE: ['DURAN', 'LONDOÑO'] },
    TUESDAY:   { AM: ['CANDAMIL', 'LEMA'], PM: ['CANDAMIL', 'LEMA'], CENIZO: ['VELEZ'], NOCHE: ['LONDOÑO', 'SAKAMOTO'] },
    WEDNESDAY: { AM: ['LEMA', 'CANDAMIL'], PM: ['JARAMILLO', 'VARGAS'], CENIZO: ['CARDONA'], NOCHE: ['DE LA CRUZ', 'DURAN'] },
    THURSDAY:  { AM: ['LEMA', 'FERNANDEZ'], PM: ['RAMIREZ', 'LEMA'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['MORENO', 'POSSO'] },
    FRIDAY:    { AM: ['LEMA', 'VELEZ'], PM: ['HERRERA', 'LEMA'], CENIZO: ['RAMIREZ'], NOCHE: ['CARDONA', 'VELEZ'] },
    SATURDAY:  { AM: ['VARGAS', 'FERNANDEZ'], PM: ['VARGAS', 'DE LA CRUZ'], CENIZO: ['RAMIREZ'], NOCHE: ['DIAZ', 'CANDAMIL'] },
    SUNDAY:    { AM: ['CARDONA', 'VARGAS', 'ABADIA'], PM: ['CARDONA', 'DURAN', 'ABADIA'], NOCHE: ['DE LA CRUZ', 'RAMIREZ'] },
  },
  3: { // Week 3 (Mar 16-22, Apr 13-19, etc.)
    MONDAY:    { AM: ['OCHOA', 'JARAMILLO'], PM: ['OCHOA', 'LEMA'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['VARGAS', 'GONZALES'] },
    TUESDAY:   { AM: ['DURAN', 'FERNANDEZ'], PM: ['DURAN', 'CANDAMIL'], CENIZO: ['LONDOÑO'], NOCHE: ['VELEZ', 'SAKAMOTO'] },
    WEDNESDAY: { AM: ['DURAN', 'CANDAMIL'], PM: ['GONZALES', 'RAMIREZ'], CENIZO: ['CARDONA'], NOCHE: ['POSSO', 'VARGAS'] },
    THURSDAY:  { AM: ['DURAN', 'HERRERA'], PM: ['HERRERA', 'LEMA'], CENIZO: ['ABADIA'], NOCHE: ['VELEZ', 'SAKAMOTO'] },
    FRIDAY:    { AM: ['LEMA', 'OCHOA'], PM: ['LEMA', 'ABADIA'], CENIZO: ['VELEZ'], NOCHE: ['LONDOÑO', 'GONZALES'] },
    SATURDAY:  { AM: ['RAMIREZ', 'LEMA'], PM: ['LEMA', 'RAMIREZ'], CENIZO: ['BUSTAMMANTE'], NOCHE: ['VARGAS', 'SAKAMOTO'] },
    SUNDAY:    { AM: ['CARDONA', 'HERRERA', 'BUSTAMMANTE'], PM: ['CARDONA', 'HERRERA', 'BUSTAMMANTE'], NOCHE: ['POSSO', 'ABADIA'] },
  },
  4: { // Week 4 (Mar 23-29, Apr 20-26, etc.)
    MONDAY:    { AM: ['CANDAMIL', 'BUSTAMMANTE'], PM: ['CANDAMIL', 'ABADIA'], CENIZO: ['RAMIREZ'], NOCHE: ['VELEZ', 'DURAN'] },
    TUESDAY:   { AM: ['FERNANDEZ', 'LEMA'], PM: ['LEMA', 'CANDAMIL'], CENIZO: ['CARDONA'], NOCHE: ['POSSO', 'LONDOÑO'] },
    WEDNESDAY: { AM: ['DURAN', 'CANDAMIL'], PM: ['LEMA', 'VARGAS'], CENIZO: ['LONDOÑO'], NOCHE: ['DE LA CRUZ', 'HERRERA'] },
    THURSDAY:  { AM: ['LEMA', 'DURAN'], PM: ['RAMIREZ', 'CANDAMIL'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['MORENO', 'POSSO'] },
    FRIDAY:    { AM: ['CANDAMIL', 'VELEZ'], PM: ['HERRERA', 'ABADIA'], CENIZO: ['RAMIREZ'], NOCHE: ['LONDOÑO', 'CARDONA'] },
    SATURDAY:  { AM: ['JARAMILLO', 'FERNANDEZ'], PM: ['JARAMILLO', 'POSSO'], CENIZO: ['GONZALEZ VANESSA'], NOCHE: ['OCHOA', 'LONDOÑO'] },
    SUNDAY:    { AM: ['LEMA', 'FERNANDEZ', 'SAKAMOTO'], PM: ['LEMA', 'DE LA CRUZ', 'SAKAMOTO'], NOCHE: ['DURAN', 'CANDAMIL'] },
  },
};

// Map short names to full names for emergency rotation lookup
const EMERGENCY_NAME_MAP = {
  'OCHOA': 'OCHOA SERGIO DANIEL',
  'JARAMILLO': 'JARAMILLO OSCAR EDUARDO',
  'DURAN': 'DURAN DIANA',
  'FERNANDEZ': 'FERNANDEZ HUGO',
  'CANDAMIL': 'CANDAMIL ANGELA MARIA',
  'HERRERA': 'HERRERA MONICA',
  'LEMA': 'LEMA EDUARDO',
  'GONZALES': 'GONZALEZ ALVARO',
  'VELEZ': 'VELEZ PAOLA',
  'GONZALEZ VANESSA': 'GONZALEZ VANESSA',
  'RAMIREZ': 'RAMIREZ JORGE ANDRES',
  'CARDONA': 'CARDONA JUAN GERARDO',
  'ABADIA': 'ABADIA CLAUDIA MERCEDES',
  'VARGAS': 'VARGAS JORGE',
  'POSSO': 'POSSO MONICA',
  'DIAZ': 'DIAZ CARLOS HUGO',
  'MORENO': 'MORENO JUAN DAVID',
  'LONDOÑO': 'LONDOÑO ALEJANDRO',
  'SAKAMOTO': 'SAKAMOTO GENJI',
  'BUSTAMMANTE': 'BUSTAMMANTE ANGELA',
  'DE LA CRUZ': 'DE LA CRUZ CESAR A',
};

// ─── Weekday availability templates ─────────────────────────────────────────
const AVAILABILITY_TEMPLATES = {
  A: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['AM'] },
  B: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['PM'] },
  C: { days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'], shifts: ['AM', 'PM'] },
};

const TEMPLATE_ASSIGNMENTS = [
  'C', 'A', 'A', 'A', 'A', 'A', 'A', 'C', 'A', 'B',
  'A', 'B', 'A', 'A', 'A', 'A', 'C', 'A', 'A', 'B',
  'A', 'C', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'C',
  'A', 'A', 'A', 'A', 'C', 'A', 'A', 'B', 'A', 'A',
  'A', 'A', 'A', 'B', 'A', 'A', 'A', 'B', 'A', 'A',
  'A', 'C', 'A',
];

// ─── Colombian Holidays (seeded from Nager.Date API, but bootstrap with 2026) ──
const BOOTSTRAP_HOLIDAYS = [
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

  // ── 2. Create main doctors with rotationOrder ──
  const defaultPassword = await bcrypt.hash('doctor123', 10);
  const doctorMap = {}; // fullName → user record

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
        rotationOrder: i + 1,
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
          create: { userId: doctor.id, dayOfWeek: day, shift },
        });
      }
    }

    console.log(`  👤 ${name} - Rotation #${i + 1}`);
  }

  // ── 3. Create extra emergency doctors ──
  console.log('\n🚨 Creating emergency-only doctors...');
  for (const name of EXTRA_DOCTORS) {
    const nameParts = name.toLowerCase().split(' ');
    const email = `${nameParts[nameParts.length - 1]}.${nameParts[0]}@guardiana.com`;
    const doctor = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        name,
        email,
        password: defaultPassword,
        role: 'DOCTOR',
        active: true,
      },
    });
    doctorMap[name] = doctor;
    console.log(`  🚑 ${name} (${email})`);
  }

  console.log(`\n✅ ${DOCTORS.length + EXTRA_DOCTORS.length} doctores creados`);

  // ── 4. Seed Saturday rotation ──
  console.log('\n📅 Seeding Saturday rotation (8 weeks × 13 rooms)...');
  for (let room = 0; room < SATURDAY_ROTATION.length; room++) {
    for (let week = 0; week < 8; week++) {
      const doctorName = SATURDAY_ROTATION[room][week];
      const doctor = doctorMap[doctorName];
      if (!doctor) {
        console.warn(`  ⚠️  Not found: "${doctorName}" (room ${room + 1}, week ${week + 1})`);
        continue;
      }
      await prisma.saturdayRotation.upsert({
        where: { weekNumber_roomNumber: { weekNumber: week + 1, roomNumber: room + 1 } },
        update: { userId: doctor.id },
        create: { weekNumber: week + 1, roomNumber: room + 1, userId: doctor.id },
      });
    }
  }
  console.log('✅ Saturday rotation seeded');

  // ── 5. Seed Emergency rotation (4 weeks × 7 days) ──
  console.log('\n🚨 Seeding emergency rotation (4 weeks × 7 days)...');
  const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  let emergencyCount = 0;

  for (const [weekStr, weekData] of Object.entries(EMERGENCY_ROTATION)) {
    const weekNumber = parseInt(weekStr);
    for (const dayOfWeek of DAYS) {
      const dayData = weekData[dayOfWeek];
      if (!dayData) continue;

      for (const [shift, doctors] of Object.entries(dayData)) {
        for (let pos = 0; pos < doctors.length; pos++) {
          const shortName = doctors[pos];
          const fullName = EMERGENCY_NAME_MAP[shortName] || shortName;
          const doctor = doctorMap[fullName];

          if (!doctor) {
            console.warn(`  ⚠️  Not found: "${shortName}" → "${fullName}" (W${weekNumber} ${dayOfWeek} ${shift} #${pos + 1})`);
            continue;
          }

          await prisma.emergencyRotation.upsert({
            where: {
              weekNumber_dayOfWeek_shift_position: {
                weekNumber,
                dayOfWeek,
                shift,
                position: pos + 1,
              },
            },
            update: { userId: doctor.id },
            create: {
              weekNumber,
              dayOfWeek,
              shift,
              position: pos + 1,
              userId: doctor.id,
            },
          });
          emergencyCount++;
        }
      }
    }
  }
  console.log(`✅ ${emergencyCount} emergency rotation entries seeded`);

  // ── 6. Seed Colombian holidays ──
  console.log('\n🇨🇴 Seeding bootstrap holidays...');
  for (const h of BOOTSTRAP_HOLIDAYS) {
    await prisma.colombianHoliday.upsert({
      where: { date: new Date(h.date + 'T00:00:00Z') },
      update: {},
      create: { date: new Date(h.date + 'T00:00:00Z'), name: h.name },
    });
  }
  console.log(`✅ ${BOOTSTRAP_HOLIDAYS.length} holidays seeded`);

  // ── Summary ──
  console.log('\n📋 Credenciales:');
  console.log('  Coordinador: coordinador@guardiana.com / admin123');
  console.log('  Doctores: [email]@guardiana.com / doctor123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
