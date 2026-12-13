const storage = require('../services/jsonStorage');
const { fingerprint, sortedFingerprints } = require('../services/monthlyConsolidation');

function calculateTechnicalMonth(monthData) {
    const days = Array.isArray(monthData.days) ? [...monthData.days].sort((a, b) => Number(a.day) - Number(b.day)) : [];
    let acumCash = 0, acumYape = 0, totalCash = 0, totalYape = 0, prodSt1 = 0, prodSt2 = 0;
    const calculatedDays = days.map((day) => {
        const st1Cash = Number(day.st1?.cash || 0), st1Yape = Number(day.st1?.yape || 0);
        const st2Cash = Number(day.st2?.cash || 0), st2Yape = Number(day.st2?.yape || 0);
        const dayCash = st1Cash + st2Cash, dayYape = st1Yape + st2Yape;
        acumCash += dayCash; acumYape += dayYape;
        prodSt1 += st1Cash + st1Yape; prodSt2 += st2Cash + st2Yape;
        totalCash += dayCash; totalYape += dayYape;
        return { day: Number(day.day), totalCash: dayCash, totalYape: dayYape, acumCash, acumYape };
    });
    return { days: calculatedDays, resumen: { totalCash, totalYape, totalGeneral: totalCash + totalYape, prodSt1, prodSt2, acumCash, acumYape } };
}

async function consolidateTechnicalMonth(year, month) {
    const monthData = await storage.readMonth(year, month);
    if (!Array.isArray(monthData.days)) monthData.days = [];
    const sortedDays = [...monthData.days].sort((a, b) => Number(a.day) - Number(b.day));
    const rawFingerprint = fingerprint(sortedDays);
    const previous = monthData._consolidacion;
    let calculated;

    if (previous?.rawFingerprint === rawFingerprint && previous?.dias && previous?.resumen) {
        calculated = { days: previous.dias, resumen: previous.resumen };
    } else {
        const previousMaxDay = Number(previous?.lastDay || 0);
        const canAppend = previous?.rawFingerprint && Array.isArray(previous.dias)
            && sortedDays.every((day) => !previous.fingerprintsByDay?.[Number(day.day)] || previous.fingerprintsByDay[Number(day.day)] === fingerprint(day));
        const suffix = canAppend ? sortedDays.filter((day) => Number(day.day) > previousMaxDay) : [];

        if (canAppend && suffix.length) {
            let acumCash = Number(previous.resumen.acumCash || 0), acumYape = Number(previous.resumen.acumYape || 0);
            let totalCash = Number(previous.resumen.totalCash || 0), totalYape = Number(previous.resumen.totalYape || 0);
            let prodSt1 = Number(previous.resumen.prodSt1 || 0), prodSt2 = Number(previous.resumen.prodSt2 || 0);
            const suffixDays = suffix.map((day) => {
                const st1Cash = Number(day.st1?.cash || 0), st1Yape = Number(day.st1?.yape || 0);
                const st2Cash = Number(day.st2?.cash || 0), st2Yape = Number(day.st2?.yape || 0);
                const dayCash = st1Cash + st2Cash, dayYape = st1Yape + st2Yape;
                acumCash += dayCash; acumYape += dayYape;
                prodSt1 += st1Cash + st1Yape; prodSt2 += st2Cash + st2Yape;
                totalCash += dayCash; totalYape += dayYape;
                return { day: Number(day.day), totalCash: dayCash, totalYape: dayYape, acumCash, acumYape };
            });
            calculated = { days: [...previous.dias, ...suffixDays], resumen: { totalCash, totalYape, totalGeneral: totalCash + totalYape, prodSt1, prodSt2, acumCash, acumYape } };
        } else {
            calculated = calculateTechnicalMonth(monthData);
        }
    }

    monthData._consolidacion = {
        rawFingerprint,
        fingerprintsByDay: sortedFingerprints(sortedDays, (day) => day.day),
        lastDay: sortedDays.length ? Number(sortedDays[sortedDays.length - 1].day) : 0,
        dias: calculated.days,
        resumen: calculated.resumen,
        updatedAt: new Date().toISOString()
    };
    await storage.writeMonth(monthData);
    return monthData;
}

exports.getMonth = async (req, res) => {
    try {
        const data = await consolidateTechnicalMonth(parseInt(req.params.year), parseInt(req.params.month));
        if (!data.days) data.days = [];
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener el mes' });
    }
};

exports.getDiary = async (req, res) => {
    try {
        const diary = await storage.readDiary();
        res.json(diary);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener el diario' });
    }
};

exports.saveDay = async (req, res) => {
    try {
        console.log('[saveDay] Body recibido:', req.body);
        const { year, month, day, st1, st2, comment } = req.body;
        const normalizedYear = parseInt(year, 10);
        const normalizedMonth = parseInt(month, 10);
        const normalizedDay = parseInt(day, 10);
        const safeComment = typeof comment === 'string' ? comment.trim() : '';
        
        if (Number.isNaN(normalizedYear) || Number.isNaN(normalizedMonth) || Number.isNaN(normalizedDay)) {
            console.log('[saveDay] Parámetros faltantes:', { year, month, day });
            return res.status(400).json({ error: 'Parámetros faltantes (year, month, day)' });
        }
        
        const monthData = await storage.readMonth(normalizedYear, normalizedMonth);
        console.log('[saveDay] Datos del mes leídos:', { year: normalizedYear, month: normalizedMonth, daysCount: monthData.days?.length || 0 });
        
        monthData.year = normalizedYear; 
        monthData.month = normalizedMonth;
        if (!Array.isArray(monthData.days)) monthData.days = [];
        
        const dayIndex = monthData.days.findIndex(d => Number(d.day) === normalizedDay);
        const newDayData = {
            day: normalizedDay,
            st1: {
                cash: Number.isFinite(parseFloat(st1?.cash)) ? parseFloat(st1.cash) : 0,
                yape: Number.isFinite(parseFloat(st1?.yape)) ? parseFloat(st1.yape) : 0
            },
            st2: {
                cash: Number.isFinite(parseFloat(st2?.cash)) ? parseFloat(st2.cash) : 0,
                yape: Number.isFinite(parseFloat(st2?.yape)) ? parseFloat(st2.yape) : 0
            }
        };

        if (safeComment) {
            newDayData.comment = safeComment;
        }
        
        console.log('[saveDay] Guardando día:', newDayData);

        if (dayIndex >= 0) {
            monthData.days[dayIndex] = newDayData;
            console.log('[saveDay] Día actualizado en índice:', dayIndex);
        } else { 
            monthData.days.push(newDayData); 
            monthData.days.sort((a, b) => a.day - b.day);
            console.log('[saveDay] Nuevo día añadido');
        }

        await storage.writeMonth(monthData);
        const consolidated = await consolidateTechnicalMonth(normalizedYear, normalizedMonth);
        console.log('[saveDay] Datos guardados y consolidados exitosamente');
        res.json({ success: true, data: consolidated });
    } catch (error) {
        console.error('[saveDay] Error:', error);
        res.status(500).json({ error: 'Error al guardar el día', details: error.message });
    }
};

exports.deleteDay = async (req, res) => {
    try {
        const year = parseInt(req.params.year);
        const month = parseInt(req.params.month);
        const day = parseInt(req.params.day);
        await storage.deleteDay(year, month, day);
        await consolidateTechnicalMonth(year, month);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar el día' });
    }
};

exports.deleteMonth = async (req, res) => {
    try {
        await storage.deleteMonth(parseInt(req.params.year), parseInt(req.params.month));
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar el mes' });
    }
};
