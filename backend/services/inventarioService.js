// backend/services/inventarioService.js
const fileDB = require('../db/fileDB');

const TIENDAS = ['tienda1', 'tienda2', 'tienda3'];

const toNonNegativeNumber = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : fallback;
};

const toOptionalNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
};

const normalizeStock = (item) => {
    const source = item.stockPorTienda && typeof item.stockPorTienda === 'object'
        ? item.stockPorTienda
        : {};

    const stockPorTienda = {};
    const extraKeys = new Set([...Object.keys(source), 'tienda1', 'tienda2', 'tienda3']);

    extraKeys.forEach((key) => {
        let value = source[key];
        if (key === 'tienda1') value = value ?? item.stockTienda1 ?? item.stockTienda_1 ?? item.stock?.tienda1;
        if (key === 'tienda2') value = value ?? item.stockTienda2 ?? item.stockTienda_2 ?? item.stock?.tienda2;
        if (key === 'tienda3') value = value ?? item.stockTienda3 ?? item.stockTienda_3 ?? item.stock?.tienda3;
        stockPorTienda[key] = toNonNegativeNumber(value, 0);
    });

    TIENDAS.forEach((key) => {
        if (!(key in stockPorTienda)) stockPorTienda[key] = 0;
    });

    return stockPorTienda;
};

const normalizeInventarioItem = (item, now = new Date().toISOString()) => {
    const stockPorTienda = normalizeStock(item);
    const stockTotal = Object.values(stockPorTienda).reduce((total, stock) => total + toNonNegativeNumber(stock), 0);
    const fechaCreacion = item.fechaCreacion || item.fechaRegistro || now;

    return {
        ...item,
        id: item.id,
        nombre: String(item.nombre || item.name || '').trim(),
        categoria: String(item.categoria || item.categoriaProducto || 'Otros').trim() || 'Otros',
        marca: item.marca ? String(item.marca).trim() : '',
        precioVenta: toNonNegativeNumber(item.precioVenta ?? item.precio ?? item.precioVentaUnitario, 0),
        precioCosto: toOptionalNumber(item.precioCosto ?? item.costo),
        imagen: item.imagen ? String(item.imagen).trim() : null,
        stockPorTienda,
        stockTotal,
        detalles: item.detalles && typeof item.detalles === 'object' && !Array.isArray(item.detalles) ? item.detalles : {},
        activo: item.activo !== false,
        fechaCreacion,
        fechaActualizacion: item.fechaActualizacion || fechaCreacion,
        fechaRegistro: item.fechaRegistro || fechaCreacion
    };
};

const migrateInventario = async () => {
    const items = await fileDB.findAll('inventario');
    const migrated = items.map((item) => normalizeInventarioItem(item));
    const changed = JSON.stringify(items) !== JSON.stringify(migrated);
    if (changed) {
        const fs = require('fs/promises');
        const path = require('path');
        const filePath = path.join(__dirname, '..', 'data', 'inventario.json');
        const tempPath = `${filePath}.tmp`;
        await fs.writeFile(tempPath, JSON.stringify(migrated, null, 2), 'utf-8');
        await fs.rename(tempPath, filePath);
    }
    return migrated;
};

const toPublicItem = (item) => {
    const normalized = normalizeInventarioItem(item);
    const publicItem = { ...normalized };
    delete publicItem.precioCosto;
    delete publicItem.costo;
    delete publicItem.password;
    return publicItem;
};

const getInventario = async () => migrateInventario();

const getInventarioPublico = async () => {
    const items = await migrateInventario();
    return items
        .filter((item) => item.activo)
        .map(toPublicItem);
};

const validateInventarioInput = (data, { partial = false } = {}) => {
    if (!partial && (!data.nombre || String(data.nombre).trim() === '')) {
        const error = new Error('El nombre del producto es obligatorio');
        error.status = 400;
        throw error;
    }

    if (!partial && (data.precioVenta === undefined || data.precioVenta === null || data.precioVenta === '')) {
        const error = new Error('El precio de venta es obligatorio');
        error.status = 400;
        throw error;
    }

    if (data.precioVenta !== undefined && toNonNegativeNumber(data.precioVenta, -1) < 0) {
        const error = new Error('El precio de venta no puede ser negativo');
        error.status = 400;
        throw error;
    }

    if (data.precioCosto !== undefined && data.precioCosto !== null && data.precioCosto !== '' && toNonNegativeNumber(data.precioCosto, -1) < 0) {
        const error = new Error('El precio de costo no puede ser negativo');
        error.status = 400;
        throw error;
    }

    if (data.detalles !== undefined && (data.detalles === null || typeof data.detalles !== 'object' || Array.isArray(data.detalles))) {
        const error = new Error('Los detalles deben enviarse como un objeto');
        error.status = 400;
        throw error;
    }

    if (data.stockPorTienda !== undefined && (data.stockPorTienda === null || typeof data.stockPorTienda !== 'object' || Array.isArray(data.stockPorTienda))) {
        const error = new Error('El stock por tienda debe enviarse como un objeto');
        error.status = 400;
        throw error;
    }
};

const prepareInput = (data) => {
    const now = new Date().toISOString();
    const prepared = { ...data };

    if (prepared.nombre !== undefined) prepared.nombre = String(prepared.nombre).trim();
    if (prepared.categoria !== undefined) prepared.categoria = String(prepared.categoria || 'Otros').trim() || 'Otros';
    if (prepared.marca !== undefined) prepared.marca = String(prepared.marca || '').trim();
    if (prepared.imagen !== undefined) prepared.imagen = prepared.imagen ? String(prepared.imagen).trim() : null;
    if (prepared.precioVenta !== undefined) prepared.precioVenta = toNonNegativeNumber(prepared.precioVenta, 0);
    if (prepared.precioCosto !== undefined) prepared.precioCosto = prepared.precioCosto === '' ? null : toOptionalNumber(prepared.precioCosto);
    if (prepared.activo !== undefined) prepared.activo = prepared.activo === true || prepared.activo === 'true';
    if (prepared.detalles !== undefined) prepared.detalles = { ...prepared.detalles };

    if (prepared.stockPorTienda !== undefined) {
        const stock = { ...prepared.stockPorTienda };
        Object.keys(stock).forEach((key) => {
            stock[key] = toNonNegativeNumber(stock[key], 0);
        });
        TIENDAS.forEach((key) => {
            if (!(key in stock)) stock[key] = 0;
        });
        prepared.stockPorTienda = stock;
    }

    delete prepared.stockTotal;
    prepared.fechaActualizacion = now;
    return prepared;
};

const createInventario = async (data) => {
    validateInventarioInput(data);
    const prepared = prepareInput(data);
    const now = new Date().toISOString();
    prepared.fechaCreacion = now;
    prepared.fechaActualizacion = now;
    prepared.activo = prepared.activo !== false;
    const stockPorTienda = normalizeStock(prepared);
    prepared.stockPorTienda = stockPorTienda;
    prepared.stockTotal = Object.values(stockPorTienda).reduce((total, stock) => total + stock, 0);
    return fileDB.create('inventario', prepared);
};

const updateInventario = async (id, data) => {
    validateInventarioInput(data, { partial: true });
    const prepared = prepareInput(data);
    const current = await fileDB.findById('inventario', id);
    if (!current) return null;

    const merged = normalizeInventarioItem({ ...current, ...prepared }, prepared.fechaActualizacion);
    if (prepared.stockPorTienda) merged.stockPorTienda = prepareInput({ stockPorTienda: prepared.stockPorTienda }).stockPorTienda;
    merged.stockTotal = Object.values(merged.stockPorTienda).reduce((total, stock) => total + stock, 0);
    merged.fechaCreacion = current.fechaCreacion || current.fechaRegistro || merged.fechaCreacion;
    merged.fechaActualizacion = prepared.fechaActualizacion;

    return fileDB.update('inventario', id, merged);
};

const deleteInventario = async (id) => fileDB.remove('inventario', id);

const adjustInventarioStock = async (id, tienda, delta) => {
    if (!TIENDAS.includes(tienda)) {
        const error = new Error('La tienda indicada no es válida');
        error.status = 400;
        throw error;
    }

    const numberDelta = Number(delta);
    if (!Number.isInteger(numberDelta) || numberDelta === 0) {
        const error = new Error('El ajuste debe ser un número entero distinto de cero');
        error.status = 400;
        throw error;
    }

    const current = await fileDB.findById('inventario', id);
    if (!current) return null;

    const normalized = normalizeInventarioItem(current);
    const nextValue = normalized.stockPorTienda[tienda] + numberDelta;
    if (nextValue < 0) {
        const error = new Error('No hay unidades disponibles para registrar esta venta');
        error.status = 400;
        throw error;
    }

    normalized.stockPorTienda[tienda] = nextValue;
    normalized.stockTotal = Object.values(normalized.stockPorTienda).reduce((total, stock) => total + stock, 0);
    normalized.fechaActualizacion = new Date().toISOString();

    return fileDB.update('inventario', id, normalized);
};

const getItem = async (id) => {
    const item = await fileDB.findById('inventario', id);
    return item ? normalizeInventarioItem(item) : null;
};

const saveItem = async (item) => {
    const prepared = normalizeInventarioItem(item);
    const current = await fileDB.findById('inventario', prepared.id);
    if (current) return fileDB.update('inventario', prepared.id, prepared);
    return fileDB.create('inventario', prepared);
};

const adjustStock = async (id, adjustments) => {
    const current = await fileDB.findById('inventario', id);
    if (!current) return null;

    const normalized = normalizeInventarioItem(current);
    for (const tienda of TIENDAS) {
        const delta = Number(adjustments?.[tienda] || 0);
        if (!Number.isInteger(delta) || delta === 0) continue;
        const nextValue = normalized.stockPorTienda[tienda] + delta;
        if (nextValue < 0) {
            const error = new Error('No hay unidades disponibles para registrar esta venta');
            error.status = 400;
            throw error;
        }
        normalized.stockPorTienda[tienda] = nextValue;
    }

    normalized.stockTotal = Object.values(normalized.stockPorTienda).reduce((total, stock) => total + stock, 0);
    normalized.fechaActualizacion = new Date().toISOString();
    return fileDB.update('inventario', id, normalized);
};

module.exports = {
    TIENDAS,
    normalizeInventarioItem,
    toPublicItem,
    getInventario,
    getInventarioPublico,
    createInventario,
    updateInventario,
    deleteInventario,
    adjustInventarioStock,
    getItem,
    saveItem,
    adjustStock
};