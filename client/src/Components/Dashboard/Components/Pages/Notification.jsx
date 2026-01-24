import React, { useEffect, useState, useRef } from "react";
import "../Pages/Notification.scss";
import axios from "axios";
import { MdNotificationsNone } from "react-icons/md";
import { getSocket } from "../../../../socket";

// ===============================
// CONFIGURACIÓN DE RUTAS
// ===============================
const API = import.meta.env.VITE_API_URL;
// elimina /api y apunta a /uploads
const UPLOADS = API.replace(/\/api\/?$/, "") + "/uploads";

// ===============================
// UTILIDADES
// ===============================
const esImagen = (file) => {
  return /\.(png|jpe?g|webp)$/i.test(file);
};

const Notification = () => {
  const [notificaciones, setNotificaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef(null);

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const idUsuario = user?.id_usuario;

  console.log("🔍 Usuario desde storage:", user);
  console.log("🔍 idUsuario detectado:", idUsuario);

  // ===============================
  // CARGAR + ORDENAR + MARCAR LEÍDAS
  // ===============================
  const cargarYMarcar = async () => {
    try {
      const res = await axios.get(
        `${API}/notificaciones/${idUsuario}`
      );

      const filtradas = res.data.filter(n =>
        ["nota", "nueva", "eliminacion"].includes(
          n.tipo?.toLowerCase()
        )
      );

      const normalizadas = filtradas.map(n => ({
        id: n.id,
        tipo: n.tipo,
        mensaje: n.mensaje,
        fecha: n.fecha,
        folio: n.folio,
        leida: n.leida,
        adjuntos: Array.isArray(n.adjuntos)
          ? n.adjuntos
          : typeof n.adjuntos === "string" && n.adjuntos.length
          ? n.adjuntos.split(",")
          : []
      }));

      const ordenadas = normalizadas.sort(
        (a, b) => new Date(b.fecha) - new Date(a.fecha)
      );

      setNotificaciones(ordenadas);

      const noLeidas = ordenadas
        .filter(n => n.leida === 0)
        .map(n => n.id);

      if (noLeidas.length > 0) {
        await axios.post(
          `${API}/notificaciones/marcar-leidas-usuario`,
          {
            id_usuario: idUsuario,
            ids_notificaciones: noLeidas
          }
        );

        setNotificaciones(prev =>
          prev.map(n => ({ ...n, Leida: 1 }))
        );
      }
    } catch (err) {
      console.error("❌ Error cargando notificaciones:", err);
    } finally {
      setLoading(false);
    }
  };

  // SOCKET.IO
  useEffect(() => {
    if (!idUsuario) {
      console.warn("⚠️ No hay idUsuario válido. Abortando carga.");
      setLoading(false);
      return;
    }

    cargarYMarcar();

    socketRef.current = getSocket();
    socketRef.current.off("nueva_notificacion");

    socketRef.current.on("nueva_notificacion", () => {
      cargarYMarcar();
    });

    return () => {
      socketRef.current?.off("nueva_notificacion");
    };
  }, [idUsuario]);

  // EXTRAER AUTOR
  const extraerAutor = (mensaje) => {
    try {
      if (!mensaje.includes("registrada por")) return null;
      return mensaje.split("registrada por")[1].split(".")[0].trim();
    } catch {
      return null;
    }
  };

  return (
    <div className="upSection">
      <div className="header">
        <div className="title">
          <h1>Notificaciones</h1>
        </div>

        <div className="notif-wrapper">
          <MdNotificationsNone className="icon" />
        </div>
      </div>

      <div className="notifications-list">
        {loading ? (
          <p className="loading">Cargando notificaciones...</p>
        ) : notificaciones.length === 0 ? (
          <p className="no-data">Sin notificaciones por el momento.</p>
        ) : (
          notificaciones.map((n) => {
            const autor = extraerAutor(n.mensaje);

            return (
              <div className="notification-card" key={n.id}>
                <div className="notif-header">
                  <span className={`tag tag-${n.tipo.toLowerCase()}`}>
                    {n.tipo.toUpperCase()}
                  </span>
                  <span className="date">{n.fecha}</span>
                </div>

                <div className="mensaje">
                  {autor && (
                    <div className="autor">
                      Nota registrada por <b>{autor}</b>
                    </div>
                  )}
                  {n.mensaje}
                </div>

                {n.adjuntos.length > 0 && (
                  <div className="adjuntos">
                    <p className="adjuntos-title">
                      Evidencia ({n.adjuntos.length})
                    </p>

                    <div className="adjuntos-grid">
                      {n.adjuntos.slice(0, 3).map((a, i) => (
                        <a
                          key={i}
                          href={`${UPLOADS}/${a}`}
                          target="_blank"
                          rel="noreferrer"
                          className="adjunto-item"
                        >
                          {esImagen(a) ? (
                            <img
                              src={`${UPLOADS}/${a}`}
                              alt={`evidencia-${i}`}
                              loading="lazy"
                            />
                          ) : (
                            <div className="adjunto-file">
                              📎 {a}
                            </div>
                          )}
                        </a>
                      ))}

                      {n.adjuntos.length > 3 && (
                        <div className="adjunto-more">
                          +{n.adjuntos.length - 3}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="folio">
                  Folio relacionado: <b>{n.folio}</b>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Notification;
