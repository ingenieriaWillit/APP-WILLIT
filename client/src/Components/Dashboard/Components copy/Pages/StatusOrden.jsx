import React, { useState, useEffect } from "react";
import "../Pages/StatusOrden.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { GoSearch } from "react-icons/go";
import { MdNotificationsNone } from "react-icons/md";
import { getSocket } from "../../../../socket";

import {
  FaFileInvoice,
  FaClipboardList,
  FaRegEdit,
  FaRegCalendarAlt,
  FaBuilding,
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
  Administrativo: 6,
  Administracion: 6,
  Entregado: 7
};

export default function StatusOrdenCliente() {
  /* ================= USUARIO ================= */
  const usuario = JSON.parse(localStorage.getItem("user"));
  const idUsuario = usuario?.id_usuario;
  const empresaCliente = usuario?.empresa;

  /* ================= STATE ================= */
  const [folio, setFolio] = useState("");
  const [orden, setOrden] = useState(null);
  const [notas, setNotas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [hayNueva, setHayNueva] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const KEY_INTERNO = "notiClienteVistas";
  const location = useLocation();

  /* ================= NOTIFICACIONES ================= */
  useEffect(() => {
    if (localStorage.getItem(KEY_INTERNO) === "true") {
      setHayNueva(false);
    }
  }, []);

  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );
      setHayNueva(res.data.some(n => n.leida === 0));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    verificarNoLeidas();
    const socket = getSocket();

    const handler = notif => {
      if (notif.ID_Usuario !== idUsuario) return;
      localStorage.setItem(KEY_INTERNO, "false");
      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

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

  /* ================= BUSCAR ORDEN ================= */
  const buscar = async () => {
    if (!folio.trim()) return;

    setLoading(true);
    setErrorMsg("");
    setOrden(null);
    setNotas([]);

    try {
      const resOrden = await axios.get(
        `${import.meta.env.VITE_API_URL}/po/${folio}`,
        { params: { empresa: empresaCliente } }
      );

      if (resOrden.data.empresa !== empresaCliente) {
        setErrorMsg("No tienes acceso a esta orden.");
        return;
      }

      const resNotas = await axios.get(
        `${import.meta.env.VITE_API_URL}/progreso/${folio}`,
        { params: { empresa: empresaCliente } }
      );

      setOrden(resOrden.data);
      setNotas(resNotas.data);
    } catch (err) {
      setErrorMsg(
        err.response?.status === 404
          ? "No se encontró la orden o no pertenece a tu empresa."
          : "Error al cargar la orden."
      );
    } finally {
      setLoading(false);
    }
  };

  /* ================= TIMELINE LOGIC ================= */
  const ultimoPasoConNota = Math.max(
    0,
    ...notas.map(n => timelineEtapas.findIndex(e => e.id === n.etapa))
  );

  const maxIndex =
    notas.length > 0
      ? ultimoPasoConNota
      : estatusToMaxIndex[orden?.estatus] ?? 0;

  const notasPorEtapa = notas.reduce((acc, n) => {
    if (!acc[n.etapa]) acc[n.etapa] = [];
    acc[n.etapa].push(n);
    return acc;
  }, {});

  /* ================= RENDER ================= */
  return (
    <div className="upSection">
      <div className="s-header">
        <div className="title">
          <h1>Estatus de Orden de Servicio</h1>
        </div>

        <div className="search">
          <input
            placeholder="Ingresa tu folio"
            value={folio}
            onChange={e => setFolio(e.target.value)}
            onKeyDown={e => e.key === "Enter" && buscar()}
          />
          <GoSearch className="icon" onClick={buscar} />
        </div>

        <div className="notif-wrapper" onClick={abrirNotificaciones}>
          <NavLink to="/dashclient/not">
            <MdNotificationsNone
              className={`icon ${hayNueva ? "new-alert" : ""}`}
            />
            {hayNueva && <span className="notif-dot" />}
          </NavLink>
        </div>
      </div>

      {loading && <p className="status-loading">Cargando...</p>}
      {errorMsg && <p className="status-error">{errorMsg}</p>}

      {orden && (
        <>
          <div className="timeline" style={{ "--avance": maxIndex }}>
            {timelineEtapas.map((et, index) => {
              const activo = index <= maxIndex;
              const notasEtapa =
                index === 0 ? [{}] : notasPorEtapa[et.id] || [];

              return (
                <div
                  key={et.id}
                  className={`timeline-item ${activo ? "activo" : "inactivo"}`}
                >
                  <div
                    className={`timeline-icon ${index === 0 ? "clickable" : ""}`}
                    onClick={index === 0 ? () => setShowModal(true) : undefined}
                  >
                    {et.icon}
                  </div>

                  <div className="timeline-content">
                    <h2>{et.nombre}</h2>

                    {index === 0 ? (
                      <div className="nota">
                        <h4>Sistema</h4>
                        <p className="fecha">{orden.fecha}</p>
                        <p>Orden registrada para {orden.empresa}</p>
                      </div>
                    ) : notasEtapa.length === 0 ? (
                      <p className="empty">Sin notas en esta etapa.</p>
                    ) : (
                      notasEtapa.map(n => (
                        <div key={n.id} className="nota">
                          <h4>{n.usuario}</h4>
                          <p className="fecha">{n.fecha}</p>
                          <p>{n.descripcion}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ================= MODAL DETALLE ORDEN ================= */}
          {showModal && (
            <div className="modal-overlay" onClick={() => setShowModal(false)}>
              <div
                className="modal-content"
                onClick={e => e.stopPropagation()}
              >
                <h2>Detalle de Orden de Servicio</h2>

                <div className="form-horizontal">
                  <div className="inputDiv">
                    <label>Folio OS</label>
                    <div className="input">
                      <FaFileInvoice />
                      <input value={orden.folio_orden} readOnly />
                    </div>
                  </div>

                  <div className="inputDiv">
                    <label>Folio PO</label>
                    <div className="input">
                      <FaFileInvoice />
                      <input value={orden.folio_po || ""} readOnly />
                    </div>
                  </div>

                  <div className="inputDiv">
                    <label>Folio Cot</label>
                    <div className="input">
                      <FaClipboardList />
                      <input value={orden.folio_cot} readOnly />
                    </div>
                  </div>

                  <div className="inputDiv">
                    <label>Empresa</label>
                    <div className="input">
                      <FaBuilding />
                      <input value={orden.empresa} readOnly />
                    </div>
                  </div>

                  <div className="inputDiv full">
                    <label>Descripción</label>
                    <div className="input textarea">
                      <FaRegEdit />
                      <textarea value={orden.descripcion} readOnly />
                    </div>
                  </div>

                  <div className="inputDiv">
                    <label>Fecha</label>
                    <div className="input">
                      <FaRegCalendarAlt />
                      <input value={orden.fecha} readOnly />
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