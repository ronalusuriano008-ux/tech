const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const inventarioService = require('../services/inventarioService');

test('normaliza productos antiguos sin perder datos', () => {
  const normalized = inventarioService.normalizeInventarioItem({
    id: 'old-1',
    name: 'Producto antiguo',
    categoriaProducto: 'Otros',
    precio: 30,
    costo: 18,
    stockTienda1: 4,
    stockTienda2: 2,
    stockTienda3: 1,
    fechaRegistro: '2026-01-01T00:00:00.000Z'
  });

  assert.equal(normalized.nombre, 'Producto antiguo');
  assert.equal(normalized.precioVenta, 30);
  assert.equal(normalized.precioCosto, 18);
  assert.equal(normalized.stockPorTienda.tienda1, 4);
  assert.equal(normalized.stockPorTienda.tienda2, 2);
  assert.equal(normalized.stockPorTienda.tienda3, 1);
  assert.equal(normalized.stockTotal, 7);
  assert.equal(normalized.activo, true);
});

test('la respuesta pública elimina precioCosto y conserva stock público', () => {
  const publicItem = inventarioService.toPublicItem({
    id: 'p-1',
    nombre: 'Cargador USB-C',
    marca: 'Samsung',
    categoria: 'Accesorios',
    precioVenta: 45,
    precioCosto: 28,
    stockPorTienda: { tienda1: 10, tienda2: 5, tienda3: 0 },
    detalles: { potencia: '25W' },
    activo: true
  });

  assert.equal('precioCosto' in publicItem, false);
  assert.equal(publicItem.precioVenta, 45);
  assert.equal(publicItem.stockPorTienda.tienda1, 10);
  assert.equal(publicItem.stockTotal, 15);
});

test('toPublicItem no conserva campos privados conocidos', () => {
  const publicItem = inventarioService.toPublicItem({
    id: 'p-2', nombre: 'Test', costo: 10, password: 'secreto', activo: true
  });
  assert.equal('costo' in publicItem, false);
  assert.equal('password' in publicItem, false);
});

test('ajuste rapido de stock', async () => {
  const inventarioOriginal = {
    id: 'ajuste-1',
    nombre: 'Producto ajuste',
    precioVenta: 50,
    precioCosto: 30,
    stockPorTienda: { tienda1: 5, tienda2: 5, tienda3: 5 },
    activo: true
  };

  const inventarioModificado = {
    id: 'ajuste-1',
    nombre: 'Producto ajuste',
    precioVenta: 50,
    precioCosto: 30,
    stockPorTienda: { tienda1: 10, tienda2: 0, tienda3: 5 },
    activo: true
  };

  await inventarioService.saveItem(inventarioOriginal);
  await inventarioService.adjustStock('ajuste-1', { tienda1: 5, tienda2: -5, tienda3: 0 });

  const itemTrasAjuste = await inventarioService.getItem('ajuste-1');
  assert.equal(itemTrasAjuste.stockPorTienda.tienda1, 10);
  assert.equal(itemTrasAjuste.stockPorTienda.tienda2, 0);
  assert.equal(itemTrasAjuste.stockPorTienda.tienda3, 5);

  // Restaurar inventario original
  await inventarioService.saveItem(inventarioOriginal);
});

test('ajusta stock rápido sin permitir cantidades negativas', async () => {
  const filePath = path.join(__dirname, '..', 'data', 'inventario.json');
  const original = await fs.readFile(filePath, 'utf8');

  try {
    await fs.writeFile(filePath, JSON.stringify([{
      id: 'stock-test',
      nombre: 'Equipo prueba',
      precioVenta: 100,
      activo: true,
      stockPorTienda: { tienda1: 1, tienda2: 0, tienda3: 0 }
    }], null, 2));

    const sold = await inventarioService.adjustInventarioStock('stock-test', 'tienda1', -1);
    assert.equal(sold.stockPorTienda.tienda1, 0);
    assert.equal(sold.stockTotal, 0);

    await assert.rejects(
      () => inventarioService.adjustInventarioStock('stock-test', 'tienda1', -1),
      /No hay unidades disponibles/
    );

    const added = await inventarioService.adjustInventarioStock('stock-test', 'tienda1', 1);
    assert.equal(added.stockPorTienda.tienda1, 1);
  } finally {
    await fs.writeFile(filePath, original);
  }
});
