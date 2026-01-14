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

  const user = JSON.parse(localStorage.getItem("user"));
  const idUsuario = user?.ID_Usuario;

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
          n.Tipo?.toLowerCase()
        )
      );

      const normalizadas = filtradas.map(n => ({
        ...n,
        Adjuntos: Array.isArray(n.Adjuntos)
          ? n.Adjuntos
          : typeof n.Adjuntos === "string" && n.Adjuntos.length
          ? n.Adjuntos.split(",")
          : []
      }));

      const ordenadas = normalizadas.sort(
        (a, b) => new Date(b.Fecha) - new Date(a.Fecha)
      );

      setNotificaciones(ordenadas);

      const noLeidas = ordenadas
        .filter(n => n.Leida === 0)
        .map(n => n.ID);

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
    if (!idUsuario) return;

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
      <div className="header flex">
        <h1>Notificaciones</h1>
        <MdNotificationsNone className="icon" />
      </div>

      <div className="notifications-list">
        {loading ? (
          <p className="loading">Cargando notificaciones...</p>
        ) : notificaciones.length === 0 ? (
          <p className="no-data">Sin notificaciones por el momento.</p>
        ) : (
          notificaciones.map((n) => {
            const autor = extraerAutor(n.Mensaje);

            return (
              <div className="notification-card" key={n.ID}>
                <div className="notif-header">
                  <span className={`tag tag-${n.Tipo.toLowerCase()}`}>
                    {n.Tipo.toUpperCase()}
                  </span>
                  <span className="date">{n.Fecha}</span>
                </div>

                <div className="mensaje">
                  {autor && (
                    <div className="autor">
                      Nota registrada por <b>{autor}</b>
                    </div>
                  )}
                  {n.Mensaje}
                </div>

                {n.Adjuntos.length > 0 && (
                  <div className="adjuntos">
                    <p className="adjuntos-title">
                      Evidencia ({n.Adjuntos.length})
                    </p>

                    <div className="adjuntos-grid">
                      {n.Adjuntos.slice(0, 3).map((a, i) => (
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

                      {n.Adjuntos.length > 3 && (
                        <div className="adjunto-more">
                          +{n.Adjuntos.length - 3}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="folio">
                  Folio relacionado: <b>{n.Folio}</b>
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
