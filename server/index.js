'use strict';

// ===============================
// DEPENDENCIAS
// ===============================
require("dotenv").config();
console.log("📧 MAIL_USER:", process.env.MAIL_USER);
console.log("📧 MAIL_PASS existe:", !!process.env.MAIL_PASS);
console.log("🗄️ DATABASE_URL existe:", !!process.env.DATABASE_URL);

const express = require('express');
const httpServer = require("http");
const { Server } = require("socket.io");
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const multer = require("multer");
const path = require("path");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

// ===============================
// APP + HTTP + SOCKET
// ===============================
const app = express();
app.use(express.json());

const http = httpServer.createServer(app);
const io = new Server(http, {
  cors: { origin: "*" }
});

io.on("connection", (socket) => {
  console.log("🟢 Usuario conectado:", socket.id);
});

// ===============================
// API ROUTER + CORS
// ===============================
const api = express.Router();

api.use(require("cors")({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

api.use((req, res, next) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

api.use((err, req, res, next) => {
  if (err && err.message && err.message.includes("Formato no permitido")) {
    return res.status(400).json({ message: err.message });
  }
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "Archivo demasiado grande" });
  }
  next(err);
});


app.use("/api", api);

// ===============================
// SERVIR UPLOADS
// ===============================
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ===============================
// SERVER
// ===============================
const PORT = process.env.PORT || 3002;
http.listen(PORT, () => console.log("✅ Servidor corriendo en puerto", PORT));

// ===============================
// POSTGRES / NEON POOL
// ===============================
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Test de conexión
(async () => {
  try {
    const r = await db.query("SELECT NOW() as now");
    console.log("✅ PostgreSQL NEON conectado:", r.rows[0].now);
  } catch (err) {
    console.error("❌ Error conectando a PostgreSQL:", err);
  }
})();

// ===============================
// NODEMAILER
// ===============================
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS
  }
});

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// MULTER – IMÁGENES
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

// ✅ PDF (para /po)
const uploadPDF = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") return cb(null, true);
    return cb(new Error("Formato no permitido. Solo PDF"), false);
  },
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB
});

// ✅ Imágenes (para /progreso)
const uploadImages = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    return cb(new Error("Formato no permitido. Solo PNG, JPG, JPEG, WEBP"), false);
  },
  limits: { files: 10, fileSize: 10 * 1024 * 1024 }
});

// HELPERS
function generarPassword(longitud = 10) {
  const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let password = '';
  for (let i = 0; i < longitud; i++) {
    password += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
  }
  return password;
}

function nowMysqlLike() {
  // Para logs / mails
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

// NOTIFICACIONES + EMAIL + SOCKET (POSTGRES)
async function crearNotificacionYEnviarCorreos(
  tipo,
  mensajeBase,
  folio,
  empresa,
  idUsuarioAutor = null,
  fotos = [],
  idProgreso = null
) {
  try {
    // 1) Autor (opcional)
    let autor = null;
    if (idUsuarioAutor) {
      const rAutor = await db.query(
        `SELECT nombre, correo FROM usuario WHERE id_usuario = $1`,
        [idUsuarioAutor]
      );
      autor = rAutor.rows[0] || null;
    }

    const nombreAutor = autor?.nombre || null;
    const correoAutor = autor?.correo || null;

    const mensajeFinal = nombreAutor
      ? `Nota registrada por ${nombreAutor}.\nDetalle: ${mensajeBase}`
      : mensajeBase;

    // 2) Guardar notificación
    await db.query(
      `INSERT INTO notificaciones (folio, tipo, mensaje, empresa, id_progreso)
       VALUES ($1, $2, $3, $4, $5)`,
      [folio, tipo, mensajeFinal, empresa, idProgreso]
    );

    // 3) Socket (a todos)
    io.emit("nueva_notificacion", {
      folio,
      tipo,
      mensaje: mensajeFinal,
      empresa,
      fecha: nowMysqlLike(),
      id_progreso: idProgreso
    });

    // 4) Correos internos
    const rInternos = await db.query(
      `SELECT correo FROM usuario
       WHERE rol_usuario = 'Interno' AND estado = 'Activo'`
    );

    // 5) Correos clientes por empresa
    const rClientes = await db.query(
      `SELECT correo FROM usuario
       WHERE lower(empresa) = lower($1)
         AND rol_usuario = 'Cliente'
         AND estado = 'Activo'`,
      [empresa]
    );

    let correos = [
      ...rInternos.rows.map(u => u.correo),
      ...rClientes.rows.map(u => u.correo),
    ];

    if (correoAutor) correos.push(correoAutor);
    correos = [...new Set(correos)].filter(Boolean);

    if (correos.length === 0) return;

    const cidBase = Date.now();
    console.log("📧 Fotos a enviar por correo:", fotos);

    const mailOptions = {
      from: `"WILL IT SOLUTIONS" <${process.env.MAIL_USER}>`,
      to: correos,
      subject: `Notificación del sistema – Folio ${folio}`,
      html: `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial; padding: 20px; color: #333;">
            <h2 style="color: hsl(219, 57%, 51%);">Notificación del Sistema</h2>

            <p>Se ha registrado una nueva actualización en la orden de servicio:</p>

            <div style="
              background: #f4f4f4;
              padding: 15px;
              border-left: 4px solid hsl(219, 61%, 65%);
              margin: 15px 0;
              border-radius: 6px;
            ">
              <p><strong>Registrado por:</strong> ${nombreAutor || "Sistema"}</p>
              <p><strong>Nota:</strong> ${mensajeBase}</p>
              <p><strong>Folio:</strong> ${folio}</p>
              <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>

              ${fotos.length > 0 ? `
                <p><strong>Evidencia:</strong></p>
                <div>
                  ${fotos.map((_, i) => `
                    <img
                      src="cid:img-${cidBase}-${i}"
                      style="
                        width:120px;
                        margin:6px;
                        border-radius:6px;
                        display:inline-block;
                        border:1px solid #ddd;
                      "
                    />
                  `).join("")}
                </div>
              ` : ""}
            </div>

            <p>
              Si necesita más información, estamos a su disposición.<br/>
              <strong>Will iT Solutions</strong>
            </p>
          </body>
        </html>
      `,
      attachments: fotos.map((f, i) => ({
        filename: f,
        path: path.join(__dirname, "uploads", f),
        cid: `img-${cidBase}-${i}`
      }))
    };

    console.log("📧 Enviando correo a:", correos);

    await transporter.sendMail(mailOptions);
    console.log("✅ Correo enviado");
  } catch (err) {
    console.error("❌ Error en crearNotificacionYEnviarCorreos:", err);
    throw err;
  }
}

// ROUTES

// Root
api.get('/', (req, res) => res.send('Servidor funcionando correctamente'));

// REGISTER
api.post('/register', async (req, res) => {
  try {
    const setNombre = req.body.Nombre?.trim();
    const setEmail = req.body.Email?.trim().toLowerCase();
    const setTelefono = req.body.Telefono?.trim();
    const setEmpresa = req.body.Empresa?.trim();

    console.log("🧩 Datos recibidos en /register:", req.body);

    if (!setNombre || !setEmail || !setTelefono || !setEmpresa) {
      return res.status(400).send({ message: 'Campos obligatorios' });
    }

    const randomPassword = generarPassword();
    console.log(`Contraseña generada: ${randomPassword}`);

    let setRol = 'Cliente';
    if (setEmail.endsWith('@willit.mx')) setRol = 'Interno';

    const setEstado = 'Activo';
    const saltRounds = 10;

    // Validar correo
    const check = await db.query(
      `SELECT 1 FROM usuario WHERE correo = $1 LIMIT 1`,
      [setEmail]
    );

    if (check.rows.length > 0) {
      return res.status(400).send({ message: 'El correo ya está registrado' });
    }

    const hashedPassword = await bcrypt.hash(randomPassword, saltRounds);

    await db.query(
      `INSERT INTO usuario (nombre, correo, contrasena, telefono, empresa, rol_usuario, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [setNombre, setEmail, hashedPassword, setTelefono, setEmpresa, setRol, setEstado]
    );

    console.log(`✅ Usuario ${setNombre} registrado como ${setRol}`);

    // Correo bienvenida (no bloqueante)
    transporter.sendMail({
      from: `"WILL IT SOLUTIONS" <${process.env.MAIL_USER}>`,
      to: setEmail,
      subject: `¡Bienvenido(a) a APP WILLIT, ${setNombre}!`,
      html: `
        <h2>Hola ${setNombre},</h2>
        <p>¡Gracias por registrarte en <strong>APP WILLIT</strong>!</p>
        <p>Tu registro fue exitoso y nos alegra tenerte con nosotros.</p>
        <p>A continuación te compartimos tus credenciales de acceso:</p>
        <div style="background-color:#f4f4f4; padding:10px; border-radius:8px; width:fit-content;">
          <p><b>Contraseña:</b> ${randomPassword}</p>
        </div>
        <p>Por seguridad, te recomendamos cambiar tu contraseña una vez inicies sesión.</p>
        <br>
        <p>Atentamente,<br><b>Equipo Will iT Solutions</b></p>
      `
    }).catch((e) => console.warn("⚠️ Error al enviar correo (no bloqueante):", e.message));

    return res.status(200).send({ message: 'Usuario agregado exitosamente', rol: setRol });
  } catch (err) {
    console.error("❌ Error /register:", err);
    return res.status(500).send({ message: "Error al registrar usuario" });
  }
});

// LOGIN
api.post('/login', async (req, res) => {
  try {
    const setLoginEmail = req.body.LoginEmail?.trim().toLowerCase();
    const setLoginPassword = req.body.LoginPassword?.trim();

    console.log("Login intento:", setLoginEmail);

    if (!setLoginEmail || !setLoginPassword) {
      return res.status(400).send({ message: 'Completa todos los campos' });
    }

    const r = await db.query(
      `SELECT * FROM usuario WHERE correo = $1 LIMIT 1`,
      [setLoginEmail]
    );

    if (r.rows.length === 0) {
      return res.status(401).send({ message: 'Datos ingresados incorrectos' });
    }

    const user = r.rows[0];

    if (user.estado === 'Inactivo') {
      return res.status(403).send({ message: 'Tu cuenta está inactiva. Contacta al administrador.' });
    }

    if (!user.contrasena) {
      console.error(`ERROR: Usuario (${user.correo}) pero contrasena es nula.`);
      return res.status(500).send({ message: 'Error de servidor: La contraseña no está establecida correctamente.' });
    }

    const isMatch = await bcrypt.compare(setLoginPassword, (user.contrasena || '').trim());
    if (!isMatch) {
      return res.status(401).send({ message: 'Datos ingresados incorrectos' });
    }

    // Quitar hash
    delete user.contrasena;

    const redirectPath = user.rol_usuario === 'Interno' ? '/dashboard' : '/dashclient';
    return res.status(200).send({ success: true, user, redirect: redirectPath });
  } catch (err) {
    console.error("❌ Error /login:", err);
    return res.status(500).send({ error: 'Error en el servidor.' });
  }
});

// CAMBIAR CONTRASEÑA
api.post('/password', async (req, res) => {
  try {
    const { Email, NewPassword } = req.body;

    if (!Email || !NewPassword) {
      return res.status(400).send({ message: 'Faltan datos' });
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(NewPassword, saltRounds);

    const r = await db.query(
      `UPDATE usuario SET contrasena = $1 WHERE correo = $2`,
      [hashedPassword, Email.trim().toLowerCase()]
    );

    if (r.rowCount === 0) {
      return res.status(404).send({ message: 'Usuario no encontrado' });
    }

    res.send({ message: 'Contraseña actualizada exitosamente' });
  } catch (err) {
    console.error("❌ Error /password:", err);
    return res.status(500).send({ error: 'Error al actualizar la contraseña' });
  }
});

// PERFIL
api.get('/perfil/:correo', async (req, res) => {
  try {
    const correo = req.params.correo;

    const rUser = await db.query(
      `SELECT nombre, correo, empresa, telefono
       FROM usuario
       WHERE correo = $1`,
      [correo]
    );

    if (rUser.rows.length === 0) {
      return res.status(404).send({ message: 'Usuario no encontrado' });
    }

    const usuario = rUser.rows[0];

    const rOrdenes = await db.query(
      `SELECT COUNT(*)::int AS totalordenes
       FROM ordenes_produccion
       WHERE empresa = $1`,
      [usuario.empresa]
    );

    const totalOrdenes = rOrdenes.rows[0]?.totalordenes ?? 0;

    res.json({ ...usuario, totalOrdenes });
  } catch (err) {
    console.error("❌ Error /perfil:", err);
    res.status(500).send({ error: 'Error al obtener usuario' });
  }
});

// LISTA USUARIOS
api.get('/usuarios/:correo', async (req, res) => {
  try {
    const correo = req.params.correo;

    const r = await db.query(
      `SELECT id_usuario, nombre, correo, empresa, telefono, estado
       FROM usuario
       WHERE correo <> $1
       ORDER BY nombre ASC`,
      [correo]
    );

    res.json(r.rows);
  } catch (err) {
    console.error("❌ Error /usuarios:", err);
    res.status(500).send({ error: 'Error al obtener usuarios' });
  }
});

// ACTUALIZAR USUARIO
api.put("/usuarios/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { Nombre, Correo, Telefono, Empresa } = req.body;

    if (!Nombre || !Correo || !Telefono || !Empresa) {
      return res.status(400).send({ message: "Faltan campos obligatorios" });
    }

    const r = await db.query(
      `UPDATE usuario
       SET nombre = $1, correo = $2, telefono = $3, empresa = $4
       WHERE id_usuario = $5`,
      [Nombre, Correo.trim().toLowerCase(), Telefono, Empresa, id]
    );

    if (r.rowCount === 0) {
      return res.status(404).send({ message: "Usuario no encontrado" });
    }

    res.send({ message: "Usuario actualizado correctamente" });
  } catch (err) {
    console.error("❌ Error actualizar usuario:", err);
    res.status(500).send({ message: "Error al actualizar usuario" });
  }
});

// DESACTIVAR USUARIO
api.put("/usuarios/inactivar/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.query(`UPDATE usuario SET estado='Inactivo' WHERE id_usuario = $1`, [id]);
    res.send({ message: "Usuario desactivado correctamente" });
  } catch (err) {
    console.error("❌ Error desactivar usuario:", err);
    res.status(500).send({ message: "Error al desactivar usuario" });
  }
});

// CREAR ORDEN
api.post("/po", uploadPDF.single("archivoPO"), async (req, res) => {
  try {
    const { folioOS, folioPO, folioCot, empresa, descripcion, fecha } = req.body;
    const archivoPO = req.file ? req.file.filename : null;

    if (!folioOS || !folioCot || !empresa || !descripcion || !fecha) {
      return res.status(400).send({ message: "Campos obligatorios" });
    }

    const values = [
      folioOS,
      folioPO || "",
      folioCot,
      empresa,
      descripcion,
      fecha,
      archivoPO || "",
      "Activo"
    ];

    const r = await db.query(
      `INSERT INTO ordenes_produccion
       (folio_orden, folio_po, folio_cot, empresa, descripcion, fecha_creacion, archivo_po, estatus)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING folio_orden`,
      values
    );

    // Notificación automática
    await crearNotificacionYEnviarCorreos(
      "nueva",
      `Nueva orden de servicio registrada para la empresa ${empresa}.`,
      folioOS,
      empresa,
      null
    );

    res.send({ message: "Orden creada exitosamente", folio: r.rows[0].folio_orden });
  } catch (err) {
    console.error("❌ Error al guardar OS:", err);
    res.status(500).send({ message: "Error al guardar orden" });
  }
});

// OBTENER ÓRDENES (lista)
api.get("/po", async (req, res) => {
  try {
    const r = await db.query(`
      SELECT
        folio_orden,
        folio_po,
        folio_cot,
        empresa,
        descripcion,
        to_char(fecha_creacion, 'YYYY-MM-DD') AS fecha,
        to_char(fecha_entrega, 'YYYY-MM-DD') AS fecha_entrega,
        archivo_po,
        estatus
      FROM ordenes_produccion
      ORDER BY folio_orden DESC
    `);

    res.json(r.rows);
  } catch (err) {
    console.error("❌ Error al obtener órdenes:", err);
    res.status(500).send({ message: "Error al obtener órdenes" });
  }
});

// DETALLE DE ORDEN
api.get("/po/:folio", async (req, res) => {
  try {
    const r = await db.query(
      `SELECT
         folio_orden,
         folio_po,
         folio_cot,
         empresa,
         descripcion,
         fecha_creacion AS fecha,
         archivo_po,
         estatus,
         fecha_entrega
       FROM ordenes_produccion
       WHERE folio_orden = $1`,
      [req.params.folio]
    );

    if (r.rows.length === 0) return res.status(404).send({ message: "Orden no encontrada" });
    res.json(r.rows[0]);
  } catch (err) {
    console.error("❌ Error al obtener orden:", err);
    res.status(500).send({ message: "Error al obtener orden" });
  }
});

// EDITAR ORDEN
api.put("/po/:folio", uploadPDF.single("archivoPO"), async (req, res) => {
  try {
    console.log("⚠️ PUT /po ejecutado. Body:", req.body);

    const {
      folioOS,
      folioPO,
      folioCot,
      empresa,
      descripcion,
      fecha,
      archivoActual,
      estatus,
      fechaEntrega,
      actualizarEstatus
    } = req.body;

    const fields = [];
    const values = [];
    let idx = 1;

    if (folioOS) { fields.push(`folio_orden = $${idx++}`); values.push(folioOS); }
    if (folioPO !== undefined) { fields.push(`folio_po = $${idx++}`); values.push(folioPO); }
    if (folioCot !== undefined) { fields.push(`folio_cot = $${idx++}`); values.push(folioCot); }
    if (empresa) { fields.push(`empresa = $${idx++}`); values.push(empresa); }
    if (descripcion) { fields.push(`descripcion = $${idx++}`); values.push(descripcion); }

    if (fecha) {
      // acepta "YYYY-MM-DD" o "YYYY-MM-DDTHH..."
      const f = fecha.includes("T") ? fecha.split("T")[0] : fecha;
      fields.push(`fecha_creacion = $${idx++}`);
      values.push(`${f} 00:00:00`);
    }

    if (fechaEntrega) {
      const fe = fechaEntrega.includes("T") ? fechaEntrega.split("T")[0] : fechaEntrega;
      fields.push(`fecha_entrega = $${idx++}`);
      values.push(`${fe} 00:00:00`);
    }

    const archivoPO = req.file ? req.file.filename : archivoActual;
    if (archivoPO !== undefined) {
      fields.push(`archivo_po = $${idx++}`);
      values.push(archivoPO);
    }

    if (estatus && (actualizarEstatus === true || actualizarEstatus === "true")) {
      const cleanStatus = String(estatus).trim();
      fields.push(`estatus = $${idx++}`);
      values.push(cleanStatus);

      // Si pasa a Entregado y NO te mandaron fechaEntrega, pon NOW()
      if (!fechaEntrega && cleanStatus === "Entregado") {
        fields.push(`fecha_entrega = NOW()`);
      }
    }

    if (fields.length === 0) {
      return res.status(400).send({ message: "No hay campos para actualizar" });
    }

    values.push(req.params.folio);

    const sql = `
      UPDATE ordenes_produccion
      SET ${fields.join(", ")}
      WHERE folio_orden = $${idx}
    `;

    await db.query(sql, values);
    res.send({ message: "Orden actualizada correctamente" });
  } catch (err) {
    console.error("❌ Error al editar orden:", err);
    res.status(500).send({ message: "Error al editar orden" });
  }
});

// ELIMINAR ORDEN
api.delete("/po/:folio", async (req, res) => {
  try {
    const folio = req.params.folio;

    const r = await db.query(
      `SELECT folio_orden, empresa, descripcion
       FROM ordenes_produccion
       WHERE folio_orden = $1`,
      [folio]
    );

    if (r.rows.length === 0) {
      return res.status(404).send({ message: "Orden no encontrada" });
    }

    const orden = r.rows[0];

    await db.query(`DELETE FROM ordenes_produccion WHERE folio_orden = $1`, [folio]);

    crearNotificacionYEnviarCorreos(
      "eliminacion",
      `La orden de servicio fue eliminada.\nDescripción: ${orden.descripcion}`,
      orden.folio_orden,
      orden.empresa,
      null,
      [],
      null
    );

    res.send({ message: "Orden eliminada y notificada correctamente" });
  } catch (err) {
    console.error("❌ Error al eliminar orden:", err);
    res.status(500).send({ message: "Error al eliminar orden" });
  }
});

// GUARDAR NOTA NUEVA
api.post("/progreso", uploadImages.array("fotos", 10), async (req, res) => {
  try {
    const folio = req.body.folio?.trim();
    const etapa = req.body.etapa?.trim().toLowerCase();
    const id_usuario = Number(req.body.id_usuario);
    const descripcion = req.body.descripcion;
    const fotos = req.files || [];

    if (!folio || !etapa || !id_usuario || !descripcion) {
      return res.status(400).send({ message: "Datos incompletos" });
    }

    const etapaToEstatus = {
      pendiente: "Pendiente",
      material: "Operaciones",
      cita: "Operaciones",
      trabajo: "Operaciones",
      memoria: "Administrativo",
      factura: "Administrativo",
      contrarecibo: "Administrativo",
      finalizado: "Entregado"
    };

    const etapasSinEstatus = ["adicional"];
    const nuevoEstatus = etapaToEstatus[etapa];

    // Insert progreso + RETURNING id
    const rProg = await db.query(
      `INSERT INTO progreso_orden (folio_orden, etapa, id_usuario, descripcion)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [folio, etapa, id_usuario, descripcion]
    );

    const progresoId = rProg.rows[0].id;

    // Guardar fotos
    if (fotos.length > 0) {
      const inserts = fotos.map((f) =>
        db.query(
          `INSERT INTO progreso_adjuntos (id_progreso, archivo) VALUES ($1, $2)`,
          [progresoId, f.filename]
        )
      );
      await Promise.allSettled(inserts);
    }

    // Obtener empresa
    const rEmp = await db.query(
      `SELECT empresa FROM ordenes_produccion WHERE folio_orden = $1`,
      [folio]
    );

    if (rEmp.rows.length === 0) {
      return res.send({ message: "Nota agregada (sin notificación de empresa)" });
    }

    const empresa = rEmp.rows[0].empresa;

    // Notificación por nota
    await crearNotificacionYEnviarCorreos(
      "nota",
      descripcion,
      folio,
      empresa,
      id_usuario,
      fotos.map(f => f.filename),
      progresoId
    ).catch((e) => {
      console.warn("⚠️ Falló notificación/correo (no bloqueante):", e.message);
    });

    // Si no cambia estatus
    if (!nuevoEstatus || etapasSinEstatus.includes(etapa)) {
      return res.send({ message: "Nota agregada", estatus: null });
    }

    // Actualizar estatus + fecha_entrega si entregado
    if (nuevoEstatus === "Entregado") {
      await db.query(
        `UPDATE ordenes_produccion
         SET estatus = $1, fecha_entrega = NOW()
         WHERE folio_orden = $2`,
        [nuevoEstatus, folio]
      );
    } else {
      await db.query(
        `UPDATE ordenes_produccion
         SET estatus = $1
         WHERE folio_orden = $2`,
        [nuevoEstatus, folio]
      );
    }

    res.send({ message: "Nota y estatus actualizados", estatus: nuevoEstatus });
  } catch (err) {
    console.error("❌ Error guardando progreso:", err);
    return res.status(500).json({
      message: "Error al guardar progreso",
      pg: {
        code: err.code,       // ej: 23505, 23503
        detail: err.detail,   // detalle Postgres
        constraint: err.constraint,
        table: err.table
      }
    });
  }
});

// OBTENER NOTAS FOLIO
api.get("/progreso/:folio", async (req, res) => {
  try {
    const sql = `
      SELECT
        p.id,
        p.folio_orden,
        p.etapa,
        u.nombre AS usuario,
        p.descripcion,
        to_char(p.fecha, 'YYYY-MM-DD HH24:MI') AS fecha
      FROM progreso_orden p
      JOIN usuario u ON p.id_usuario = u.id_usuario
      WHERE p.folio_orden = $1
      ORDER BY p.fecha DESC
    `;

    const r = await db.query(sql, [req.params.folio]);
    res.json(r.rows);
  } catch (err) {
    console.error("❌ Error obteniendo progreso:", err);
    res.status(500).send({ message: "Error al obtener progreso" });
  }
});

// EDITAR NOTA DE PROGRESO
api.put("/progreso/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { descripcion } = req.body;

    if (!descripcion || !descripcion.trim()) {
      return res.status(400).send({ message: "Descripción requerida" });
    }

    const r = await db.query(
      `UPDATE progreso_orden SET descripcion = $1 WHERE id = $2`,
      [descripcion.trim(), id]
    );

    if (r.rowCount === 0) {
      return res.status(404).send({ message: "Nota no encontrada" });
    }

    res.send({ message: "Nota actualizada correctamente" });
  } catch (err) {
    console.error("❌ Error actualizando nota:", err);
    res.status(500).send({ message: "Error al actualizar nota" });
  }
});

// NOTIFICACIONES (global)
api.get("/notificaciones", async (req, res) => {
  try {
    const r = await db.query(`
      SELECT
        id,
        folio,
        tipo,
        empresa,
        mensaje,
        leida,
        to_char(fecha, 'YYYY-MM-DD HH24:MI') AS fecha
      FROM notificaciones
      ORDER BY fecha DESC
    `);

    const fixed = r.rows.map(n => ({
      ...n,
      mensaje: String(n.mensaje || "").replace(/\\n/g, "\n")
    }));

    res.json(fixed);
  } catch (err) {
    console.error("❌ Error al obtener notificaciones:", err);
    res.status(500).send({ message: "Error al obtener notificaciones" });
  }
});

// MARCAR NOTIFICACIONES COMO LEÍDAS (POR USUARIO) - BULK
api.post("/notificaciones/marcar-leidas-usuario", async (req, res) => {
  try {
    const { id_usuario, ids_notificaciones } = req.body;

    if (!id_usuario || !Array.isArray(ids_notificaciones)) {
      return res.status(400).send({ message: "Datos inválidos" });
    }

    if (ids_notificaciones.length === 0) {
      return res.send({ message: "Sin ids para marcar" });
    }

    // Requiere UNIQUE (id_notificacion, id_usuario)
    // INSERT ... VALUES (...), (...) ON CONFLICT DO NOTHING
    const values = [];
    const placeholders = ids_notificaciones.map((idNotif, i) => {
      const a = i * 2 + 1;
      const b = i * 2 + 2;
      values.push(idNotif, id_usuario);
      return `($${a}, $${b})`;
    }).join(",");

    const sql = `
      INSERT INTO notificaciones_leidas (id_notificacion, id_usuario)
      VALUES ${placeholders}
      ON CONFLICT (id_notificacion, id_usuario) DO NOTHING
    `;

    await db.query(sql, values);

    res.send({ message: "Notificaciones marcadas como leídas para el usuario" });
  } catch (err) {
    console.error("❌ Error guardando notificaciones leídas:", err);
    res.status(500).send({ message: "Error al guardar notificaciones leídas" });
  }
});

// OBTENER NOTIFICACIONES POR USUARIO
api.get("/notificaciones/:id_usuario", async (req, res) => {
  try {
    const id_usuario = Number(req.params.id_usuario);

    if (!id_usuario || isNaN(id_usuario)) {
      return res.status(400).send({ message: "ID de usuario inválido" });
    }

    const rUser = await db.query(
      `SELECT empresa, rol_usuario FROM usuario WHERE id_usuario = $1`,
      [id_usuario]
    );

    if (rUser.rows.length === 0) {
      return res.status(500).send({ message: "Error usuario" });
    }

    const { empresa, rol_usuario } = rUser.rows[0];

    let sql = `
      SELECT
        n.id,
        n.id_progreso,
        n.folio,
        n.tipo,
        n.empresa,
        n.mensaje,
        to_char(n.fecha, 'YYYY-MM-DD HH24:MI') AS fecha,
        CASE WHEN nl.id_usuario IS NULL THEN 0 ELSE 1 END AS leida,
        pa.archivo
      FROM notificaciones n
      LEFT JOIN notificaciones_leidas nl
        ON n.id = nl.id_notificacion AND nl.id_usuario = $1
      LEFT JOIN progreso_adjuntos pa
        ON pa.id_progreso = n.id_progreso
    `;

    const params = [id_usuario];

    if (rol_usuario === "Cliente") {
      sql += ` WHERE n.empresa = $2 `;
      params.push(empresa);
    }

    sql += ` ORDER BY n.fecha DESC, n.id DESC`;

    const r = await db.query(sql, params);

    const map = {};
    for (const row of r.rows) {
      if (!map[row.id]) {
        map[row.id] = {
          id: row.id,
          id_progreso: row.id_progreso,
          folio: row.folio,
          tipo: row.tipo,
          empresa: row.empresa,
          mensaje: String(row.mensaje || "").replace(/\\n/g, "\n"),
          fecha: row.fecha,
          leida: row.leida,
          adjuntos: [],
        };
      }
      if (row.archivo && !map[row.id].adjuntos.includes(row.archivo)) {
        map[row.id].adjuntos.push(row.archivo);
      }
    }

    res.json(Object.values(map));
  } catch (err) {
    console.error("❌ Error notificaciones:", err);
    res.status(500).send({ message: "Error notificaciones" });
  }
});

// MARCAR LEÍDA (una)
api.post("/notificaciones/marcar-leida", async (req, res) => {
  try {
    const { id_usuario, id_notificacion } = req.body;

    if (!id_usuario || !id_notificacion) {
      return res.status(400).send({ message: "Datos inválidos" });
    }

    await db.query(
      `INSERT INTO notificaciones_leidas (id_notificacion, id_usuario)
       VALUES ($1, $2)
       ON CONFLICT (id_notificacion, id_usuario) DO NOTHING`,
      [id_notificacion, id_usuario]
    );

    res.send({ success: true });
  } catch (err) {
    console.error("❌ Error marcar leída:", err);
    res.status(500).send({ message: "Error" });
  }
});

// PREVIEW REPORTE
api.post("/reporte/preview", async (req, res) => {
  try {
    const { tipo, empresa, mes, anio, desde, hasta } = req.body;

    let sql = `
      SELECT
        folio_orden,
        empresa,
        descripcion,
        to_char(fecha_creacion, 'YYYY-MM-DD') AS fecha,
        estatus
      FROM ordenes_produccion
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (empresa) {
      sql += ` AND empresa ILIKE $${idx++} `;
      params.push(`%${empresa}%`);
    }
    if (desde) {
      sql += ` AND fecha_creacion::date >= $${idx++}::date `;
      params.push(desde);
    }
    if (hasta) {
      sql += ` AND fecha_creacion::date <= $${idx++}::date `;
      params.push(hasta);
    }

    if (tipo === "mes" && mes) {
      // mes "YYYY-MM"
      sql += ` AND to_char(fecha_creacion, 'YYYY-MM') = $${idx++} `;
      params.push(mes);
    }

    if (tipo === "anio" && anio) {
      sql += ` AND EXTRACT(YEAR FROM fecha_creacion) = $${idx++} `;
      params.push(Number(anio));
    }

    sql += " ORDER BY fecha_creacion DESC";

    const r = await db.query(sql, params);
    res.json(r.rows);
  } catch (err) {
    console.error("❌ Error reporte preview:", err);
    res.status(500).send({ message: "Error generando preview" });
  }
});

// GENERAR REPORTE PDF (igual que tenías, no depende de MySQL)
api.post("/reporte/pdf", (req, res) => {
  const { data } = req.body;

  const doc = new PDFDocument({ size: "A4", margin: 40 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=reporte-ordenes.pdf");
  doc.pipe(res);

  const logoPath = path.join(__dirname, "assets", "logo.png");

  const headerTop = 40;
  const logoHeight = 70;

  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 40, headerTop, { height: logoHeight });
  }

  const titleX = 160;
  const titleWidth = 360;

  doc
    .font("Helvetica-Bold")
    .fontSize(20)
    .fillColor("#2563eb")
    .text("Reporte de Órdenes de Servicio", titleX, headerTop + 10, {
      width: titleWidth, align: "center"
    });

  const fechaGen = new Date().toLocaleDateString("es-MX", {
    year: "numeric", month: "long", day: "numeric"
  });

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor("#374151")
    .text(`Fecha de generación: ${fechaGen}`, titleX, headerTop + 45, {
      width: titleWidth, align: "right"
    });

  const tableTop = headerTop + logoHeight + 40;
  const rowHeight = 22;

  const col = { folio: 40, empresa: 140, desc: 260, fecha: 430, estatus: 500 };

  doc.rect(40, tableTop, 520, rowHeight).fill("#2563eb");
  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(10)
    .text("Folio", col.folio, tableTop + 6)
    .text("Empresa", col.empresa, tableTop + 6)
    .text("Descripción", col.desc, tableTop + 6)
    .text("Fecha", col.fecha, tableTop + 6)
    .text("Estatus", col.estatus, tableTop + 6);

  let y = tableTop + rowHeight;

  const totales = { Activo: 0, Administrativo: 0, Operaciones: 0, Entregado: 0 };

  (data || []).forEach((o, i) => {
    if (y > 760) {
      doc.addPage();
      y = 60;
    }

    if (i % 2 === 0) doc.rect(40, y, 520, rowHeight).fill("#f1f5f9");

    doc
      .fillColor("#000")
      .font("Helvetica")
      .fontSize(9)
      .text(o.folio_orden || o.Folio_Orden || "", col.folio, y + 6)
      .text(o.empresa || o.Empresa || "", col.empresa, y + 6, { width: 110 })
      .text(o.descripcion || o.Descripcion || "", col.desc, y + 6, { width: 150 })
      .text(o.fecha || o.Fecha || "", col.fecha, y + 6)
      .fontSize(8.5)
      .text(o.estatus || o.Estatus || "", col.estatus, y + 6, { width: 80 });

    const est = (o.estatus || o.Estatus || "");
    if (totales[est] !== undefined) totales[est]++;

    y += rowHeight;
  });

  doc.addPage();
  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor("#2563eb")
    .text("Resumen General", { align: "center" });

  let x = 80;
  let yCard = 160;

  Object.entries(totales).forEach(([estado, total], index) => {
    doc.roundedRect(x, yCard, 220, 70, 12).fill("#f8fafc");
    doc.roundedRect(x, yCard, 220, 70, 12).stroke("#2563eb");

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor("#111827")
      .text(estado, x + 15, yCard + 15);

    doc
      .fontSize(26)
      .fillColor("#2563eb")
      .text(total, x + 15, yCard + 35);

    if (index % 2 === 0) x += 250;
    else { x = 80; yCard += 100; }
  });

  doc.end();
});

// AGREGAR FOTOS A UNA NOTA EXISTENTE
api.post("/progreso/:id/fotos", uploadImages.array("fotos", 10), async (req, res) => {
  try {
    const progresoId = Number(req.params.id);
    const fotos = req.files || [];

    if (!fotos.length) return res.status(400).send({ message: "No se recibieron fotos" });

    console.log("➕ Agregando fotos a nota:", progresoId);
    console.log("📸 Fotos recibidas:", fotos.map(f => f.filename));

    const inserts = fotos.map((f) =>
      db.query(
        `INSERT INTO progreso_adjuntos (id_progreso, archivo) VALUES ($1, $2)`,
        [progresoId, f.filename]
      )
    );

    await Promise.allSettled(inserts);

    res.send({ message: "Fotos agregadas correctamente", total: fotos.length });
  } catch (err) {
    console.error("❌ Error agregando fotos:", err);
    res.status(500).send({ message: "Error agregando fotos" });
  }
});

// TEST EMAIL
api.get("/test-email", async (req, res) => {
  try {
    await transporter.sendMail({
      from: `"TEST" <${process.env.MAIL_USER}>`,
      to: process.env.MAIL_USER,
      subject: "TEST SMTP",
      text: "Correo de prueba"
    });
    res.send("Correo enviado");
  } catch (e) {
    console.error(e);
    res.status(500).send("Error");
  }
});

// TEST DB
api.get("/test-db", async (req, res) => {
  try {
    const r = await db.query("SELECT 1 + 1 AS test");
    res.json({ ok: true, result: r.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});