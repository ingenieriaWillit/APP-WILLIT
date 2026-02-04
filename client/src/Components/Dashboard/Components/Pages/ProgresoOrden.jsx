import React, { useState, useEffect } from "react";
import "../Pages/ProgresoOrden.scss";
import { GoSearch } from "react-icons/go";
import { MdNotificationsNone } from "react-icons/md";
import axios from "axios";
import { FaPlusCircle } from "react-icons/fa";
import { MdOutlinePendingActions } from "react-icons/md";
import {
  FaBoxOpen,
  FaCalendarCheck,
  FaTools,
  FaFileSignature,
  FaFileInvoiceDollar,
  FaClipboardCheck,
  FaCheckCircle,
  FaRegEdit
} from "react-icons/fa";
import { NavLink, useLocation } from "react-router-dom";
import { getSocket } from "../../../../socket"; 

const etapas = [
  { id: "pendiente", nombre: "Pendiente", icon: <MdOutlinePendingActions /> },
  { id: "material", nombre: "Material Listo", icon: <FaBoxOpen /> },
  { id: "cita", nombre: "Cita de Trabajo", icon: <FaCalendarCheck /> },
  { id: "trabajo", nombre: "Trabajo Listo", icon: <FaTools /> },
  { id: "memoria", nombre: "Entrega Memoria Técnica", icon: <FaFileSignature /> },
  { id: "factura", nombre: "Factura Timbrada", icon: <FaFileInvoiceDollar /> },
  { id: "contrarecibo", nombre: "Contra-Recibo Entregado", icon: <FaClipboardCheck /> },
  { id: "finalizado", nombre: "O.S. Cerrado", icon: <FaCheckCircle /> },
  { id: "adicional", nombre: "Nota adicional", icon: <FaPlusCircle /> }
];

export default function ProgresoOrden() {
  const storedUser = localStorage.getItem("user");
  const usuario = storedUser ? JSON.parse(storedUser) : null;
  const idUsuario = usuario?.id_usuario;
  const [folio, setFolio] = useState("");
  const [notas, setNotas] = useState([]);
  const [descripcion, setDescripcion] = useState("");
  const [etapaSel, setEtapaSel] = useState("");
  const [loadingNotas, setLoadingNotas] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editDescripcion, setEditDescripcion] = useState("");
  const [fotos, setFotos] = useState([]);
  const [editFotos, setEditFotos] = useState([]);

  const location = useLocation();

  const KEY_INTERNO = "notiInternoVistas";
  const [hayNueva, setHayNueva] = useState(false);

  // Cargar estado inicial de notificaciones
  useEffect(() => {
    if (localStorage.getItem(KEY_INTERNO) === "true") {
      setHayNueva(false);
    }
  }, []);

  // CONSULTAR NOTIFICACIONES DEL USUARIO
  const verificarNoLeidas = async () => {
     if (!idUsuario) return;
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );
      setHayNueva((res.data || []).some((n) => Number(n.leida) === 0));
    } catch (err) {
      console.error("Error verificando notificaciones:", err);
    }
  };

  // SOCKET
  useEffect(() => {
    verificarNoLeidas();

    const socket = getSocket();
    console.log("📡 ProgresoInterno escuchando socket");

    const handler = () => {
      localStorage.setItem(KEY_INTERNO, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }

      verificarNoLeidas();
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // APAGAR CAMPANA EN NOTI
  useEffect(() => {
    if (location.pathname.includes("/dashboard/noti")) {
      localStorage.setItem(KEY_INTERNO, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => {
    localStorage.setItem(KEY_INTERNO, "true");
    setHayNueva(false);
  };

  const [alerta, setAlerta] = useState({
    mostrar: false,
    mensaje: "",
    tipo: ""
  });

  const mostrarAlerta = (mensaje, tipo = "error") => {
    setAlerta({ mostrar: true, mensaje, tipo });
    setTimeout(() => {
      setAlerta({ mostrar: false, mensaje: "", tipo: "" });
    }, 2500);
  };

  const buscar = async () => {
    if (folio.trim() === "") {
      setNotas([]);
      return;
    }

    try {
      setLoadingNotas(true);
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/progreso/${folio}`);
      setNotas(res.data);

      if (res.data.length === 0) {
        mostrarAlerta("No se encontraron notas para este folio.", "info");
      }
    } catch (error) {
      console.error(error);
      mostrarAlerta("Error al buscar el folio.", "error");
    } finally {
      setLoadingNotas(false);
    }
  };

  useEffect(() => {
    if (folio.trim() === "") {
      setNotas([]);
      return;
    }

    const delay = setTimeout(() => {
      buscar();
    }, 500);

    return () => clearTimeout(delay);
  }, [folio]);

  const guardarNota = async () => {
    if (!folio) return mostrarAlerta("Ingrese un folio.");
    if (!etapaSel) return mostrarAlerta("Seleccione una etapa.");
    if (!descripcion.trim()) return mostrarAlerta("Escriba una descripción.");

    try {
      const formData = new FormData();
      formData.append("folio", folio);
      formData.append("etapa", etapaSel);
      formData.append("id_usuario", idUsuario);
      formData.append("descripcion", descripcion);

      fotos.forEach((f, i) => {
        console.log("📤 Enviando foto:", i, f.name);
        formData.append("fotos", f);
      });

      // 🔥 SIN HEADERS
      await axios.post(`${import.meta.env.VITE_API_URL}/progreso`, formData);

      mostrarAlerta("Nota guardada correctamente.", "success");
      setDescripcion("");
      setEtapaSel("");
      setFotos([]);
      buscar();

    } catch (error) {
      console.log("STATUS:", error?.response?.status);
      console.log("DATA:", error?.response?.data);   // <- aquí saldrá pg.code / detail
      console.log("ERR:", error?.message);

      mostrarAlerta(error?.response?.data?.message || "Error al guardar la nota.", "error");
    }
  };

  const iniciarEdicion = (nota) => {
    setEditingId(nota.id);
    setEditDescripcion(nota.descripcion);
  };

  const cancelarEdicion = () => {
  setEditingId(null);
  setEditDescripcion("");
  setEditFotos([]);
};

  const guardarEdicion = async () => {
  if (!editingId) return;
  if (!editDescripcion.trim()) {
    return mostrarAlerta("La descripción no puede estar vacía.", "error");
  }

  try {
    // 1️⃣ Guardar texto
    await axios.put(`${import.meta.env.VITE_API_URL}/progreso/${editingId}`, {
      descripcion: editDescripcion
    });

    // 2️⃣ Guardar fotos nuevas (si hay)
    if (editFotos.length > 0) {
      const formData = new FormData();

      editFotos.forEach((f, i) => {
        console.log("📤 Enviando nueva foto:", i, f.name);
        formData.append("fotos", f);
      });

      await axios.post(
        `${import.meta.env.VITE_API_URL}/progreso/${editingId}/fotos`,
        formData
      );
    }

    mostrarAlerta("Nota actualizada correctamente.", "success");

    setNotas((prev) =>
      prev.map((n) =>
        n.id === editingId ? { ...n, descripcion: editDescripcion } : n
      )
    );

    setEditingId(null);
    setEditDescripcion("");
    setEditFotos([]);

  } catch (error) {
    console.error(error);
    mostrarAlerta("Error al actualizar la nota.", "error");
  }
};

  return (
    <div className="upSection">
      {alerta.mostrar && <div className={`toast ${alerta.tipo}`}>{alerta.mensaje}</div>}

      <div className="progreso-header">
        <div className="title">
          <h1>Progreso de Orden</h1>
        </div>

        <div className="search">
          <input
            type="text"
            placeholder="Buscar Folio..."
            value={folio}
            onChange={(e) => setFolio(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && buscar()}
          />
          <GoSearch className="icon" onClick={buscar} />
        </div>

        <div className="notif-wrapper" onClick={abrirNotificaciones}>
          <NavLink to="/dashboard/noti" className="adminDiv flex">
            <MdNotificationsNone
              className={`icon ${hayNueva ? "new-alert" : ""}`}
            />
            {hayNueva && <span className="notif-dot"></span>}
          </NavLink>
        </div>
      </div>

      <div className="progreso-container">
        {folio.trim() === "" && (
          <p className="mensaje-inicial">Ingrese un folio para ver el progreso.</p>
        )}

        {loadingNotas && <p className="cargando">Cargando notas...</p>}

        {folio.trim() !== "" && !loadingNotas && notas.length === 0 && (
          <p className="sin-notas">No hay notas registradas para este folio.</p>
        )}

        {folio.trim() !== "" && notas.length > 0 && (
          <div className="notas-grid">
            {notas.map((n) => {
              const etapaInfo = etapas.find((e) => e.id === n.etapa);
              return (
                <div
                  className={`nota-card ${n.etapa} ${editingId === n.id ? "editing" : ""}`}
                  key={n.id}
                >
                  <div className="nota-header">
                    <div className="nota-title">
                      <h3>{etapaInfo?.nombre || n.etapa}</h3>
                      <span className="nota-etapa-icon">{etapaInfo?.icon}</span>
                    </div>

                    <button
                      className="btn-editar-nota"
                      onClick={() => iniciarEdicion(n)}
                    >
                      <FaRegEdit /> Editar
                    </button>
                  </div>

                  <p className="fecha">{n.fecha?.split("T")[0]}</p>
                  <p className="usuario">
                    Registrado por: <strong>{n.usuario}</strong>
                  </p>

                  {editingId === n.id ? (
                    <div className="nota-edit-area">
                      <textarea
                        value={editDescripcion}
                        onChange={(e) => setEditDescripcion(e.target.value)}
                      />
                      {/* NUEVO: AGREGAR FOTOS */}
                      <label className="edit-fotos-label">Agregar fotos</label>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={(e) => {
                          const nuevas = Array.from(e.target.files);

                          setEditFotos((prev) => {
                            const combinadas = [...prev, ...nuevas];
                            console.log("🟢 Fotos acumuladas:", combinadas);
                            return combinadas;
                          });

                          // permite volver a seleccionar el mismo archivo
                          e.target.value = null;
                        }}
                      />

                      <div className="nota-edit-actions">
                        <button className="btn-guardar" onClick={guardarEdicion}>
                          Guardar
                        </button>
                        <button className="btn-cancelar" onClick={cancelarEdicion}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="descripcion">{n.descripcion}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="nueva-nota-card">
          <h3>Agregar nueva nota</h3>

          <label>Etapa</label>
          <select
            value={etapaSel}
            onChange={(e) => setEtapaSel(e.target.value)}
          >
            <option value="">Seleccione...</option>
            {etapas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>

          <label>Descripción</label>
          <textarea
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          ></textarea>

          {(etapaSel === "material" ||
            etapaSel === "cita" ||
            etapaSel === "trabajo" ||
            etapaSel === "adicional") && (
            <>
              <label>Fotos (opcional)</label>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => {
                  const nuevas = Array.from(e.target.files);

                  setFotos((prev) => {
                    const combinadas = [...prev, ...nuevas];
                    console.log("🟢 Fotos acumuladas:", combinadas);
                    return combinadas;
                  });

                  // permite volver a seleccionar el mismo archivo
                  e.target.value = null;
                }}
              />
            </>
          )}

          <button onClick={guardarNota}>Guardar Nota</button>
        </div>
      </div>
    </div>
  );
}