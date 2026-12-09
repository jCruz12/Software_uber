import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from '@prisma/client';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

dotenv.config();

const { PrismaClient } = pkg;

const connectionString = process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const app = express();

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

function extractTaxAndSocialFromText(rawText = '') {
  const text = String(rawText || '');

  const persNrMatch = text.match(/Pers\.-Nr\.?\s*[:\-]?\s*([A-Za-z0-9\-]+)/i);
  const svMatch = text.match(/SV-Nummer\s*[:\-]?\s*([0-9]{2}[0-9]{6}[A-Za-z0-9]{4})/i);
  const stMatch = text.match(/Steuer\s*ID\s*Nr\.?\s*[:\-]?\s*([0-9]{11})/i);
  const ibanMatch = text.match(/IBAN\s*[:\-]?\s*([A-Z]{2}[0-9]{2}(?:\s?[A-Z0-9]{2,4}){3,8})/i);
  const kasseMatch = text.match(/Kasse\s+([A-Za-z0-9ÄÖÜäöüß\- ]{2,30}?)(?:\s+St\.Kl\.|\s+Aktivrente|\n|$)/i);

  return {
    persNr: persNrMatch ? persNrMatch[1].trim() : null,
    svNummer: svMatch ? svMatch[1].replace(/\s+/g, '').trim() : null,
    stNummer: stMatch ? stMatch[1].replace(/\s+/g, '').trim() : null,
    iban: ibanMatch ? ibanMatch[1].replace(/\s+/g, ' ').trim() : null,
    krankenkasse: kasseMatch ? kasseMatch[1].trim() : null
  };
}

app.get('/api/employees', async (req, res) => {
  try {
    const employees = await prisma.employee.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(employees);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/employees', async (req, res) => {
  try {
    const data = req.body;
    const newEmployee = await prisma.employee.create({
      data: {
        persNr: data.persNr || null,
        lastName: data.lastName,
        firstName: data.firstName,
        status: data.status || 'Activo',
        contractType: data.contractType || 'Minijob',
        startDate: data.startDate ? new Date(data.startDate) : null,
        contractUntil: data.contractUntil ? new Date(data.contractUntil) : null,
        birthDate: data.birthDate ? new Date(data.birthDate) : null,
        krankenkasse: data.krankenkasse || null,
        marginalEmp: data.marginalEmp || '-',
        stNummer: data.stNummer || null,
        svNummer: data.svNummer || null,
        iban: data.iban || null,
        address: data.address || null,
        zipCode: data.zipCode || null,
        city: data.city || null,
        employerId: data.employerId || null
      }
    });
    res.status(201).json(newEmployee);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.patch('/api/employees/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const updatedEmployee = await prisma.employee.update({
      where: { id },
      data: { status }
    });
    res.json(updatedEmployee);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/employees/:id/earnings', async (req, res) => {
  try {
    const { id } = req.params;
    const employee = await prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      return res.status(404).json({ error: 'Empleado no encontrado' });
    }

    const defaultContractType = employee.contractType === '1/2 Tiempo' || employee.contractType === 'Teilzeit'
      ? 'Teilzeit'
      : 'Minijob';
    const defaultMinijobLimit = defaultContractType === 'Minijob' ? 603 : 0;

    let config = await prisma.employeeEarningsConfig.findUnique({ where: { employeeId: id } });
    if (!config) {
      config = await prisma.employeeEarningsConfig.create({
        data: {
          employeeId: id,
          contractType: defaultContractType,
          minijobLimit: defaultMinijobLimit
        }
      });
    }

    const weeks = await prisma.employeeWeek.findMany({
      where: { employeeId: id },
      orderBy: { createdAt: 'asc' }
    });
    const fines = await prisma.employeeFine.findMany({
      where: { employeeId: id },
      orderBy: { createdAt: 'asc' }
    });

    res.json({ config, weeks, fines });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/employees/:id/earnings/config', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      contractType,
      contractHours,
      hourlyRate,
      commissionRate,
      minijobLimit,
      vacationCode,
      vacationAmount,
      vacationProvision,
      nightBonusAmount,
      includeNightBonusInPayroll,
      advancesAmount,
      cashPaidInHand
    } = req.body;

    const resolvedVacation = Number(vacationAmount ?? vacationProvision) || 0;
    const payload = {
      contractType: contractType || 'Minijob',
      contractHours: parseFloat(contractHours) || 0,
      hourlyRate: parseFloat(hourlyRate) || 0,
      commissionRate: parseFloat(commissionRate) ?? 40,
      minijobLimit: parseFloat(minijobLimit) || 0,
      vacationCode: vacationCode || 'URL-01',
      vacationAmount: resolvedVacation,
      vacationProvision: resolvedVacation,
      nightBonusAmount: parseFloat(nightBonusAmount) || 0,
      includeNightBonusInPayroll: Boolean(includeNightBonusInPayroll),
      advancesAmount: parseFloat(advancesAmount) || 0,
      cashPaidInHand: parseFloat(cashPaidInHand) || 0
    };

    const updated = await prisma.employeeEarningsConfig.upsert({
      where: { employeeId: id },
      update: payload,
      create: { employeeId: id, ...payload }
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/employees/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const updatedEmployee = await prisma.employee.update({
      where: { id },
      data: {
        persNr: data.persNr !== undefined ? data.persNr : undefined,
        lastName: data.lastName,
        firstName: data.firstName,
        status: data.status,
        contractType: data.contractType,
        startDate: data.startDate ? new Date(data.startDate) : null,
        contractUntil: data.contractUntil ? new Date(data.contractUntil) : undefined,
        birthDate: data.birthDate ? new Date(data.birthDate) : null,
        krankenkasse: data.krankenkasse,
        marginalEmp: data.marginalEmp !== undefined ? data.marginalEmp : undefined,
        stNummer: data.stNummer,
        svNummer: data.svNummer,
        iban: data.iban !== undefined ? data.iban : undefined,
        address: data.address,
        zipCode: data.zipCode,
        city: data.city
      }
    });
    res.json(updatedEmployee);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/employees/:id/extract-payroll', async (req, res) => {
  try {
    const { id } = req.params;
    const { rawText, extracted } = req.body;

    const current = await prisma.employee.findUnique({ where: { id } });
    if (!current) {
      return res.status(404).json({ error: 'Empleado no encontrado' });
    }

    const parsed = extracted && typeof extracted === 'object'
      ? extracted
      : extractTaxAndSocialFromText(rawText);

    const updated = await prisma.employee.update({
      where: { id },
      data: {
        persNr: parsed.persNr || current.persNr,
        stNummer: parsed.stNummer || current.stNummer,
        svNummer: parsed.svNummer || current.svNummer,
        krankenkasse: parsed.krankenkasse || current.krankenkasse,
        iban: parsed.iban || current.iban
      }
    });

    res.json({ extracted: parsed, employee: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/employees/:id/weeks', async (req, res) => {
  try {
    const { id } = req.params;
    const { kw, dateRange, fahrtpreis, aktion, serviceFee, tip } = req.body;

    const newWeek = await prisma.employeeWeek.create({
      data: {
        employeeId: id,
        kw,
        dateRange,
        fahrtpreis: parseFloat(fahrtpreis) || 0,
        aktion: parseFloat(aktion) || 0,
        serviceFee: parseFloat(serviceFee) || 0,
        tip: parseFloat(tip) || 0
      }
    });

    res.json(newWeek);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/weeks/:weekId', async (req, res) => {
  try {
    const { weekId } = req.params;
    await prisma.employeeWeek.delete({ where: { id: weekId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/employees/:id/fines', async (req, res) => {
  try {
    const { id } = req.params;
    const { description, aktenzeichen, pin, amount } = req.body;

    const newFine = await prisma.employeeFine.create({
      data: {
        employeeId: id,
        description,
        aktenzeichen,
        pin,
        amount: parseFloat(amount) || 0
      }
    });

    res.json(newFine);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/fines/:fineId', async (req, res) => {
  try {
    const { fineId } = req.params;
    await prisma.employeeFine.delete({ where: { id: fineId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Servidor Express corriendo en el puerto ${PORT}`);
});