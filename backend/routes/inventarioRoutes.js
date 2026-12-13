// backend/routes/inventarioRoutes.js
const express = require('express');
const router = express.Router();
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const inventarioController = require('../controllers/inventarioController');

// Las consultas públicas nunca incluyen precioCosto.
router.get('/public', inventarioController.getInventarioPublico);

// Compatible con clientes anteriores: visitantes reciben datos públicos,
// técnicos reciben datos públicos y administradores reciben datos completos.
router.get('/', inventarioController.getInventario);

// Solo para panel administrativo.
router.get('/admin', authMiddleware, adminMiddleware, inventarioController.getInventarioAdmin);
router.post('/', authMiddleware, adminMiddleware, inventarioController.createInventario);
router.put('/:id', authMiddleware, adminMiddleware, inventarioController.updateInventario);
router.patch('/:id/stock', authMiddleware, adminMiddleware, inventarioController.adjustInventarioStock);
router.delete('/:id', authMiddleware, adminMiddleware, inventarioController.deleteInventario);

module.exports = router;