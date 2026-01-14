import React, { useEffect, useState } from "react";
import "../Pages/Notification.scss";
import { MdNotificationsNone } from "react-icons/md";
import axios from "axios";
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

const NotificationCliente = () => {
  const [notificaciones, setNotificaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hayNueva, setHayNueva] = useState(false);

  // Modal galería
  const [modalAbierto, setModalAbierto] = useState(false);
  const [imagenesModal, setImagenesModal] = useState([]);

  const user = JSON.parse(localStorage.getItem("user")) || {};
  const empresaUsuario = user.Empresa || "";
  const idUsuario = user.ID_Usuario;

  const normalizar = (t) => t?.toString().trim().toLowerCase();

  // ===============================
  // CARGAR + MARCAR LEÍDAS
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

  // ===============================
  // SOCKET.IO (FILTRADO POR EMPRESA)
  // ===============================
  useEffect(() => {
    if (!idUsuario) return;

    cargarYMarcar();

    const socket = getSocket();
    const empresaNorm = normalizar(empresaUsuario);

    const handler = (notif) => {
      if (normalizar(notif.Empresa) !== empresaNorm) return;
      setHayNueva(true);
      cargarYMarcar();
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [idUsuario]);

  // ===============================
  // HELPERS
  // ===============================
  const extraerAutor = (mensaje) => {
    try {
      if (!mensaje?.includes("registrada por")) return null;
      return mensaje.split("registrada por")[1].split(".")[0].trim();
    } catch {
      return null;
    }
  };

  const abrirGaleria = (adjuntos) => {
    setImagenesModal(adjuntos.filter(esImagen));
    setModalAbierto(true);
  };

  // ===============================
  // RENDER
  // ===============================
  return (
    <div className="upSection">
      <div className="header flex">
        <div className="title">
          <h1>Notificaciones</h1>
        </div>

        <div
          className="notif-wrapper"
          onClick={() => setHayNueva(false)}
        >
          <MdNotificationsNone
            className={`icon ${hayNueva ? "new-alert" : ""}`}
          />
          {hayNueva && <span className="notif-dot"></span>}
        </div>
      </div>

      <div className="notifications-list">
        {loading ? (
          <p className="loading">Cargando notificaciones...</p>
        ) : notificaciones.length === 0 ? (
          <p className="no-data">No tienes notificaciones nuevas.</p>
        ) : (
          notificaciones.map((n) => {
            const autor = extraerAutor(n.Mensaje);

            return (
              <div key={n.ID} className="notification-card">
                <div className="notif-header">
                  <span className={`tag tag-${n.Tipo.toLowerCase()}`}>
                    {n.Tipo.toUpperCase()}
                  </span>
                  <span className="date">{n.Fecha}</span>
                </div>

                <div className="mensaje">
                  {autor && (
                    <p className="autor">
                      Nota registrada por <b>{autor}</b>
                    </p>
                  )}
                  <p>{n.Mensaje}</p>
                </div>

                {/* ===== ADJUNTOS ===== */}
                {n.Adjuntos.length > 0 && (
                  <div className="adjuntos">
                    <p className="adjuntos-title">
                      Evidencia ({n.Adjuntos.length})
                    </p>

                    <div className="adjuntos-grid">
                      {n.Adjuntos.slice(0, 3).map((a, i) => (
                        esImagen(a) ? (
                          <img
                            key={i}
                            src={`${UPLOADS}/${a}`}
                            alt={`evidencia-${i}`}
                            loading="lazy"
                            className="adjunto-item clickable"
                            onClick={() => abrirGaleria(n.Adjuntos)}
                          />
                        ) : (
                          <a
                            key={i}
                            href={`${UPLOADS}/${a}`}
                            target="_blank"
                            rel="noreferrer"
                            className="adjunto-file"
                          >
                            📎 {a}
                          </a>
                        )
                      ))}

                      {n.Adjuntos.length > 3 && (
                        <div
                          className="adjunto-more clickable"
                          onClick={() => abrirGaleria(n.Adjuntos)}
                        >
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

      {/* ===== MODAL GALERÍA ===== */}
      {modalAbierto && (
        <div
          className="modal-overlay"
          onClick={() => setModalAbierto(false)}
        >
          <div
            className="modal-galeria"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-cerrar"
              onClick={() => setModalAbierto(false)}
            >
              ✕
            </button>

            <div className="galeria-grid">
              {imagenesModal.map((img, i) => (
                <img
                  key={i}
                  src={`${UPLOADS}/${img}`}
                  alt={`galeria-${i}`}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationCliente;