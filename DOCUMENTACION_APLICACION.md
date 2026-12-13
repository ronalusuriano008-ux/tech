# Documentación detallada de la aplicación

## 1. Resumen ejecutivo

Esta aplicación es un sistema de gestión para un taller / negocio de celular y servicios técnicos. Integra:

- gestión de usuarios y roles
- login con sesión por cookie
- registro de servicios y gastos
- métricas financieras por técnico y por fecha
- administración de inventario
- control de tienda / flujo diario de ingresos y saldos
- reportes diarios en JSON y JPG
- exportación e importación de backups
- soporte PWA offline-first con cache, queued operations y sincronización cuando hay conexión

La arquitectura está dividida en dos capas principales:

- Backend en Node.js + Express
- Frontend estático multi-módulo (HTML/CSS/JS) servido desde Express

La persistencia principal no es una base de datos relacional; se basa en archivos JSON dentro de `backend/data/` y sesiones en disco bajo `backend/data/sessions/`.

---

## 2. Stack tecnológico

### Backend
- Node.js 18
- Express 4.18
- CORS
- express-session
- session-file-store
- UUID
- Sharp / Canvas / PDFKit / Puppeteer para reportes y exportaciones

### Frontend
- HTML + CSS + JavaScript vanilla
- módulos organizados por funcionalidad
- PWA con service worker y IndexedDB
- fetch para consumo de APIs

### Persistencia
- Archivos JSON para entidades funcionales
- Sesiones persistidas en disco
- uso de `fileDB` / `fileCollectionStore` como capa de almacenamiento

---

## 3. Estructura del proyecto

```text
tech_v2/
├── config.js
├── package.json
├── PWA-ARCHITECTURE.md
├── railway.json
├── DOCUMENTACION_APLICACION.md
├── backend/
│   ├── package.json
│   ├── server.js
│   ├── config/
│   │   ├── app.js
│   │   └── runtime.js
│   ├── controllers/
│   │   ├── asistenciaController.js
│   │   ├── authController.js
│   │   ├── backupController.js
│   │   ├── configController.js
│   │   ├── financeController.js
│   │   ├── inventarioController.js
│   │   ├── mensajeController.js
│   │   ├── reporteController.js
│   │   ├── servicioController.js
│   │   ├── tiendaController.js
│   │   └── userController.js
│   ├── data/
│   │   ├── asistencia.json
│   │   ├── config.json
│   │   ├── inventario.json
│   │   ├── mensajes.json
│   │   ├── servicios.json
│   │   ├── users.json
│   │   ├── stdiario.json
│   │   ├── tdiario.json
│   │   └── sessions/
│   ├── db/
│   │   └── fileDB.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── idempotency.js
│   ├── routes/
│   │   ├── api.js
│   │   ├── asistenciaRoutes.js
│   │   ├── authRoutes.js
│   │   ├── backupRoutes.js
│   │   ├── configRoutes.js
│   │   ├── inventarioRoutes.js
│   │   ├── mensajeRoutes.js
│   │   ├── reporteRoutes.js
│   │   ├── servicioRoutes.js
│   │   ├── tiendaRoutes.js
│   │   └── userRoutes.js
│   ├── services/
│   │   ├── asistenciaService.js
│   │   ├── authService.js
│   │   ├── configService.js
│   │   ├── inventarioService.js
│   │   ├── jsonStorage.js
│   │   ├── mensajeService.js
│   │   ├── reporteService.js
│   │   ├── servicioService.js
│   │   ├── tiendaCalculator.js
│   │   ├── tiendaReportService.js
│   │   ├── tiendaService.js
│   │   ├── userService.js
│   │   └── reportes/
│   ├── storage/
│   │   ├── diaryStorage.js
│   │   └── fileCollectionStore.js
│   ├── temp/
│   │   └── reportes/
│   ├── templates/
│   │   └── reporteTemplate.js
│   └── tests/
│       └── varios tests de backend
├── frontend/
│   ├── modules/
│   │   ├── admin-panel/
│   │   ├── authentication/
│   │   ├── registro-servicios/
│   │   ├── servicio-tecnico/
│   │   └── tienda/
│   ├── shared/
│   │   ├── js/
│   │   ├── manifest.json
│   │   ├── offline.html
│   │   ├── sw.js
│   │   └── icons/
│   └── ...
└── ...
```

---

## 4. Arquitectura funcional

### 4.1 Backend principal
El punto de entrada es `backend/server.js`.

Responsabilidades principales:

- iniciar Express
- configurar sesiones con `express-session`
- aplicar CORS
- proteger rutas con autenticación
- servir frontend estático por módulo
- exponer APIs REST bajo `/api`
- servir páginas HTML desde `frontend/modules`
- gestionar el lifecycle del servidor y shutdown seguro

También configura el comportamiento de producción, `trust proxy`, cookies, limit de payload y rutas públicas.

### 4.2 Frontend multi-módulo
El servidor sirve cada módulo con rutas tipo:

- `/login` → login
- `/admin` → panel administrativo
- `/registro` → módulo de registro de servicios
- `/servicio-tecnico` → panel técnico
- `/tienda` → módulo de tienda
- `/calculadora` → calculadora técnica

El frontend utiliza módulos separados con sus propios archivos JS y HTML para mantener la lógica por rol / área funcional.

### 4.3 Persistencia
El sistema usa una capa de almacenamiento basada en archivos:

- `backend/storage/fileCollectionStore.js`
- `backend/db/fileDB.js`

Cada colección se guarda como `nombre-coleccion.json` en `backend/data`. Se utilizan UUIDs para cada registro y escritura atómica con `.tmp` + `rename`.

Ejemplos:

- `users.json` → usuarios y roles
- `config.json` → parámetros globales del sistema
- `servicios.json` → servicios, gastos y utilidades
- `inventario.json` → inventario del taller
- `stdiario.json` y `tdiario.json` → datos diarios de servicios y tienda
- `sessions/` → sesiones autenticadas

---

## 5. Seguridad y autenticación

### 5.1 Roles
El sistema define dos roles principales:

- `ADMIN`
- `TECNICO`

La sesión del usuario se guarda en `req.session.user` y usa cookie `tt.sid`.

### 5.2 Middleware
auth.js define:

- `authMiddleware`: exige sesión válida
- `adminMiddleware`: exige rol `ADMIN`

Además, `backend/server.js` incluye:

- `requireAuth` para rutas HTML/APIs protegidas
- `requireAdmin` para administración

### 5.3 Login
El login se procesa en `authController.login`:

- recibe `usuario` y `password`
- valida contra `users.json`
- si coincide, guarda la sesión en Express Session
- responde con el usuario autenticado y `session: true`

### 5.4 CORS y cookies
El backend acepta orígenes permitidos y habilita `credentials: true`. Se usa `httpOnly`, `sameSite` y ajuste según entornos con proxy / HTTPS.

---

## 6. Módulos principales del sistema

## 6.1 Módulo de autenticación
Ubicación:
- `frontend/modules/authentication/`
- `backend/routes/authRoutes.js`

Funcionalidad:
- login del usuario
- verificación de sesión
- redirección según rol
- si el usuario es `ADMIN` se dirige al panel admin
- si es `TECNICO` se dirige al registro de servicios

Flujo principal:
1. `fetch /api/auth/check`
2. si hay sesión válida, redirigir
3. en submit, enviar usuario y contraseña a `/api/auth/login`
4. si responde OK, crear cookie de sesión y redirigir según rol

---

## 6.2 Panel administrativo
Ubicación:
- `frontend/modules/admin-panel/`

Funcionalidad:
- dashboard con métricas generales
- gestión de usuarios
- gestión de configuración global
- métricas de servicios, costos, gastos y utilidades
- integración con tienda para mostrar estado financiero del mes
- reportes y panel de administración

La lógica principal se encuentra en `frontend/modules/admin-panel/app.js`.

Funciones clave:
- `checkSession()`
- `loadMetrics()`
- `loadUsers()`
- `loadConfig()`
- `showSection()`
- `toggleSection()`

Este panel es el centro de control del negocio.

---

## 6.3 Registro de servicios
Ubicación:
- `frontend/modules/registro-servicios/`
- `backend/routes/servicioRoutes.js`
- `backend/controllers/servicioController.js`

Funcionalidad:
- registrar nuevos servicios
- registrar gastos
- ver listado por fecha
- calcular ingresos, costos, gastos y utilidad neta
- eliminación de registros
- avance mensual de la actividad

Tipo soportado:
- `servicio`
- `gasto`

Regla relevante:
- si es gasto, exige descripción y costo
- si es servicio, exige servicio, modelo, precio y costo

La utilidad se calcula como:

- servicio: `precio - costo`
- gasto: `-costo`

---

## 6.4 Módulo técnico / servicio técnico
Ubicación:
- `frontend/modules/servicio-tecnico/`

Estructura:
- `pages/dashboard.html`
- `pages/fill.html`
- `pages/table.html`
- `js/` → lógica de cálculo, exportación a Excel/PDF, etc.
- `calculadora/` → calculadora de pagos o utilidades

Funcionalidad:
- registrar y consultar servicios por técnico
- vista de detalle y tabla
- exportación de datos
- visualización de utilidades
- calculadora interna para operación del taller

Es el módulo principal para un técnico con seguimiento diario y de rendimiento.

---

## 6.5 Módulo tienda
Ubicación:
- `frontend/modules/tienda/`
- `backend/routes/tiendaRoutes.js`
- `backend/controllers/tiendaController.js`
- `backend/services/tiendaService.js`
- `backend/services/tiendaCalculator.js`
- `backend/services/tiendaReportService.js`

Funcionalidad:
- registrar movimientos diarios por tienda y banco
- calcular acumulado mensual
- manejar retiros de tienda y banco
- generar resumen del mes
- exportar PDF por periodo
- recalcular métricas del mes

Conceptos clave:
- `bancoDepositado`
- `retiroBanco`
- `retiroTienda`
- `acumuladoTienda`
- `saldoBanco`
- `saldoTienda`

El sistema no persiste solo el resultado final; guarda el día original y luego recalcula el estado financiero del mes en base a ese historial.

---

## 6.6 Inventario
Ubicación:
- `backend/routes/inventarioRoutes.js`
- `backend/controllers/inventarioController.js`
- `backend/services/inventarioService.js`

Funcionalidad:
- listar productos o artículos
- crear item
- editar item
- eliminar item

Los registros se guardan en `backend/data/inventario.json`.

---

## 6.7 Configuración global
Ubicación:
- `backend/routes/configRoutes.js`
- `backend/controllers/configController.js`
- `backend/services/configService.js`

Funcionalidad:
- obtener configuración del sistema
- actualizar parámetros globales como:
  - `vh`
  - `cf`
  - `margen`
  - `riesgo`
  - `garantia`
  - `glassTheme`

Estos datos se guardan en `backend/data/config.json`.

---

## 6.8 Usuarios y administración
Ubicación:
- `backend/routes/userRoutes.js`
- `backend/controllers/userController.js`
- `backend/services/userService.js`

Funcionalidad:
- listar usuarios
- crear usuarios
- editar usuarios
- eliminar usuarios
- evitar que el último administrador se elimine
- evitar duplicidad de `usuario`

La base se lleva en `backend/data/users.json`.

---

## 6.9 Reportes
Ubicación:
- `backend/routes/reporteRoutes.js`
- `backend/controllers/reporteController.js`
- `backend/services/reporteService.js`

Funcionalidad:
- generar reporte diario en JSON
- generar reporte imagen JPG

Se soporta la exportación según técnico y fecha.

---

## 6.10 Backup y restauración
Ubicación:
- `backend/routes/backupRoutes.js`
- `backend/controllers/backupController.js`

Funcionalidad:
- exportar una copia completa de todos los JSON de la aplicación
- importar backup restaurando colecciones válidas
- normalización de nombres de colección por alias

Es una estrategia simple de backup manual basado en archivos JSON.

---

## 7. APIs principales

### 7.1 Autenticación
- `POST /api/auth/login` → iniciar sesión
- `POST /api/auth/logout` → cerrar sesión
- `GET /api/auth/check` → verificar sesión activa

### 7.2 Usuarios
- `GET /api/users` → listar usuarios (ADMIN)
- `POST /api/users` → crear usuario (ADMIN)
- `PUT /api/users/:id` → actualizar usuario (ADMIN)
- `DELETE /api/users/:id` → borrar usuario (ADMIN)
- `GET /api/users/admin-info` → información del admin

### 7.3 Servicios
- `GET /api/servicios` → listar servicios por fecha
- `GET /api/servicios/metrics` → métricas agrupadas (ADMIN)
- `POST /api/servicios` → crear servicio o gasto
- `PUT /api/servicios/:id` → editar servicio
- `DELETE /api/servicios/:id` → eliminar servicio

### 7.4 Configuración
- `GET /api/config` → obtener configuración global
- `PUT /api/config` → actualizar configuración (ADMIN)

### 7.5 Inventario
- `GET /api/inventario` → listar
- `POST /api/inventario` → crear
- `PUT /api/inventario/:id` → actualizar
- `DELETE /api/inventario/:id` → eliminar

### 7.6 Reportes
- `GET /api/reportes/diario` → reporte JSON diario
- `GET /api/reportes/imagen` → reporte JPG

### 7.7 Backup
- `GET /api/backup/export` → exportar backup
- `POST /api/backup/import` → restaurar backup

### 7.8 Tienda
- `GET /api/tienda/month/:year/:month` → resumen del mes
- `POST /api/tienda/day/:year/:month` → guardar / actualizar día
- `DELETE /api/tienda/day/:year/:month/:day` → borrar día
- `POST /api/tienda/month/:year/:month/recalculate` → recalcular
- `GET /api/tienda/pdf/:year/:month` → PDF del mes

### 7.9 Asistencia / mensajes
En el código existe soporte para estas áreas, pero no están montadas en `backend/server.js` de forma visible en el arranque principal. Se detectan archivos y routes dedicados para:

- asistencia
- mensajes

Esto indica que la app incluye módulos/funciones parcialmente implementadas o en estado de integración.

---

## 8. Flujo de datos principal

### 8.1 Login
`frontend/modules/authentication/app.js` → `POST /api/auth/login` → valida credenciales → crear sesión → redireccionar por rol.

### 8.2 Registro de servicio
`registro-servicios/app.js` → `window.DataService.get('/servicios?...')` → backend `servicioController` → `servicioService` → `fileDB` → `servicios.json`.

### 8.3 Panel administrativo
`admin-panel/app.js` → llama a:
- `/api/servicios/metrics`
- `/api/users`
- `/api/tienda/month/...`

Luego renderiza tarjetas de KPI para ingresos, costos, gastos y utilidad neta.

### 8.4 Tienda
`tiendaController` → `tiendaService` → `calcularEstadoFinanciero` → resumen por mes basado en días guardados en `tdiario.json`.

---

## 9. PWA y offline-first

La aplicación incluye un diseño PWA siguiendo la estrategia descrita en `PWA-ARCHITECTURE.md`.

### 9.1 Características
- service worker
- shell cache
- IndexedDB para almacenamiento local
- cola de operaciones pendientes cuando no hay conexión
- reintento automático cuando vuelve la conexión
- prioridad a la sesión validada en el navegador

### 9.2 Capa de datos
`frontend/shared/js/data/data-service.js` implementa:

- `get()` con fallback a caché local
- `create()`, `update()`, `delete()` con cola offline
- sincronización de operaciones pendientes en `online`
- `X-Operation-Id` para idempotencia

### 9.3 Seguridad con offline
La sesión real sigue siendo la cookie httpOnly. El framework local almacena solo meta información de sesión y no guarda credenciales sensibles.

---

## 10. Configuración del entorno

La configuración está en `config.js` y `backend/config/app.js`.

Parámetros clave:
- app name: `Taller Tech`
- timezone: `America/Lima`
- moneda: `PEN` / `S/.`
- rutas por módulo
- cookie session: `tt.sid`
- puerto: `3000`

Además, existe una validación de runtime para asegurar folders críticos:

- `backend/data`
- `backend/data/sessions`
- `backend/temp/reportes`
- `backend/public/reports`

---

## 11. Observaciones técnicas relevantes

### 11.1 Base de datos file-based
El sistema no usa MongoDB, MySQL ni PostgreSQL; guarda los datos en JSON. Esto facilita despliegue simple y portabilidad, pero limita escalabilidad y concurrencia.

### 11.2 Sesiones persistidas
Las sesiones de usuario se guardan en `backend/data/sessions`, con `session-file-store`.

### 11.3 Roles y permisos
Los roles están definidos y bloqueados por middleware. Los cambios no autorizados se responden con `401` o `403`.

### 11.4 Gaps funcionales identificados
Durante el escaneo se detectaron varios puntos importantes:

- existen rutas de asistencia y mensajes en el backend, pero no se montan explícitamente en `backend/server.js`
- la app tiene una estrategia PWA muy avanzada, pero aún conserva cierto comportamiento online-only para partes sensibles como reportes y backups
- la lógica está muy fragmentada en módulos front-end, adecuada para el proyecto actual pero más costosa de escalar

---

## 12. Conclusión

La aplicación es un sistema de gestión integral para un taller técnico con enfoque financiero y operativo. Combina:

- administración de usuarios y configuración
- registro de servicios y gastos
- control económico por técnico
- gestión de tienda
- reportes y backup
- soporte PWA offline

La fortaleza principal es que funciona como una solución compacta, de despliegue sencillo y completamente integrada dentro de un mismo monorepo, con un backend ligero y un frontend modular.

La principal limitación es la persistencia en JSON y la modularidad no siempre completamente conectada entre componentes; esto deja margen para refactorización, validación de rutas y ampliación del sistema a mayores volúmenes de datos.

---

## 13. Archivos clave para consultar

- `backend/server.js` — punto de entrada de la aplicación
- `backend/routes/*.js` — APIs públicas del sistema
- `backend/controllers/*.js` — lógica HTTP y validaciones
- `backend/services/*.js` — lógica de negocio y persistencia
- `backend/storage/fileCollectionStore.js` — sistema de almacenamiento
- `frontend/modules/*/app.js` — interacciones del cliente
- `PWA-ARCHITECTURE.md` — documentación técnica de la capa offline/PWA
