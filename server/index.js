//dependencias
require("dotenv").config();
console.log("📧 MAIL_USER:", process.env.MAIL_USER);
console.log("📧 MAIL_PASS existe:", !!process.env.MAIL_PASS);

const express = require('express')
const app = express()
const http = require("http").createServer(app);
const io = require("socket.io")(http, {
    cors: { origin: "*" }
});
const mysql = require('mysql2')
const cors = require('cors')
const bcrypt = require('bcrypt') // encriptar contraseña
const nodemailer = require('nodemailer') //enviar correos
const multer = require("multer");
const path = require("path");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

app.use(express.json());

const api = express.Router();

// CORS APLICADO SOLO A LA API
api.use(require("cors")({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

api.use((req, res, next) => {
  if (req.method === "OPTIONS") {
    res.sendStatus(200);
  } else {
    next();
  }
});

app.use("/api", api);

// servir archivos subidos
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

// servidor con socket.io
const PORT = process.env.PORT || 3002;

http.listen(PORT, () => {
  console.log("Servidor corriendo en puerto", PORT);
});

//crear conexion BD MySql
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: "utf8mb4"
});

// 🔎 Test de conexión
db.getConnection((err, conn) => {
  if (err) {
    console.error("❌ Error conectando a MySQL:", err);
  } else {
    console.log("✅ MySQL conectado correctamente");
    conn.release();
  }
});

//configuarcion para enviar correos
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS
    }
})

// ===============================
// MULTER – SOPORTE REAL DE IMÁGENES
// ===============================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp"
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error("Formato no permitido. Solo PNG, JPG, JPEG, WEBP"),
      false
    );
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    files: 10,
    fileSize: 10 * 1024 * 1024 // 10 MB
  }
});

// ===============================
// SERVIR ARCHIVOS SUBIDOS
// ===============================
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

// SOCKET.IO  checar para no usuario al iniciar sesion
io.on("connection", (socket) => {
  console.log("🟢 Usuario conectado:", socket.id);
});

//CONTRASEÑA ALEATORIA
function generarPassword(longitud = 10) {
    const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let password = '';
    for (let i = 0; i < longitud; i++) {
        password += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
    }
    return password;
}

//FUNCION PARA CREAR NITIFICACIONES, ENVIAR Y EMITIR EMAIL
function crearNotificacionYEnviarCorreos(
  tipo,
  mensajeBase,
  folio,
  empresa,
  idUsuarioAutor = null,
  fotos = [],
  idProgreso = null
) {

  const obtenerAutor = (cb) => {
    if (!idUsuarioAutor) return cb(null, null);

    const sql = `SELECT Nombre, Correo FROM usuario WHERE ID_Usuario = ?`;
    db.query(sql, [idUsuarioAutor], (err, rows) => {
      if (err) {
        console.error("Error obteniendo autor:", err);
        return cb(null, null);
      }
      if (!rows.length) return cb(null, null);
      cb(null, rows[0]);
    });
  };

  obtenerAutor((err, autor) => {
    const nombreAutor = autor?.Nombre || null;
    const correoAutor = autor?.Correo || null;

    // Mensaje que se guardará en la notificación
    const mensajeFinal = nombreAutor
    ? `Nota registrada por ${nombreAutor}.\nDetalle: ${mensajeBase}`
    : mensajeBase;

    // Guardar en BD
    db.query(
      `INSERT INTO notificaciones 
      (Folio, Tipo, Mensaje, Empresa, ID_Progreso)
      VALUES (?, ?, ?, ?, ?)`,
      [folio, tipo, mensajeFinal, empresa, idProgreso],
      (err) => {
        if (err) {
          console.error("❌ Error guardando notificación:", err);
        } else {
          console.log("✅ Notificación creada con ID_Progreso:", idProgreso);
        }
      }
    );

    /// Emitir solo a la empresa correspondiente
    // Emitir notificación a TODOS los usuarios internos en tiempo real
    io.emit("nueva_notificacion", {
      Folio: folio,
      Tipo: tipo,
      Mensaje: mensajeFinal,
      Empresa: empresa,
      Fecha: new Date().toISOString().slice(0, 16).replace("T", " "),
      ID_Progreso: idProgreso 
    });

    // Obtener correos internos
    db.query(
      `SELECT Correo FROM usuario WHERE Rol_Usuario='Interno' AND Estado='Activo'`,
      (errInt, internos) => {
        if (errInt) return;

        // Obtener correos clientes
        db.query(
          `SELECT Correo FROM usuario WHERE LOWER(Empresa)=LOWER(?) 
           AND Rol_Usuario='Cliente' AND Estado='Activo'`,
          [empresa],
          (errCli, clientes) => {
            if (errCli) return;

            let correos = [
              ...internos.map((u) => u.Correo),
              ...clientes.map((u) => u.Correo),
            ];

            if (correoAutor) correos.push(correoAutor);

            correos = [...new Set(correos)];

            if (correos.length === 0) return;

            // EMAIL FORMAL COMPATIBLE CON GMAIL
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
              </html>`,
              attachments: fotos.map((f, i) => ({
                filename: f,
                path: path.join(__dirname, "uploads", f),
                cid: `img-${cidBase}-${i}`
              }))
            };

            console.log("📧 Enviando correo a:", correos);

            transporter.sendMail(mailOptions)
              .then(() => console.log("Correo enviado"))
              .catch((err) => console.error("Error enviando correo:", err));
          }
        );
      }
    );
  });
}

//crear un route al servidor para registrar usuarios
api.post('/register', (req, res)=>{
    //variables del form
    const setNombre = req.body.Nombre?.trim();
    const setEmail = req.body.Email?.trim().toLowerCase();;
    const setTelefono = req.body.Telefono?.trim();
    const setEmpresa = req.body.Empresa?.trim();
    console.log("Registrar usuario:", setEmail);

    //ver si llegan los datos
    console.log("🧩 Datos recibidos en /register:", req.body);
    console.log("→ Nombre:", setNombre);
    console.log("→ Email:", setEmail);
    console.log("→ Telefono:", setTelefono);
    console.log("→ Empresa:", setEmpresa);

    // --- Validar campos vacíos ---
    if (!setNombre || !setEmail|| !setTelefono || !setEmpresa) {
        return res.status(400).send({ message: 'Campos obligatorios' });
    }

    //GENERAR CONTRASEÑA
    const randomPassword = generarPassword();
    console.log(`Contraseña generada: ${randomPassword}`);

    // Asignar rol automáticamente según dominio del correo
    let setRol = 'Cliente';
    if (setEmail.endsWith('@willit.mx')) {
        setRol = 'Interno';
    }
    console.log("Rol asignado:", setRol);

    // valores por defecto
    const setEstado = 'Activo';
    const saltRounds = 10; // nivel de seguridad

    //validar correo existente
    const checkSQL = 'SELECT * FROM usuario WHERE Correo = ?'
    db.query(checkSQL, [setEmail], (err, results) =>{
        if(err){
            console.log('Error al verificar correo existente: ', err)
            return res.status(500).send({error: 'Error al verificar correo'})
        }
        if(results.length > 0){
            return res.status(400).send({ message: 'El correo ya está registrado' })
        }

        //encriptar contraseña antes de guardar
        bcrypt.hash(randomPassword, saltRounds, (err, hashedPassword)=>{
        if(err){
            console.error('Error al encriptar contraseña:', err)
            return res.status(500).send({ error: 'Error al encriptar la contraseña' })
        }
        
        //SQL para insertar los usuarios a la tabla Usuario
        const SQL = 'INSERT INTO usuario(Nombre, Correo, Contrasena, Telefono, Empresa, Rol_Usuario, Estado) VALUES (?, ?, ?, ?, ?, ?, ?)'
        const Values = [setNombre, setEmail, hashedPassword, setTelefono, setEmpresa, setRol, setEstado]

        db.query(SQL, Values, async (err, result) =>{
            if (err){
                console.error('Error al registrar usuario:', err)
                return res.status(500).send({ message: "Error al registrar usuario" });
            }
            else{
                 console.log(`✅ Usuario ${setNombre} registrado como ${setRol}`)

                 //correo bienvenida
                 const mailOptions = {
                    from: `"WILL IT SOLUTIONS" <${process.env.MAIL_USER}>`,
                    to: setEmail,
                    subject: `¡Bienvenido(a) a Will iT Solutions, ${setNombre}!`,
                    html: `
                        <h2>Hola ${setNombre},</h2>
                        <p>¡Gracias por registrarte en <strong>Will iT Solutions</strong>!</p>
                        <p>Tu registro fue exitoso y nos alegra tenerte con nosotros.</p>
                        <p>A continuación te compartimos tus credenciales de acceso:</p>
                        <div style="background-color:#f4f4f4; padding:10px; border-radius:8px; width:fit-content;">
                                <p><b>Contraseña:</b> ${randomPassword}</p>
                        </div>
                        <p>Por seguridad, te recomendamos cambiar tu contraseña una vez inicies sesión.</p>
                        <br>
                            <p>Atentamente,<br><b>Equipo Will iT Solutions</b></p>`
                 };

                 transporter.sendMail(mailOptions)
                    .then(() => {
                        console.log(`Correo enviado a ${setEmail}`);
                    })
                    .catch((err) => {
                        console.warn(`Error al enviar correo (no bloqueante): ${err.message}`);
                    });

                 return res.status(200).send({ message: 'Usuario agregado exitosamente', rol: setRol });
            }
        })
    })
    })
})

api.get('/', (req, res) => {
  res.send('Servidor funcionando correctamente');
});

//Iniciar sesion con los usuarios con un route
api.post('/login', (req, res)=>{
    //variables del form
    const setLoginEmail = req.body.LoginEmail?.trim().toLowerCase();;
    const setLoginPassword = req.body.LoginPassword?.trim();
    console.log("Login intento:", setLoginEmail);
    //validacion de campos
    if (!setLoginEmail || !setLoginPassword) {
        return res.status(400).send({ message: 'Completa todos los campos' });
    }

    //SQL para insertar los usuarios a la tabla Usuario
    const SQL = 'SELECT * FROM usuario WHERE Correo = ?'
    const Values = [setLoginEmail]

    //Query para ejecutar la instruccion SQl
    db.query(SQL, Values, (err, results)=>{
        if(err){
            console.error('Error en la consulta de login:', err);
            return res.status(500).send({error: 'Error en el servidor.'})
        }

        //Si no hay resultados, el usuario no existe.
        if(results.length === 0){
            return res.status(401).send({message: 'Datos ingresados incorrectos'})
        }
        const user = results[0];

        if(user.Estado === 'Inactivo'){
             return res.status(403).send({ message: 'Tu cuenta está inactiva. Contacta al administrador.' });
        }

        if (!user.Contrasena) {
            console.error(`ERROR DE DATOS: Usuario encontrado (${user.Correo}), pero el campo Contrasena es nulo/vacío.`);
            return res.status(500).send({ message: 'Error de servidor: La contraseña no está establecida correctamente.' });
        }
        // Comparar la contraseña ingresada (setLoginPassword) con la encriptada (user.Contrasena)
        // Aplicamos .trim() a ambas cadenas para eliminar cualquier espacio accidental.
        const trimmedPassword = setLoginPassword.trim();
        const trimmedHash = user.Contrasena.trim();

        console.log('Contraseña ingresada:', trimmedPassword);
        console.log('Hash en BD:', trimmedHash);

        // Comparar contraseña ingresada con la encriptada
        bcrypt.compare(trimmedPassword, trimmedHash, (err, isMatch) =>{
            if (err) {
                console.error('Error al comparar contraseñas:', err)
                return res.status(500).send({ error: 'Error al verificar contraseña' })
            }

            if (isMatch){
                // Contraseña correcta
                console.log('✅ Login exitoso para:', user.Correo);
                delete user.Contrasena;

                const redirectPath = user.Rol_Usuario === 'Interno' ? '/dashboard' : '/dashclient';
                console.log(`Usuario ${user.Correo} con rol ${user.Rol_Usuario} → redirect: ${redirectPath}`);
                res.status(200).send({ success: true, user: user, redirect: redirectPath });
            }
            else{
                // Contraseña incorrecta
                // Respuesta de Falla (HTTP 401). Usamos el mismo mensaje de error genérico que arriba.
                res.status(401).send({ message: 'Datos ingresados incorrectos' })
            }
        })
    })
})

//cambiar contraseña
api.post('/password', (req, res)=>{
    //variables del form
    const { Email, NewPassword } = req.body;

    if (!Email || !NewPassword) {
        return res.status(400).send({ message: 'Faltan datos' });
    }

    const saltRounds = 10;

    //encriptar nueva contraseña
    bcrypt.hash(NewPassword, saltRounds, (err, hashedPassword) => {
        if (err) {
            console.error('Error al encriptar contraseña:', err);
            return res.status(500).send({ error: 'Error al encriptar la contraseña' });
        }
        
        //actualizar contraseña en BD
        const SQL = 'UPDATE usuario SET Contrasena = ? WHERE Correo = ?';
        db.query(SQL, [hashedPassword, Email], (err, result) => {
            if (err) {
                console.error('Error al actualizar la contraseña:', err);
                return res.status(500).send({ error: 'Error al actualizar la contraseña' });
            }

            if (result.affectedRows === 0) {
                return res.status(404).send({ message: 'Usuario no encontrado' });
            }

            res.send({ message: 'Contraseña actualizada exitosamente' });
        });
    });
})

// PERFIL DEL USUARIO
api.get('/perfil/:correo', (req, res) => {
  const correo = req.params.correo;

  //mostrar perfil
  const sqlUsuario = 'SELECT Nombre, Correo, Empresa, Telefono FROM usuario WHERE Correo = ?';
  db.query(sqlUsuario, [correo], (err, usuarioResult) => {
    if (err) {
      console.error('Error al obtener usuario:', err);
      return res.status(500).send({ error: 'Error al obtener usuario' });
    }
    if (usuarioResult.length === 0) {
      return res.status(404).send({ message: 'Usuario no encontrado' });
    }

    const usuario = usuarioResult[0];
    const sqlOrdenes = 'SELECT COUNT(*) AS totalOrdenes FROM ordenes_produccion WHERE Empresa = ?';

    db.query(sqlOrdenes, [usuario.Empresa], (err, ordenesResult) => {
      if (err) {
        console.error('Error al obtener órdenes:', err);
        return res.status(500).send({ error: 'Error al obtener órdenes' });
      }

      const totalOrdenes = ordenesResult[0].totalOrdenes || 0;
      res.json({ ...usuario, totalOrdenes });
    });
  });
});

//GESTION USUARIO
api.get('/usuarios/:correo', (req, res) => {
  const correo = req.params.correo;

  const sql = `
    SELECT ID_Usuario, Nombre, Correo, Empresa, Telefono, Estado 
    FROM usuario 
    WHERE Correo <> ? 
    ORDER BY Nombre ASC
  `;

  db.query(sql, [correo], (err, result) => {
    if (err) {
      console.error('Error al obtener usuarios:', err);
      return res.status(500).send({ error: 'Error al obtener usuarios' });
    }
    res.json(result);
  });
});

// ACTUALIZAR USUARIO
api.put("/usuarios/:id", (req, res) => {
  const id = req.params.id;
  const { Nombre, Correo, Telefono, Empresa } = req.body;

  if (!Nombre || !Correo || !Telefono || !Empresa) {
    return res.status(400).send({ message: "Faltan campos obligatorios" });
  }

  const sql = `
    UPDATE usuario 
    SET Nombre = ?, Correo = ?, Telefono = ?, Empresa = ?
    WHERE ID_Usuario = ?
  `;

  db.query(sql, [Nombre, Correo, Telefono, Empresa, id], (err, result) => {
    if (err) {
      console.error("Error al actualizar usuario:", err);
      return res.status(500).send({ message: "Error al actualizar usuario" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).send({ message: "Usuario no encontrado" });
    }

    res.send({ message: "Usuario actualizado correctamente" });
  });
});

//DESACTIVAR USUARIO
api.put("/usuarios/inactivar/:id", (req, res) => {
  const id = req.params.id;
  const sql = `UPDATE usuario SET Estado='Inactivo' WHERE ID_Usuario=?`;
  db.query(sql, [id], (err) => {
    if (err) return res.status(500).send({ message: "Error al desactivar usuario" });
    res.send({ message: "Usuario desactivado correctamente" });
  });
});

// CREAR ORDEN
api.post("/po", upload.single("archivoPO"), (req, res) => {
  const { folioOS, folioPO, folioCot, empresa, descripcion, fecha } = req.body;
  const archivoPO = req.file ? req.file.filename : null;

  if (!folioOS || !folioCot || !empresa || !descripcion || !fecha) {
    return res.status(400).send({ message: "Campos obligatorios" });
  }

  const sql = `
    INSERT INTO ordenes_produccion 
    (Folio_Orden, Folio_PO, Folio_Cot, Empresa, Descripcion, Fecha_Creacion, Archivo_PO, Estatus)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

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

  db.query(sql, values, (err, result) => {
    if (err) {
      console.error("Error al guardar OS:", err);
      return res.status(500).send({ message: "Error al guardar orden" });
    }

    //Notificación automática
    crearNotificacionYEnviarCorreos(
      "nueva",
      `Nueva orden de servicio registrada para la empresa ${empresa}.`,
      folioOS,
      empresa,
      null
    );

    res.send({ message: "Orden creada exitosamente", id: result.insertId });
  });
});

// OBTENER ÓRDENES (lista)
api.get("/po", (req, res) => {
  const sql = `
    SELECT 
      Folio_Orden,
      Folio_PO,
      Folio_Cot,
      Empresa,
      Descripcion,
      DATE_FORMAT(Fecha_Creacion, '%Y-%m-%d') AS Fecha,
      DATE_FORMAT(Fecha_Entrega, '%Y-%m-%d') AS Fecha_Entrega,
      Archivo_PO,
      Estatus
    FROM ordenes_produccion
    ORDER BY Folio_Orden DESC
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.error("Error al obtener órdenes:", err);
      return res.status(500).send({ message: "Error al obtener órdenes" });
    }

    res.json(result);
  });
});

//DETALLE DE ORDEN
api.get("/po/:folio", (req, res) => {
  const sql = `
    SELECT 
      Folio_Orden,
      Folio_PO,
      Folio_Cot,
      Empresa,
      Descripcion,
      Fecha_Creacion AS Fecha,
      Archivo_PO,
      Estatus
    FROM ordenes_produccion
    WHERE Folio_Orden = ?
  `;

  db.query(sql, [req.params.folio], (err, result) => {
    if (err) return res.status(500).send({ message: "Error al obtener orden" });
    if (result.length === 0) return res.status(404).send({ message: "Orden no encontrada" });

    res.json(result[0]);
  });
});

// EDITAR ORDEN
api.put("/po/:folio", upload.single("archivoPO"), (req, res) => {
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
        fechaEntrega
    } = req.body;

    console.log("Datos recibidos en PUT /po:", req.body);

    const fields = [];
    const values = [];

    // Solo actualiza lo que realmente se envía
    if (folioOS) {
        fields.push("Folio_Orden=?");
        values.push(folioOS);
    }
    if (folioPO !== undefined) {
        fields.push("Folio_PO=?");
        values.push(folioPO);
    }
    if (folioCot !== undefined) {
        fields.push("Folio_Cot=?");
        values.push(folioCot);
    }
    if (empresa) {
        fields.push("Empresa=?");
        values.push(empresa);
    }
    if (descripcion) {
        fields.push("Descripcion=?");
        values.push(descripcion);
    }

    if (fecha) {
        fields.push("Fecha_Creacion=?");
        values.push(fecha.includes("T") ? fecha.split("T")[0] + " 00:00:00" : fecha + " 00:00:00");
    }

    if (fechaEntrega) {
      // Si te mandan fechaEntrega explícita, se usa esa
      fields.push("Fecha_Entrega=?");
      values.push(
        fechaEntrega.includes("T")
          ? fechaEntrega.split("T")[0] + " 00:00:00"
          : fechaEntrega + " 00:00:00"
      );
    }

    const archivoPO = req.file ? req.file.filename : archivoActual;
    if (archivoPO !== undefined) {
      fields.push("Archivo_PO=?");
      values.push(archivoPO);
    }

    if (estatus && req.body.actualizarEstatus === true) {
      const cleanStatus = estatus.trim();
      fields.push("Estatus=?");
      values.push(cleanStatus);

      // 👇 Si pasa a ENTREGADO y NO te mandaron fechaEntrega, pon ahora mismo.
      if (!fechaEntrega && cleanStatus === "Entregado") {
        fields.push("Fecha_Entrega = NOW()");
      }
    }

    if (fields.length === 0) {
        return res.status(400).send({ message: "No hay campos para actualizar" });
    }

    const sql = `
        UPDATE ordenes_produccion
        SET ${fields.join(", ")}
        WHERE Folio_Orden=?
    `;

    values.push(req.params.folio);

    db.query(sql, values, (err) => {
        if (err) {
            console.error("❌ Error al editar orden:", err);
            return res.status(500).send({ message: "Error al editar orden" });
        }

        return res.send({ message: "Orden actualizada correctamente" });
    });
});

// ELIMINAR ORDEN
api.delete("/po/:folio", (req, res) => {
  const folio = req.params.folio;

  // 1️⃣ Obtener datos ANTES de borrar
  db.query(
    `SELECT Folio_Orden, Empresa, Descripcion 
     FROM ordenes_produccion 
     WHERE Folio_Orden = ?`,
    [folio],
    (err, rows) => {
      if (err) {
        console.error("❌ Error obteniendo orden:", err);
        return res.status(500).send({ message: "Error al eliminar orden" });
      }

      if (!rows.length) {
        return res.status(404).send({ message: "Orden no encontrada" });
      }

      const orden = rows[0];

      // 2️⃣ Eliminar (CASCADE se encarga del resto)
      db.query(
        "DELETE FROM ordenes_produccion WHERE Folio_Orden = ?",
        [folio],
        (err2) => {
          if (err2) {
            console.error("❌ Error al eliminar orden:", err2);
            return res.status(500).send({ message: "Error al eliminar orden" });
          }

          // 3️⃣ Crear NOTIFICACIÓN + SOCKET + CORREO
          crearNotificacionYEnviarCorreos(
            "eliminacion",
            `La orden de servicio fue eliminada.\nDescripción: ${orden.Descripcion}`,
            orden.Folio_Orden,
            orden.Empresa,
            null,     // autor (opcional)
            [],       // fotos
            null      // idProgreso (NO hay progreso)
          );

          // 4️⃣ Respuesta final
          res.send({ message: "Orden eliminada y notificada correctamente" });
        }
      );
    }
  );
});

//GUARDAR NOTA NUEVA
api.post("/progreso", upload.array("fotos", 10), (req, res) => {
  const folio = req.body.folio?.trim();
  const etapa = req.body.etapa?.trim().toLowerCase();
  const id_usuario = req.body.id_usuario;
  const descripcion = req.body.descripcion;
  const fotos = req.files || [];

  if (!folio || !etapa || !id_usuario || !descripcion) {
    return res.status(400).send({ message: "Datos incompletos" });
  }

  console.log("📌 FOLIO:", folio);
  console.log("📌 ETAPA:", etapa);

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

  // Etapas que NO cambian estatus
  const etapasSinEstatus = ["adicional"];
  const nuevoEstatus = etapaToEstatus[etapa];
  console.log("📌 NUEVO ESTATUS:", nuevoEstatus);

  console.log("📸 TOTAL DE FOTOS RECIBIDAS:", req.files.length);
  console.log("📸 ARCHIVOS:", req.files.map(f => f.filename));

  const sqlInsert = `
    INSERT INTO progreso_orden (Folio_Orden, Etapa, ID_Usuario, Descripcion)
    VALUES (?, ?, ?, ?)
  `;

  db.query(sqlInsert, [folio, etapa, id_usuario, descripcion], (err, result) => {
    if (err) {
      console.error("Error guardando progreso:", err);
      return res.status(500).send({ message: "Error al guardar progreso" });
    }

    const progresoId = result.insertId;

    // Guardar fotos
    if (fotos.length > 0) {
        fotos.forEach((f) => {
          db.query(
            `INSERT INTO progreso_adjuntos (ID_Progreso, Archivo) VALUES (?, ?)`,
            [progresoId, f.filename],
            (errAdj) =>
              errAdj &&
              console.error("❌ Error guardando adjunto:", errAdj)
          );
        });
      }

    // Obtener empresa de la orden
    db.query(
      `SELECT Empresa FROM ordenes_produccion WHERE Folio_Orden = ?`,
      [folio],
      (e2, rows) => {
        if (e2 || !rows || rows.length === 0) {
          console.error("Error obteniendo empresa de la orden:", e2);
          return res.send({ message: "Nota agregada (sin notificación de empresa)" });
        }

        const empresa = rows[0].Empresa;

        // Notificación por nota
        crearNotificacionYEnviarCorreos(
          "nota",
          descripcion,
          folio,
          empresa,
          id_usuario,
          fotos.map(f => f.filename),
          progresoId
        );

        // Si NO cambia de estatus, terminamos
        if (!nuevoEstatus || etapasSinEstatus.includes(etapa)) {
          return res.send({ message: "Nota agregada", estatus: null });
        }

        // Si cambia a ENTREGADO, también fija Fecha_Entrega = NOW()
        let sqlEstatus;
        let params;

        if (nuevoEstatus === "Entregado") {
          sqlEstatus = `
            UPDATE ordenes_produccion
            SET Estatus = ?, Fecha_Entrega = NOW()
            WHERE Folio_Orden = ?
          `;
          params = [nuevoEstatus, folio];
        } else {
          sqlEstatus = `
            UPDATE ordenes_produccion
            SET Estatus = ?
            WHERE Folio_Orden = ?
          `;
          params = [nuevoEstatus, folio];
        }

        db.query(sqlEstatus, params, (err3, result) => {
          console.log("🧪 affectedRows:", result.affectedRows);
          if (err3) {
            console.error("Error actualizando estatus:", err3);
            return res.status(500).send({ message: "Error al actualizar estatus" });
          }

          res.send({
            message: "Nota y estatus actualizados",
            estatus: nuevoEstatus
          });
        });
      }
    );
  });
});

//OBTENER NOTAS FOLIO
api.get("/progreso/:folio", (req, res) => {
  const sql = `
    SELECT 
      p.ID,
      p.Folio_Orden,
      p.Etapa,
      u.Nombre AS Usuario,
      p.Descripcion,
      DATE_FORMAT(p.Fecha, '%Y-%m-%d %H:%i') AS Fecha
    FROM progreso_orden p
    JOIN usuario u ON p.ID_Usuario = u.ID_Usuario
    WHERE p.Folio_Orden = ?
    ORDER BY p.Fecha DESC
  `;

  db.query(sql, [req.params.folio], (err, result) => {
    if (err) {
      console.error("Error obteniendo progreso:", err);
      return res.status(500).send({ message: "Error al obtener progreso" });
    }
    res.json(result);
  });
});

// EDITAR NOTA DE PROGRESO
api.put("/progreso/:id", (req, res) => {
  const id = req.params.id;
  const { descripcion } = req.body;

  if (!descripcion || !descripcion.trim()) {
    return res.status(400).send({ message: "Descripción requerida" });
  }

  const sql = `
    UPDATE progreso_orden
    SET Descripcion = ?
    WHERE ID = ?
  `;

  db.query(sql, [descripcion.trim(), id], (err, result) => {
    if (err) {
      console.error("Error actualizando nota:", err);
      return res.status(500).send({ message: "Error al actualizar nota" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).send({ message: "Nota no encontrada" });
    }

    res.send({ message: "Nota actualizada correctamente" });
  });
});

//NOTIFICACIONES
api.get("/notificaciones", (req, res) => {
  const sql = `
    SELECT 
      ID,
      Folio,
      Tipo,
      Empresa,
      Mensaje,
      Leida,
      DATE_FORMAT(Fecha, '%Y-%m-%d %H:%i') AS Fecha
    FROM notificaciones
    ORDER BY Fecha DESC
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.error("Error al obtener notificaciones:", err);
      return res.status(500).send({ message: "Error al obtener notificaciones" });
    }

    const fixed = result.map(n => ({
      ...n,
      Mensaje: n.Mensaje.replace(/\\n/g, "\n")
    }));

    res.json(fixed);
  });
});

// MARCAR NOTIFICACIONES COMO LEÍDAS (POR USUARIO)
api.post("/notificaciones/marcar-leidas-usuario", (req, res) => {
    const { id_usuario, ids_notificaciones } = req.body;

    if (!id_usuario || !Array.isArray(ids_notificaciones)) {
        return res.status(400).send({ message: "Datos inválidos" });
    }

    // Arreglo de valores para INSERT
    const valores = ids_notificaciones.map(id => [id, id_usuario]);

    const sql = `
        INSERT IGNORE INTO notificaciones_leidas (id_notificacion, id_usuario)
        VALUES ?
    `;

    db.query(sql, [valores], (err) => {
        if (err) {
            console.error("❌ Error guardando notificaciones leídas:", err);
            return res.status(500).send({ message: "Error al guardar notificaciones leídas" });
        }

        res.send({ message: "Notificaciones marcadas como leídas para el usuario" });
    });
});

// OBTENER NOTIFICACIONES POR USUARIO
// Cliente → solo su empresa
// Interno → todas
// OBTENER NOTIFICACIONES POR USUARIO
api.get("/notificaciones/:id_usuario", (req, res) => {
  const id_usuario = req.params.id_usuario;

  const sqlUser = `
    SELECT Empresa, Rol_Usuario
    FROM usuario
    WHERE ID_Usuario = ?
  `;

  db.query(sqlUser, [id_usuario], (errU, userRows) => {
    if (errU || !userRows.length) {
      return res.status(500).send({ message: "Error usuario" });
    }

    const { Empresa, Rol_Usuario } = userRows[0];

    let sql = `
      SELECT 
        n.ID,
        n.ID_Progreso,
        n.Folio,
        n.Tipo,
        n.Empresa,
        n.Mensaje,
        DATE_FORMAT(n.Fecha,'%Y-%m-%d %H:%i') AS Fecha,
        IF(nl.id_usuario IS NULL, 0, 1) AS Leida,
        pa.Archivo
      FROM notificaciones n
      LEFT JOIN notificaciones_leidas nl
        ON n.ID = nl.id_notificacion AND nl.id_usuario = ?
      LEFT JOIN progreso_adjuntos pa
        ON pa.ID_Progreso = n.ID_Progreso
    `;

    const params = [id_usuario];

    if (Rol_Usuario === "Cliente") {
      sql += " WHERE n.Empresa = ? ";
      params.push(Empresa);
    }

    sql += " ORDER BY n.Fecha DESC, n.ID DESC";

    db.query(sql, params, (err, rows) => {
      if (err) {
        return res.status(500).send({ message: "Error notificaciones" });
      }

      const map = {};

      rows.forEach((r) => {
        if (!map[r.ID]) {
          map[r.ID] = {
            ID: r.ID,
            ID_Progreso: r.ID_Progreso,
            Folio: r.Folio,
            Tipo: r.Tipo,
            Empresa: r.Empresa,
            Mensaje: r.Mensaje.replace(/\\n/g, "\n"),
            Fecha: r.Fecha,
            Leida: r.Leida,
            Adjuntos: [],
          };
        }

        if (r.Archivo && !map[r.ID].Adjuntos.includes(r.Archivo)) {
          map[r.ID].Adjuntos.push(r.Archivo);
        }
      });

      res.json(Object.values(map));
    });
  });
});

//Marcar Leida
api.post("/notificaciones/marcar-leida", (req, res) => {
  const { id_usuario, id_notificacion } = req.body;

  if (!id_usuario || !id_notificacion) {
    return res.status(400).send({ message: "Datos inválidos" });
  }

  const sql = `
    INSERT IGNORE INTO notificaciones_leidas
    (id_notificacion, id_usuario)
    VALUES (?, ?)
  `;

  db.query(sql, [id_notificacion, id_usuario], (err) => {
    if (err) {
      console.error("❌ Error marcar leída:", err);
      return res.status(500).send({ message: "Error" });
    }
    res.send({ success: true });
  });
});

//PREVIEW DEL REPORTE
api.post("/reporte/preview", (req, res) => {
  const { tipo, empresa, mes, anio, desde, hasta } = req.body;

  let sql = `
    SELECT 
      Folio_Orden,
      Empresa,
      Descripcion,
      DATE_FORMAT(Fecha_Creacion, '%Y-%m-%d') AS Fecha,
      Estatus
    FROM ordenes_produccion
    WHERE 1=1
  `;
  const params = [];

  if (empresa) {
    sql += " AND Empresa LIKE ? ";
    params.push(`%${empresa}%`);
  }

  if (desde) {
    sql += " AND DATE(Fecha_Creacion) >= ? ";
    params.push(desde);
  }

  if (hasta) {
    sql += " AND DATE(Fecha_Creacion) <= ? ";
    params.push(hasta);
  }

  if (tipo === "mes" && mes) {
    sql += " AND DATE_FORMAT(Fecha_Creacion,'%Y-%m') = ? ";
    params.push(mes);
  }

  if (tipo === "anio" && anio) {
    sql += " AND YEAR(Fecha_Creacion) = ? ";
    params.push(anio);
  }

  sql += " ORDER BY Fecha_Creacion DESC";

  db.query(sql, params, (err, rows) => {
    if (err) {
      console.error("Error reporte preview:", err);
      return res.status(500).send({ message: "Error generando preview" });
    }
    res.json(rows);
  });
});

//GENERAR REPORTE
api.post("/reporte/pdf", (req, res) => {
  const { data } = req.body;

  const doc = new PDFDocument({
    size: "A4",
    margin: 40
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=reporte-ordenes.pdf");
  doc.pipe(res);

  /* HEADER CORPORATIVO (CONTROL ABSOLUTO) */

  const logoPath = path.join(__dirname, "assets", "logo.png");

  const headerTop = 40;
  const logoHeight = 70;

  // LOGO (IZQUIERDA)
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 40, headerTop, { height: logoHeight });
  }

  // TÍTULO (CENTRADO EN ÁREA DERECHA)
  const titleX = 160;
  const titleWidth = 360;

  doc
    .font("Helvetica-Bold")
    .fontSize(20)
    .fillColor("#2563eb")
    .text(
      "Reporte de Órdenes de Servicio",
      titleX,
      headerTop + 10,
      { width: titleWidth, align: "center" }
    );

  // FECHA (DERECHA REAL)
  const fechaGen = new Date().toLocaleDateString("es-MX", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor("#374151")
    .text(
      `Fecha de generación: ${fechaGen}`,
      titleX,
      headerTop + 45,
      { width: titleWidth, align: "right" }
    );

  /* TABLA (SIN FILTROS, LIMPIO)*/

  const tableTop = headerTop + logoHeight + 40;
  const rowHeight = 22;

  const col = {
    folio: 40,
    empresa: 140,
    desc: 260,
    fecha: 430,
    estatus: 500
  };

  // HEADER TABLA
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

  const totales = {
    Activo: 0,
    Administrativo: 0,
    Operaciones: 0,
    Entregado: 0
  };

  data.forEach((o, i) => {
    if (y > 760) {
      doc.addPage();
      y = 60;
    }

    if (i % 2 === 0) {
      doc.rect(40, y, 520, rowHeight).fill("#f1f5f9");
    }

    doc
      .fillColor("#000")
      .font("Helvetica")
      .fontSize(9)
      .text(o.Folio_Orden, col.folio, y + 6)
      .text(o.Empresa, col.empresa, y + 6, { width: 110 })
      .text(o.Descripcion || "", col.desc, y + 6, { width: 150 })
      .text(o.Fecha || "", col.fecha, y + 6)
      .fontSize(8.5)
      .text(o.Estatus, col.estatus, y + 6, { width: 80 });

    if (totales[o.Estatus] !== undefined) {
      totales[o.Estatus]++;
    }

    y += rowHeight;
  });

  /* RESUMEN GENERAL*/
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

    if (index % 2 === 0) {
      x += 250;
    } else {
      x = 80;
      yCard += 100;
    }
  });

  doc.end();
});

// AGREGAR FOTOS A UNA NOTA EXISTENTE
api.post(
  "/progreso/:id/fotos",
  upload.array("fotos", 10),
  (req, res) => {
    const progresoId = req.params.id;
    const fotos = req.files || [];

    if (!fotos.length) {
      return res.status(400).send({ message: "No se recibieron fotos" });
    }

    console.log("➕ Agregando fotos a nota:", progresoId);
    console.log("📸 Fotos recibidas:", fotos.map(f => f.filename));

    fotos.forEach((f) => {
      db.query(
        `INSERT INTO progreso_adjuntos (ID_Progreso, Archivo)
         VALUES (?, ?)`,
        [progresoId, f.filename],
        (err) => {
          if (err) {
            console.error("❌ Error guardando adjunto:", err);
          }
        }
      );
    });

    res.send({
      message: "Fotos agregadas correctamente",
      total: fotos.length
    });
  }
);

///prueba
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




api.get("/test-db", (req, res) => {
  db.query("SELECT 1 + 1 AS test", (err, result) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ ok: true, result });
  });
});
