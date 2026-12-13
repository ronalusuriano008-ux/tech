const fs = require('fs/promises');
const path = require('path');

const dataDir = path.join(__dirname, '..', 'data');

const stDiaryFile = path.join(dataDir, 'stdiario.json');
const tDiaryFile = path.join(dataDir, 'tdiario.json');

const cache = new Map();
let mutationQueue = Promise.resolve();

async function ensureDataDir() {
    try {
        await fs.access(dataDir);
    } catch {
        await fs.mkdir(dataDir, { recursive: true });
    }
}

async function readJsonFile(filePath, defaultValue) {
    await ensureDataDir();

    try {
        const stat = await fs.stat(filePath);
        const signature = `${stat.mtimeMs}:${stat.size}`;
        const cached = cache.get(filePath);
        if (cached?.signature === signature) return cached.data;

        const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
        cache.set(filePath, { signature, data });
        return data;
    } catch (err) {
        if (err.code === 'ENOENT') return defaultValue;
        throw err;
    }
}

function withMutationLock(operation) {
    const run = mutationQueue.then(operation, operation);
    mutationQueue = run.catch(() => {});
    return run;
}

async function writeJsonFile(filePath, data) {
    await ensureDataDir();

    const tempPath = `${filePath}.tmp`;

    await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tempPath, filePath);
    cache.delete(filePath);
}

const getMonthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`;

/* =====================================================
   SERVICIO TÉCNICO (stdiario.json)
===================================================== */

async function readDiary() {
    return await readJsonFile(stDiaryFile, {});
}

async function seedDiaryFile() {
    await ensureDataDir();

    try {
        await fs.access(stDiaryFile);
    } catch {
        await writeJsonFile(stDiaryFile, {});
    }
}

async function readMonth(year, month) {
    const diary = await readDiary();

    return diary[getMonthKey(year, month)] || {
        year,
        month,
        days: []
    };
}

async function writeMonth(data) {
    return withMutationLock(async () => {
        const diary = await readDiary();
        const key = getMonthKey(data.year, data.month);
        diary[key] = data;
        await writeJsonFile(stDiaryFile, diary);
    });
}

async function deleteMonth(year, month) {
    return withMutationLock(async () => {
        const diary = await readDiary();
        const key = getMonthKey(year, month);
        if (diary[key]) {
            delete diary[key];
            await writeJsonFile(stDiaryFile, diary);
        }
    });
}

async function deleteDay(year, month, day) {
    return withMutationLock(async () => {
        const diary = await readDiary();
        const key = getMonthKey(year, month);
        const monthData = diary[key];
        if (!monthData || !Array.isArray(monthData.days)) return;
        const index = monthData.days.findIndex((d) => Number(d.day) === Number(day));
        if (index >= 0) {
            monthData.days.splice(index, 1);
            diary[key] = monthData;
            await writeJsonFile(stDiaryFile, diary);
        }
    });
}

/* =====================================================
   TIENDAS (tdiario.json)
===================================================== */

async function readTDiary() {
    return await readJsonFile(tDiaryFile, {});
}

async function seedTDiaryFile() {
    await ensureDataDir();

    try {
        await fs.access(tDiaryFile);
    } catch {
        await writeJsonFile(tDiaryFile, {});
    }
}

async function readTMonth(year, month) {
    const diary = await readTDiary();

    return diary[getMonthKey(year, month)] || {
        year,
        month,
        days: []
    };
}

async function writeTMonth(data) {
    return withMutationLock(async () => {
        const diary = await readTDiary();
        const key = getMonthKey(data.year, data.month);
        diary[key] = data;
        await writeJsonFile(tDiaryFile, diary);
    });
}

async function deleteTMonth(year, month) {
    return withMutationLock(async () => {
        const diary = await readTDiary();
        const key = getMonthKey(year, month);
        if (diary[key]) {
            delete diary[key];
            await writeJsonFile(tDiaryFile, diary);
        }
    });
}

async function deleteTDay(year, month, day) {
    return withMutationLock(async () => {
        const diary = await readTDiary();
        const key = getMonthKey(year, month);
        const monthData = diary[key];
        if (!monthData || !Array.isArray(monthData.days)) return;
        const index = monthData.days.findIndex((d) => Number(d.day) === Number(day));
        if (index >= 0) {
            monthData.days.splice(index, 1);
            diary[key] = monthData;
            await writeJsonFile(tDiaryFile, diary);
        }
    });
}

module.exports = {
    readDiary,
    seedDiaryFile,
    readMonth,
    writeMonth,
    deleteMonth,
    deleteDay,
    readTDiary,
    seedTDiaryFile,
    readTMonth,
    writeTMonth,
    deleteTMonth,
    deleteTDay
};
