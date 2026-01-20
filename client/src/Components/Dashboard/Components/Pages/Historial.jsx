import React, { useState, useEffect, useRef } from "react";
import "../Pages/Historial.scss";
import axios from "axios";

import { GoSearch } from "react-icons/go";
import { MdNotificationsNone } from "react-icons/md";
import {
  FaBuilding,
  FaRegEdit,
  FaFileInvoice,
  FaClipboardList,
  FaPaperclip,
  FaRegCalendarAlt
} from "react-icons/fa";
import { IoIosArrowRoundForward } from "react-icons/io";
import { NavLink, useLocation } from "react-router-dom";
import { FaFilePdf } from "react-icons/fa";
import { getSocket } from "../../../../socket";  

const Historial = () => {
  const [ordenes, setOrdenes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [openMenu, setOpenMenu] = useState(null);
   const [fechaDesde, setFechaDesde] = useState("");
    const [fechaHasta, setFechaHasta] = useState("");

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [modo, setModo] = useState("editar");
  const [ordenSeleccionada, setOrdenSeleccionada] = useState(null);

  // Form
  const [folioOS, setFolioOS] = useState("");
  const [folioPO, setFolioPO] = useState("");
  const [folioCot, setFolioCot] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [archivo, setArchivo] = useState(null);

  const [mensaje, setMensaje] = useState("");
  const [statusClass, setStatusClass] = useState("message");
  const location = useLocation();

  //REPORTE
    const [showReporte, setShowReporte] = useState(false);
    const [reporteTipo, setReporteTipo] = useState("todas");
    const [reporteEmpresa, setReporteEmpresa] = useState("");
    const [reporteMes, setReporteMes] = useState("");
    const [reporteAnio, setReporteAnio] = useState("");
    const [previewData, setPreviewData] = useState([]);
    const [loadingPreview, setLoadingPreview] = useState(false);

  // 🔥 FIX: Un solo contenedor para manejar clicks fuera
  const menuContainerRef = useRef(null);

  // 🔔 NOTIFICACIONES
  const [hayNueva, setHayNueva] = useState(false);

  // 🔥 Usuario interno
  const user = JSON.parse(localStorage.getItem("user"));
  const idUsuario = user?.id_usuario;

  const KEY_INTERNO = "notiInternoVistas";

  // Cargar estado inicial campana
  useEffect(() => {
    const vistas = localStorage.getItem(KEY_INTERNO) === "true";
    if (vistas) setHayNueva(false);
  }, []);

  // Cargar órdenes
  useEffect(() => {
    obtenerOrdenes();
  }, []);

  const obtenerOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
      setOrdenes(res.data);
    } catch (error) {
      console.error("Error al cargar órdenes:", error);
    }
  };

 // Verificar NOTIFICACIONES NO LEÍDAS
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );

      const hay = res.data.some((n) => n.leida === 0);
      setHayNueva(hay);
    } catch (error) {
      console.error("Error verificando notificaciones:", error);
    }
  };

  // SOCKET EN TIEMPO REAL
  useEffect(() => {
    verificarNoLeidas();

    const socket = getSocket();
    console.log("Historial conectado al socket 🔌");

    const handler = () => {
      localStorage.setItem(KEY_INTERNO, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // Apagar campana al entrar a /dashboard/noti
  useEffect(() => {
    if (location.pathname.includes("/dashboard/noti")) {
      localStorage.setItem(KEY_INTERNO, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => setHayNueva(false);

  // 🔥 FIX: Detectar click fuera del menú
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target)
      ) {
        setOpenMenu(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Buscador
  const ordenesFiltradas = ordenes.filter((orden) => {
     if (!orden) return false;

    const folio = orden.folio_orden?.toLowerCase() || "";
    const empresa = orden.empresa?.toLowerCase() || "";
    const q = busqueda.toLowerCase().trim();;

    const coincideTexto =
      q === "" || folio.includes(q) || empresa.includes(q);

    // FECHA (RANGO)
    let coincideFecha = true;
    if (orden.fecha) {
      const fechaOrden = orden.fecha.split("T")[0];

      if (fechaDesde && fechaOrden < fechaDesde) coincideFecha = false;
      if (fechaHasta && fechaOrden > fechaHasta) coincideFecha = false;
    }

    return coincideTexto && coincideFecha;
  });

  // 🔥 FIX: Abrir modal
  const abrirModalVer = async (o) => {
    try {
      const folioReal = o.folio_orden || o.folio_os;

      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po/${folioReal}`);
      const os = res.data;

      setOrdenSeleccionada(os);
      setModo("editar");

      setFolioOS(os.folio_orden || os.folio_oS);
      setFolioPO(os.folio_po || "");
      setFolioCot(os.folio_cot || "");
      setEmpresa(os.empresa || "");
      setDescripcion(os.descripcion || "");

      const fechaBD = os.fecha || "";
      const fechaLimpia = fechaBD.includes("T") ? fechaBD.split("T")[0] : fechaBD;
      setFecha(fechaLimpia);

      setShowModal(true);
    } catch (error) {
      console.error("Error cargando orden:", error);
    }
  };

  // Guardar
  const guardarOrden = async (e) => {
    e.preventDefault();

    try {
      const formData = new FormData();
      formData.append("folioOS", folioOS);
      formData.append("folioPO", folioPO);
      formData.append("folioCot", folioCot);
      formData.append("empresa", empresa);
      formData.append("descripcion", descripcion);
      formData.append("fecha", fecha);

      if (archivo) {
        formData.append("archivoPO", archivo);
      } else if (ordenSeleccionada?.archivo_po) {
        formData.append("archivoActual", ordenSeleccionada.archivo_po);
      }

      const folioReal =
        ordenSeleccionada.Folio_Orden ||
        ordenSeleccionada.Folio_OS;

      await axios.put(
        `${import.meta.env.VITE_API_URL}/po/${folioReal}`,
        formData
      );

      setMensaje("Orden actualizada");
      setStatusClass("showMessage");

      setTimeout(() => {
        setShowModal(false);
        obtenerOrdenes();
      }, 1200);

    } catch (error) {
      console.error(error);
      setMensaje("Error al actualizar");
      setStatusClass("showMessage");
    }
  };

  // Eliminar
  const eliminarOrden = async (folio) => {
    if (!window.confirm("¿Seguro que deseas eliminar esta orden?")) return;

    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/po/${folio}`);
      mostrarMensaje("Orden eliminada");
      obtenerOrdenes();
    } catch (error) {
      console.error("Error al eliminar", error);
      mostrarMensaje("Error al eliminar");
    }
  };

  const mostrarMensaje = (texto) => {
    setMensaje(texto);
    setStatusClass("showMessage");

    setTimeout(() => {
      setMensaje("");
      setStatusClass("");
    }, 2500);
  };

  //REPORTE
  const cargarPreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/reporte/preview`,
        {
          tipo: reporteTipo,
          empresa: reporteEmpresa,
          mes: reporteMes,
          anio: reporteAnio,
          desde: fechaDesde,
          hasta: fechaHasta,
        }
      );
      setPreviewData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPreview(false);
    }
  };

  //PDF
  const descargarPDF = async () => {
  const res = await axios.post(
  `${import.meta.env.VITE_API_URL}/reporte/pdf`,
  {
    data: previewData,
    filtros: {
      tipo: reporteTipo,
      empresa: reporteEmpresa,
      mes: reporteMes,
      anio: reporteAnio,
      desde: fechaDesde,
      hasta: fechaHasta
    }
  },
  { responseType: "blob" }
);

  const blob = new Blob([res.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "reporte-ordenes.pdf";
  a.click();

  // 🔥 LIMPIAR FORMULARIO
  setReporteTipo("todas");
  setReporteEmpresa("");
  setReporteMes("");
  setReporteAnio("");
  setPreviewData([]);
};

  return (
    <div className="upSection">

      {/* HEADER */}
      <div className="his-header">
        <div className="title">
          <h1>Órdenes de Servicio</h1>
        </div>

        <div className="search">
          <input
            type="text"
            placeholder="Buscar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <GoSearch className="icon" />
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

      <div className="busqueda">
        <div className="filters">
          <div className="date-filter">
            <label>Desde</label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
            />
          </div>

          <div className="date-filter">
            <label>Hasta</label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
            />
          </div>

          <button
            className="btn-clear"
            onClick={() => {
              setBusqueda("");
              setFechaDesde("");
              setFechaHasta("");
            }}
          >
            Limpiar
          </button>

          <button className="btn-new" onClick={() => setShowReporte(true)}>
            <FaFilePdf className="icon"/>
          </button>
        </div>
      </div>

      {/* MODAL REPORTE */}
      {showReporte && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>Reporte de Órdenes</h2>
            <div className="form-horizontal">
              <div className="inputDiv">
                <label>Tipo</label>
                <select
                  value={reporteTipo}
                  onChange={(e) => setReporteTipo(e.target.value)}
                >
                  <option value="todas">Todas</option>
                  <option value="mes">Por mes</option>
                  <option value="anio">Por año</option>
                </select>
              </div>

              <div className="inputDiv">
                <label>Empresa</label>
                <input
                  value={reporteEmpresa}
                  onChange={(e) => setReporteEmpresa(e.target.value)}
                />
              </div>

              {reporteTipo === "mes" && (
                <div className="inputDiv">
                  <label>Mes</label>
                  <input
                    type="month"
                    value={reporteMes}
                    onChange={(e) => setReporteMes(e.target.value)}
                  />
                </div>
              )}

              {reporteTipo === "anio" && (
                <div className="inputDiv">
                  <label>Año</label>
                  <input
                    type="number"
                    value={reporteAnio}
                    onChange={(e) => setReporteAnio(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="modal-buttons">
              <button className="btn" onClick={cargarPreview}>
                Ver preview
              </button>
              {previewData.length > 0 && (
                <button className="btn" onClick={descargarPDF}>
                  Descargar PDF
                </button>
              )}
              <button className="btn cancel" onClick={() => setShowReporte(false)}>
                Cerrar
              </button>
            </div>

            {loadingPreview && <p>Cargando preview...</p>}

            {previewData.length > 0 && (
              <div className="preview-table">
                <table>
                  <thead>
                    <tr>
                      <th>Folio</th>
                      <th>Empresa</th>
                      <th>Descripción</th>
                      <th>Fecha</th>
                      <th>Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((o) => (
                      <tr key={o.folio_orden}>
                        <td>{o.folio_orden}</td>
                        <td>{o.empresa}</td>
                        <td>{o.descripcion}</td>
                        <td>{o.fecha}</td>
                        <td>{o.estatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* TABLA */}
      <div className="po-table" ref={menuContainerRef}>
        <table>
          <thead>
            <tr>
              <th>Folio</th>
              <th>Empresa</th>
              <th>Descripción</th>
              <th>Fecha</th>
              <th>Entrega</th>
              <th>Status</th>
              <th>Acciones</th>
            </tr>
          </thead>

          <tbody>
            {ordenesFiltradas.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: "center" }}>
                  No hay servicios registrados
                </td>
              </tr>
            ) : (
              ordenesFiltradas.map((o) => {
                const folioReal = o.folio_orden || o.folio_os;

                return (
                  <tr key={folioReal}>
                    <td>{folioReal}</td>
                    <td>{o.empresa}</td>
                    <td>{o.descripcion}</td>
                    <td>{o.fecha}</td>
                    <td>{o.fecha_entrega || "Pendiente"}</td>

                    <td>
                      <span className={`status ${o.estatus?.toLowerCase()}`}>
                        {o.estatus}
                      </span>
                    </td>

                    <td className="menu-cell">
                      <div className="menu-wrapper">
                        <button
                          className="menu-btn"
                          onClick={() =>
                            setOpenMenu(openMenu === folioReal ? null : folioReal)
                          }
                        >
                          ⋮
                        </button>

                        {openMenu === folioReal && (
                          <div className="menu-dropdown">
                            <button
                              className="update"
                              onClick={() => abrirModalVer(o)}
                            >
                              Ver detalles
                            </button>

                            <button
                              className="delete"
                              onClick={() => eliminarOrden(folioReal)}
                            >
                              Eliminar
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Editar Orden</h2>

            <form onSubmit={guardarOrden} className="form form-horizontal">

              <div className="inputDiv">
                <label>Folio OS</label>
                <div className="input">
                  <FaRegEdit />
                  <input type="text" value={folioOS} readOnly />
                </div>
              </div>

              <div className="inputDiv">
                <label>Folio PO</label>
                <div className="input">
                  <FaFileInvoice />
                  <input
                    type="text"
                    value={folioPO}
                    onChange={(e) => setFolioPO(e.target.value)}
                  />
                </div>
              </div>

              <div className="inputDiv">
                <label>Folio Cot</label>
                <div className="input">
                  <FaClipboardList />
                  <input
                    type="text"
                    value={folioCot}
                    onChange={(e) => setFolioCot(e.target.value)}
                  />
                </div>
              </div>

              <div className="inputDiv">
                <label>Empresa</label>
                <div className="input">
                  <FaBuilding />
                  <input
                    type="text"
                    value={empresa}
                    onChange={(e) => setEmpresa(e.target.value)}
                  />
                </div>
              </div>

              <div className="inputDiv full">
                <label>Descripción</label>
                <div className="input textarea">
                  <FaRegEdit />
                  <textarea
                    rows="3"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                  ></textarea>
                </div>
              </div>

              <div className="inputDiv">
                <label>Fecha</label>
                <div className="input">
                  <FaRegCalendarAlt />
                  <input
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                  />
                </div>
              </div>

              <div className="inputDiv">
                <label>Archivo PO</label>
                <div className="input">
                  <FaPaperclip />
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setArchivo(e.target.files[0])}
                  />
                </div>
              </div>

              <div className="modal-buttons full">
                <button type="submit" className="btn">
                  Actualizar
                  <IoIosArrowRoundForward className="icon" />
                </button>

                <button type="button" className="btn cancel" onClick={() => setShowModal(false)}>
                  Cerrar
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default Historial;