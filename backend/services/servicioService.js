// backend/services/servicioService.js
const fs = require('fs/promises');
const path = require('path');
const fileDB = require('../db/fileDB');
const { getLocalDateString } = require('../utils/dateUtils');
const { fingerprint, sortedFingerprints } = require('./monthlyConsolidation');

const consolidationFile = path.join(__dirname, '..', 'data', 'servicios_consolidaciones.json');
let consolidationCache = null;
let consolidationSignature = null;
let consolidationQueue = Promise.resolve();

async function readConsolidations() {
    try {
        const stat = await fs.stat(consolidationFile);
        const signature = `${stat.mtimeMs}:${stat.size}`;
        if (consolidationCache && consolidationSignature === signature) return consolidationCache;
        consolidationCache = JSON.parse(await fs.readFile(consolidationFile, 'utf8'));
        consolidationSignature = signature;
        return consolidationCache;
    } catch (error) {
        if (error.code === 'ENOENT') return {};
        throw error;
    }
}

async function writeConsolidations(data) {
    const run = consolidationQueue.then(async () => {
        const temp = `${consolidationFile}.tmp`;
        await fs.writeFile(temp, JSON.stringify(data, null, 2), 'utf8');
        await fs.rename(temp, consolidationFile);
        consolidationCache = data;
        const stat = await fs.stat(consolidationFile);
        consolidationSignature = `${stat.mtimeMs}:${stat.size}`;
    });
    consolidationQueue = run.catch(() => {});
    return run;
}

const normalizeDateValue = (value) => {
    if (value === undefined || value === null) return value;

    const normalized = String(value).trim();
    if (!normalized) return normalized;

    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return normalized;

    if (/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(normalized)) {
        const [day, month, year] = normalized.split(/[/-]/).map(Number);
        const parsed = new Date(year, month - 1, day);
        if (!Number.isNaN(parsed.getTime())) {
            const y = parsed.getFullYear();
            const m = String(parsed.getMonth() + 1).padStart(2, '0');
            const d = String(parsed.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }

    const isoMatch = normalized.match(/^\d{4}-\d{2}-\d{2}T.*$/);
    if (isoMatch) {
        const parsed = new Date(normalized);
        if (!Number.isNaN(parsed.getTime())) {
            const y = parsed.getFullYear();
            const m = String(parsed.getMonth() + 1).padStart(2, '0');
            const d = String(parsed.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }

    return normalized;
};

const getServicios = async (fecha, userId, year, month) => {
    let servicios = await fileDB.findAll('servicios');

    if (year && month) {
        const prefix = `${Number(year)}-${String(Number(month)).padStart(2, '0')}-`;
        servicios = servicios.filter((s) => normalizeDateValue(s.fecha).startsWith(prefix));
    } else {
        const filterDate = normalizeDateValue(fecha) || getLocalDateString();
        servicios = servicios.filter((s) => normalizeDateValue(s.fecha) === filterDate);
    }

    if (userId) servicios = servicios.filter((s) => s.usuarioId === userId);
    return servicios;
};

const createServicio = async (data) => {
    if (!data.fecha) data.fecha = getLocalDateString(); 
    return await fileDB.create('servicios', data);
};

const updateServicio = async (id, data) => {
    return await fileDB.update('servicios', id, data);
};

const deleteServicio = async (id) => {
    return await fileDB.remove('servicios', id);
};

function calculateMonthlySummary(items) {
    let totalIngresos = 0, totalCostos = 0, totalGastos = 0;
    const porTecnico = {};
    for (const item of items) {
        const tecnicoId = item.usuarioId || item.usuario || item.tecnicoId || 'sin-tecnico';
        if (!porTecnico[tecnicoId]) porTecnico[tecnicoId] = { ingresos: 0, costos: 0, gastos: 0, count: 0 };
        if (String(item.tipo || 'servicio').toLowerCase() === 'gasto') {
            const gasto = Number(item.costo || 0);
            totalGastos += gasto;
            porTecnico[tecnicoId].gastos += gasto;
        } else {
            const ingreso = Number(item.precio || 0), costo = Number(item.costo || 0);
            totalIngresos += ingreso; totalCostos += costo;
            porTecnico[tecnicoId].ingresos += ingreso;
            porTecnico[tecnicoId].costos += costo;
            porTecnico[tecnicoId].count += 1;
        }
    }
    const utilidadBruta = Math.round((totalIngresos - totalCostos) * 100) / 100;
    const utilidadNeta = Math.round((utilidadBruta - totalGastos) * 100) / 100;
    return { totalIngresos, totalCostos, totalGastos, utilidadBruta, utilidadNeta, porTecnico, recordCount: items.length };
}

const getMonthlySummary = async (year, month, userId) => {
    const items = await getServicios(null, userId, year, month);
    const sorted = [...items].sort((a, b) => String(a.fechaRegistro || '').localeCompare(String(b.fechaRegistro || '')) || String(a.id || '').localeCompare(String(b.id || '')));
    const rawFingerprint = fingerprint(sorted);
    const key = `${year}-${String(month).padStart(2, '0')}:${userId || 'all'}`;
    const store = await readConsolidations();
    const previous = store[key];
    let resumen;

    if (previous?.rawFingerprint === rawFingerprint && previous?.resumen) {
        resumen = previous.resumen;
    } else {
        const canAppend = previous?.rawFingerprint && Array.isArray(previous.fingerprints)
            && previous.fingerprints.length <= sorted.length
            && previous.fingerprints.every((value, index) => value === fingerprint(sorted[index]))
            && sorted.length > previous.fingerprints.length;
        resumen = calculateMonthlySummary(sorted);
    }

    store[key] = {
        rawFingerprint,
        fingerprints: sorted.map((item) => fingerprint(item)),
        lastId: sorted.length ? sorted[sorted.length - 1].id : null,
        resumen,
        updatedAt: new Date().toISOString()
    };
    await writeConsolidations(store);
    return resumen;
};

module.exports = { getServicios, createServicio, updateServicio, deleteServicio, getMonthlySummary, readConsolidations, writeConsolidations };