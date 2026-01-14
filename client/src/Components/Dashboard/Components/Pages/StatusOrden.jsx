import React, { useState, useEffect } from "react";
import "../Pages/StatusOrden.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { getSocket } from "../../../../socket"; 
import { GoSearch } from "react-icons/go";
import { FaFileInvoice } from "react-icons/fa";
import { FaRegEdit } from "react-icons/fa";
import { FaBuilding } from "react-icons/fa6";
import { FaRegCalendarAlt } from "react-icons/fa";
import { FaClipboardList } from "react-icons/fa";
import { MdNotificationsNone } from "react-icons/md";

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
  const usuario = JSON.parse(localStorage.getItem("user"));
  const idUsuario = usuario?.ID_Usuario;

  const [folio, setFolio] = useState("");
  const [orden, setOrden] = useState(null);
  const [notas, setNotas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [showModal, setShowModal] = useState(false);

  const [hayNueva, setHayNueva] = useState(false);
  const KEY_INTERNO = "notiInternoVistas";

  const location = useLocation();

  //  CARGAR ESTADO LOCAL
  useEffect(() => {
    if (localStorage.getItem(KEY_INTERNO) === "true") {
      setHayNueva(false);
    }
  }, []);

  // VERIFICAR NOTIFICACIONES
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );
      setHayNueva(res.data.some((n) => n.Leida === 0));
    } catch (err) {
      console.error("Error verificando notificaciones:", err);
    }
  };

  // SOCKET
  useEffect(() => {
    verificarNoLeidas();

    const socket = getSocket();

    const handler = (notif) => {
      if (notif.ID_Usuario !== idUsuario) return;

      localStorage.setItem(KEY_INTERNO, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // APAGAR CAMPANA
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

  const buscar = async () => {
    if (!folio.trim()) return;

    setShowModal(false);

    setLoading(true);
    setErrorMsg("");

    try {
      const [resOrden, resNotas] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/po/${folio}`),
        axios.get(`${import.meta.env.VITE_API_URL}/progreso/${folio}`)
      ]);

      setOrden(resOrden.data);
      setNotas(resNotas.data);
    } catch (error) {
      console.error(error);
      setErrorMsg(
        error.response?.status === 404
          ? "No se encontró la orden con ese folio."
          : "Error al cargar información del folio."
      );
    } finally {
      setLoading(false);
    }
  };

  // 🔥 Determinar último paso REAL basado en las notas recibidas
  const ultimoPasoConNota = Math.max(
    0,
    ...notas.map(n => timelineEtapas.findIndex(et => et.id === n.Etapa))
  );

  // 🔥 Si hay notas → avanzar solo hasta donde haya nota
  // Si no hay notas → usar estatus general como respaldo
  const maxIndex = notas.length > 0
    ? ultimoPasoConNota
    : (estatusToMaxIndex[orden?.Estatus] ?? 0);

  const notasPorEtapa = notas.reduce((acc, n) => {
    if (!acc[n.Etapa]) acc[n.Etapa] = [];
    acc[n.Etapa].push(n);
    return acc;
  }, {});

//  CALCULAR DÍAS ABIERTA
const calcularDiasAbierta = () => {
  if (!orden?.Fecha) return null;

  const fechaInicio = new Date(orden.Fecha);

  // buscar nota "Entregado"
  const notaEntregado = notas.find(n => n.Etapa === "finalizado");

  const fechaFin = notaEntregado
    ? new Date(notaEntregado.Fecha)
    : new Date(); // hoy si sigue abierta

  const diffMs = fechaFin - fechaInicio;
  const dias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  return dias >= 0 ? dias : 0;
};

const diasAbierta = calcularDiasAbierta();


  return (
    <div className="upSection">
      <div className="s-header">
        <div className="title">
          <h1>Estatus de la Orden</h1>
        </div>

        <div className="search">
          <input
            type="text"
            placeholder="Buscar folio..."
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

      {orden && (
        <div className="orden-duracion">
          {orden.Estatus === "Entregado" ? (
            <span className="cerrada">
              Cerrada en <strong>{diasAbierta}</strong> días
            </span>
          ) : (
            <span className="abierta">
              Abierta desde hace <strong>{diasAbierta}</strong> días
            </span>
          )}
        </div>
      )}

      {loading && <p className="status-loading">Cargando...</p>}
      {errorMsg && <p className="status-error">{errorMsg}</p>}

      {orden && (
        <>
          <div className="timeline" style={{ "--avance": maxIndex }}>
            {timelineEtapas.map((et, index) => {
              const esActivo = index <= maxIndex;
              const notasEtapa =
                index === 0 ? [{}] : notasPorEtapa[et.id] || [];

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
                      <div className="nota">
                        <h4>Sistema</h4>
                        <p className="fecha">{orden.Fecha}</p>
                        <p className="descripcion">
                          Orden registrada para {orden.Empresa}.
                        </p>
                      </div>
                    ) : notasEtapa.length === 0 ? (
                      <p className="empty">Sin notas en esta etapa.</p>
                    ) : (
                      notasEtapa.map((n) => (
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
            <div
              className="modal-overlay"
              onClick={() => setShowModal(false)}
            >
              <div
                className="modal-content"
                onClick={e => e.stopPropagation()}
              >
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