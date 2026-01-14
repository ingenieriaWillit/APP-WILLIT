import React, { useState, useEffect } from "react";
import "../Pages/StatusOrden.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { GoSearch } from "react-icons/go";
import { MdNotificationsNone } from "react-icons/md";
import { FaFileInvoice } from "react-icons/fa";
import { FaClipboardList } from "react-icons/fa";
import { FaRegEdit } from "react-icons/fa";
import { FaRegCalendarAlt } from "react-icons/fa";
import { FaBuilding } from "react-icons/fa6";
import { getSocket } from "../../../../socket";

import {
  FaRegFileAlt,
  FaBoxOpen,
  FaCalendarCheck,
  FaTools,
  FaFileSignature,
  FaFileInvoiceDollar,
  FaClipboardCheck,
  FaCheckCircle
} from "react-icons/fa";

// ================================
// DATOS DEL USUARIO
// ================================
const userLocal = JSON.parse(localStorage.getItem("user"));
const empresaUserNorm = userLocal?.Empresa?.trim().toLowerCase() || "";
const idUsuario = userLocal?.ID_Usuario;
const rolUsuario = userLocal?.Rol_Usuario || "Cliente";
const esInterno = rolUsuario === "Interno";

const timelineEtapas = [
  { id: "po", nombre: "P.O. Recibida", icon: <FaRegFileAlt /> },
  { id: "material", nombre: "Material Listo", icon: <FaBoxOpen /> },
  { id: "cita", nombre: "Cita de Trabajo", icon: <FaCalendarCheck /> },
  { id: "trabajo", nombre: "Trabajo Listo", icon: <FaTools /> },
  { id: "memoria", nombre: "Entrega Memoria Técnica", icon: <FaFileSignature /> },
  { id: "factura", nombre: "Factura Timbrada", icon: <FaFileInvoiceDollar /> },
  { id: "contrarecibo", nombre: "Contra-Recibo Entregado", icon: <FaClipboardCheck /> },
  { id: "finalizado", nombre: "O.S. Cerrado", icon: <FaCheckCircle /> }
];

const estatusToMaxIndex = {
  Activo: 0,
  Operaciones: 3,
  Administracion: 6,
  Administrativo: 6,
  Entregado: 7
};

export default function StatusOrden() {
  const [folio, setFolio] = useState("");
  const [orden, setOrden] = useState(null);
  const [notas, setNotas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [hayNueva, setHayNueva] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const location = useLocation();
  const KEY = "notiClienteVistas";

  // ==========================================================
  // Cargar estado inicial de notificación
  // ==========================================================
  useEffect(() => {
    if (localStorage.getItem(KEY) === "true") {
      setHayNueva(false);
    }
  }, []);

  // ================================
  // BUSCAR ORDEN
  // ================================
  const buscar = async () => {
    if (!folio.trim()) return;

    if (!empresaUserNorm) {
      setErrorMsg("⚠️ No se encontró la empresa del usuario.");
      return;
    }

    setShowModal(false);

    setLoading(true);
    setErrorMsg("");
    setOrden(null);
    setNotas([]);

    try {
      const [resOrden, resNotas] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/po/${folio}`),
        axios.get(`${import.meta.env.VITE_API_URL}/progreso/${folio}`)
      ]);

      if (!resOrden.data || !resOrden.data.Empresa) {
        setErrorMsg("❌ Esta orden no existe o no pertenece a tu empresa.");
        setLoading(false);
        return;
      }

      const empresaOrden = resOrden.data.Empresa.trim().toLowerCase();

      if (empresaOrden !== empresaUserNorm) {
        setErrorMsg("❌ No tienes permiso para ver esta orden.");
        setLoading(false);
        return;
      }

      setOrden(resOrden.data);
      setNotas(resNotas.data);

    } catch (error) {
      setErrorMsg(
        error.response?.status === 404
          ? "No se encontró la orden."
          : "Error al cargar información."
      );
    } finally {
      setLoading(false);
    }
  };

  // CALCULAR ETAPA
  const maxIndex = notas.length > 0
    ? Math.max(
        0,
        ...notas.map(n =>
          timelineEtapas.findIndex(et => et.id === n.Etapa)
        )
      )
    : (estatusToMaxIndex[orden?.Estatus] ?? 0);

  const notasPorEtapa = notas.reduce((acc, n) => {
    if (!acc[n.Etapa]) acc[n.Etapa] = [];
    acc[n.Etapa].push(n);
    return acc;
  }, {});

  const verificarPendientes = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );

      const pendientes = res.data.some(n => n.Leida === 0);

      setHayNueva(pendientes);
    } catch (err) {
      console.error("Error verificando notificaciones:", err);
    }
  };

  useEffect(() => {
    if (!esInterno) verificarPendientes();
  }, []);

  // SOCKET TIEMPO REAL
  useEffect(() => {
    if (esInterno) return;

    const socket = getSocket();

    // Unir al room de la empresa
    socket.emit("join_empresa", empresaUserNorm);

    const handler = notif => {
      const empresaNotif = notif.Empresa?.trim().toLowerCase();
      if (empresaNotif !== empresaUserNorm) return;

      localStorage.setItem(KEY, "false");

      if (!location.pathname.toLowerCase().includes("not")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // APAGAR CAMPANA AL VER NOTIFICACIONES
  useEffect(() => {
    const ruta = location.pathname.toLowerCase();

    if (
      ruta.includes("dashclient/not") ||
      ruta.includes("dashboard/not") ||
      ruta.includes("not")
    ) {
      localStorage.setItem(KEY, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => {
    localStorage.setItem(KEY, "true");
    setHayNueva(false);
  };

  // RENDER
  return (
    <div className="upSection">
      <div className="status-header">
        <div className="title">
          <h1>Estatus de la Orden</h1>
        </div>

        <div className="search">
          <input
            type="text"
            placeholder="Buscar folio..."
            value={folio}
            onChange={e => setFolio(e.target.value)}
            onKeyDown={e => e.key === "Enter" && buscar()}
          />
          <GoSearch className="icon" onClick={buscar} />
        </div>

        <div className="notif-wrapper" onClick={abrirNotificaciones}>
          <NavLink to="/dashclient/not" className="adminDiv flex">
            <MdNotificationsNone
              className={`icon ${hayNueva ? "new-alert" : ""}`}
            />
            {hayNueva && <span className="notif-dot"></span>}
          </NavLink>
        </div>
      </div>

      {loading && <p className="status-loading">Cargando...</p>}
      {errorMsg && <p className="status-error">{errorMsg}</p>}

      {orden && (
        <>
        <div className="timeline" style={{ "--avance": maxIndex }}>
          {timelineEtapas.map((et, index) => {
            const esActivo = index <= maxIndex;
            const notasEtapa = index === 0 ? [{}] : notasPorEtapa[et.id] || [];

            return (
              <div
                key={et.id}
                className={`timeline-item ${
                  esActivo ? "activo" : "inactivo"
                } ${notasEtapa.length > 0 ? "con-notas" : "sin-notas"}`}
              >
                {/*SOLO EL PRIMER ICONO ABRE EL MODAL */}
                  <div className={`timeline-icon ${index === 0 ? "clickable" : ""}`}
                  onClick={index === 0 ? () => setShowModal(true) : undefined}>
                    {et.icon}
                  </div>

                <div className="timeline-content">
                  <h2>{et.nombre}</h2>

                  {index === 0 ? (
                    <div className=" nota ">
                      <h4>Sistema</h4>
                      <p className="fecha">{orden.Fecha}</p>
                      <p className="descripcion">
                        Orden registrada para {orden.Empresa}.
                      </p>
                    </div>
                  ) : notasEtapa.length === 0 ? (
                    <p className="empty">Sin notas en esta etapa.</p>
                  ) : (
                    notasEtapa.map(n => (
                      <div key={n.ID} className="nota">
                        <h4>{n.Usuario}</h4>
                        <p className="fecha">{n.Fecha}</p>
                        <p className="descripcion">{n.Descripcion}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ================= MODAL SOLO LECTURA ================= */}
        {showModal && (
          <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>Detalle de Orden</h2>
        
            <div className="form-horizontal">
              <div className="inputDiv">
                <label>Folio OS</label>
                  <div className="input">
                    <FaFileInvoice />
                    <input value={orden.Folio_Orden} readOnly />
                  </div>
              </div>
        
              <div className="inputDiv">
                <label>Folio PO</label>
                <div className="input">
                  <FaFileInvoice />
                              <input value={orden.Folio_PO || ""} readOnly />
                            </div>
                          </div>
        
                          <div className="inputDiv">
                            <label>Folio Cot</label>
                            <div className="input">
                              <FaClipboardList />
                              <input value={orden.Folio_Cot} readOnly />
                            </div>
                          </div>
        
                          <div className="inputDiv">
                            <label>Empresa</label>
                            <div className="input">
                              <FaBuilding />
                              <input value={orden.Empresa} readOnly />
                            </div>
                          </div>
        
                          <div className="inputDiv full">
                            <label>Descripción</label>
                            <div className="input textarea">
                              <FaRegEdit />
                              <textarea value={orden.Descripcion} readOnly />
                            </div>
                          </div>
        
                          <div className="inputDiv">
                            <label>Fecha</label>
                            <div className="input">
                              <FaRegCalendarAlt />
                              <input value={orden.Fecha} readOnly />
                            </div>
                          </div>
        
                          <div className="modal-buttons full">
                            <button
                              className="btn cancel"
                              onClick={() => setShowModal(false)}
                            >
                              Cerrar
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  </>
      )}
    </div>
  );
}