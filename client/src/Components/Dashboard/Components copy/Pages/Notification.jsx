import React, { useEffect, useState } from "react";
import "../Pages/Notification.scss";
import { MdNotificationsNone } from "react-icons/md";
import axios from "axios";
import { getSocket } from "../../../../socket";

// CONFIGURACIÓN DE RUTAS
const API = import.meta.env.VITE_API_URL;
// elimina /api y apunta a /uploads
const UPLOADS = API.replace(/\/api\/?$/, "") + "/uploads";

// UTILIDADES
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
  const empresaUsuario = user.empresa || "";
  const idUsuario = user.id_usuario;

  const normalizar = (t) => t?.toString().trim().toLowerCase();

  // CARGAR + MARCAR LEÍDAS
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
        ...n,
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
          prev.map(n => ({ ...n, leida: 1 }))
        );
      }
    } catch (err) {
      console.error("❌ Error cargando notificaciones:", err);
    } finally {
      setLoading(false);
    }
  };

  // SOCKET.IO (FILTRADO POR EMPRESA)
  useEffect(() => {
    if (!idUsuario) return;

    cargarYMarcar();

    localStorage.setItem("notiClienteVistas", "true");
    setHayNueva(false);

    const socket = getSocket();
    const empresaNorm = normalizar(empresaUsuario);

    const handler = (notif) => {
      if (normalizar(notif.empresa) !== empresaNorm) return;
      setHayNueva(true);
      localStorage.setItem("notiClienteVistas", "false");
      cargarYMarcar();
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [idUsuario]);

  // HELPERS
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

        <div className="notif-wrapper"
          onClick={() => {
            setHayNueva(false);
            localStorage.setItem("notiClienteVistas", "true");
            // Forzar actualización global
            window.dispatchEvent(new Event("storage"));
          }}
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
            const autor = extraerAutor(n.mensaje);

            return (
              <div key={n.id} className="notification-card">
                <div className="notif-header">
                  <span className={`tag tag-${n.tipo.toLowerCase()}`}>
                    {n.tipo.toUpperCase()}
                  </span>
                  <span className="date">{n.fecha}</span>
                </div>

                <div className="mensaje">
                  {autor && (
                    <p className="autor">
                      Nota registrada por <b>{autor}</b>
                    </p>
                  )}
                  <p>{n.mensaje}</p>
                </div>

                {/* ===== ADJUNTOS ===== */}
                {n.adjuntos.length > 0 && (
                  <div className="adjuntos">
                    <p className="adjuntos-title">
                      Evidencia ({n.adjuntos.length})
                    </p>

                    <div className="adjuntos-grid">
                      {n.adjuntos.slice(0, 3).map((a, i) => (
                        esImagen(a) ? (
                          <img
                            key={i}
                            src={`${UPLOADS}/${a}`}
                            alt={`evidencia-${i}`}
                            loading="lazy"
                            className="adjunto-item clickable"
                            onClick={() => abrirGaleria(n.adjuntos)}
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

                      {n.adjuntos.length > 3 && (
                        <div
                          className="adjunto-more clickable"
                          onClick={() => abrirGaleria(n.adjuntos)}
                        >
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