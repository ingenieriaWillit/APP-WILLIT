import React from "react";
import "../Pages/PO.scss"
import { useState, useEffect, useRef } from "react";
import { GoSearch } from "react-icons/go";
import { FaPlus } from "react-icons/fa";
import { FaFilePdf } from "react-icons/fa";
import { MdNotificationsNone } from "react-icons/md";
import axios from "axios";
import { IoIosArrowRoundForward } from "react-icons/io";
import { FaRegFileAlt, FaFileInvoice, FaClipboardList, FaBuilding, FaRegEdit, FaPaperclip, FaRegCalendarAlt, FaEdit, FaTrash } from "react-icons/fa";
import * as pdfjsLib from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.mjs?url";
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
import { NavLink, useLocation } from "react-router-dom";
import { getSocket } from "../../../../socket"; 

const PO = () => {
  const [showModal, setShowModal] = useState(false);
  const [modo, setModo] = useState("crear"); 
  const [ordenes, setOrdenes] = useState([]);
  const [ordenSeleccionada, setOrdenSeleccionada] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [mensaje, setMensaje] = useState("");
const [statusClass, setStatusClass] = useState("");
 const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");

  //REPORTE
  const [showReporte, setShowReporte] = useState(false);
  const [reporteTipo, setReporteTipo] = useState("todas");
  const [reporteEmpresa, setReporteEmpresa] = useState("");
  const [reporteMes, setReporteMes] = useState("");
  const [reporteAnio, setReporteAnio] = useState("");
  const [previewData, setPreviewData] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // FORMULARIO
  const [folioOS, setFolioOS] = useState("");
  const [folioPO, setFolioPO] = useState("");
  const [folioCot, setFolioCot] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [archivo, setArchivo] = useState(null);

  // Notificaciones
  const [hayNueva, setHayNueva] = useState(false);
  const location = useLocation();
  const KEY = "notiInternoVistas";

  // Usuario interno
  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;
  const idUsuario = user?.id_usuario;
  console.log("🔍 Usuario en PO:", user);
  console.log("🔍 idUsuario en PO:", idUsuario);

  const menuRef = useRef(null);

  // LEER  NOTIFICACIONES VISTAS
  useEffect(() => {
    const vistas = localStorage.getItem(KEY) === "true";
    if (vistas) setHayNueva(false);
  }, []);

  // VERIFICAR NOTIFICACIONES NO LEÍDAS
  const verificarNoLeidas = async () => {
    if (!idUsuario) return;
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );

      const hay = (res.data || []).some((n) => Number(n.leida) === 0);
      setHayNueva(hay);
    } catch (err) {
      console.error("Error verificando notificaciones:", err);
    }
  };

  useEffect(() => {
    verificarNoLeidas();
  }, [idUsuario]);

  // SOCKET — INTERNO SIEMPRE ESCUCHA TODO
  useEffect(() => {
    const socket = getSocket();
    console.log("🔌 PO interno escuchando sockets");

    const handler = () => {
      localStorage.setItem(KEY, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
      verificarNoLeidas();
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname, idUsuario]);

  // APAGAR CAMPANA AL ABRIR NOTIFICACIONES
  useEffect(() => {
    if (location.pathname.includes("/dashboard/noti")) {
      localStorage.setItem(KEY, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => {
    localStorage.setItem(KEY, "true");
    setHayNueva(false);
  };

  // Fecha actual YYYY-MM-DD
  const fechaActual = () => {
    const hoy = new Date();
    return hoy.toISOString().split("T")[0];
  };

  // Buscar órdenes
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

  // Generar Folio
  const generarFolioOS = (empresaVal, folioCotVal) => {
    if (!empresaVal || !folioCotVal) return "";

    const anio = new Date().getFullYear();

    const emp3 = empresaVal.trim().toUpperCase().replace(/\s+/g, "").substring(0, 3);
    const primeraLetra = folioCotVal.trim().toUpperCase().charAt(0);
    const ultimos2 = folioCotVal.trim().slice(-2);
    return `OS-${emp3}-${primeraLetra}${ultimos2}-${anio}`;
  };

  // Regenerar folioOS cuando cambien empresa o cot
  useEffect(() => {
    const nuevo = generarFolioOS(empresa, folioCot);
    setFolioOS(nuevo);
  }, [empresa, folioCot]);

  // Extraer texto del PDF
  const extraerTextoPDF = async (file) => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let textoCompleto = "";

    // leer solo primeras 2 páginas para performance
    const paginas = Math.min(pdf.numPages, 2);

    for (let i = 1; i <= paginas; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item) => item.str).join(" ");
      textoCompleto += pageText + "\n";
    }

    return textoCompleto;
  };

  // Procesar PDF:
  // - Detectar Folio PO
  // - Detectar Empresa Cliente 
  // - Asignar fecha actual
  const procesarPDF = async (file) => {
    try {
      const textoRaw = await extraerTextoPDF(file);
      const texto = textoRaw.toUpperCase();

      let poNumero = "";

      let m = texto.match(/PURCHASE ORDER NUMBER\s+(\d{3,})/i);
      if (!m) m = texto.match(/PO NUMBER\s+(\d{3,})/i);
      if (!m) m = texto.match(/\bPO[-\s]?(\d{3,})\b/i);

      if (m && m[1]) {
        poNumero = m[1];
        setFolioPO(`PO-${poNumero}`);
      }

      const regexEmpresa =
        /([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ0-9\.\,&\- ]{5,}(S\.?A\.?|SA DE CV|S DE RL DE CV|S\.? DE R\.?L\.? DE C\.?V\.?|S DE R L DE C V))/g;

      const coincidencias = [...texto.matchAll(regexEmpresa)];
      let empresaCliente = "";

      for (const c of coincidencias) {
        const cand = c[0].trim();
        if (!/WILLIT/i.test(cand)) {
          empresaCliente = cand;
          break;
        }
      }

      if (!empresaCliente && coincidencias.length > 0) {
        empresaCliente = coincidencias[0][0].trim();
      }

      if (empresaCliente) {
        setEmpresa(empresaCliente);
      }

      setFecha(fechaActual());
    } catch (err) {
      console.error("Error procesando PDF:", err);
    }
  };

  // Manejar selección de archivo
  const manejarArchivo = async (file) => {
    if (!file) return;
    setArchivo(file);

    setFecha(fechaActual());

    if (file.type === "application/pdf") {
      await procesarPDF(file);
    }
  };

  // Obtener órdenes
  const obtenerOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
      setOrdenes(res.data);
    } catch (error) {
      console.error("Error al obtener órdenes:", error);
    }
  };

  useEffect(() => {
    obtenerOrdenes();
  }, []);

  // Abrir modal crear
  const abrirCrear = () => {
    setModo("crear");
    limpiarFormulario();
    setFecha(fechaActual());
    setShowModal(true);
    setOrdenSeleccionada(null);
  };

  // Abrir modal editar
  const abrirEditar = async (folio) => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po/${folio}`);
      const os = res.data;

      setOrdenSeleccionada(os);
      setFolioOS(os.folio_orden);
      setFolioPO(os.folio_po || "");
      setFolioCot(os.folio_cot || "");
      setEmpresa(os.empresa || "");
      setDescripcion(os.descripcion || "");

      const fechaBD = os.fecha || "";
      const fechaLimpia = fechaBD.includes("T") ? fechaBD.split("T")[0] : fechaBD;
      setFecha(fechaLimpia || fechaActual());

      setModo("editar");
      setShowModal(true);
    } catch (error) {
      console.error("Error al cargar orden:", error);
    }
  };

  // Guardar / Actualizar
  const guardarOrden = async (e) => {
    e.preventDefault();

    if (!folioOS || !folioCot || !empresa || !descripcion || !fecha) {
      setMensaje("Completa los campos obligatorios (Cot, Empresa, Descripción, Fecha)");
      setStatusClass("showMessage");
      setTimeout(() => {
        setMensaje("");
        setStatusClass("");
      }, 3000);
      return;
    }

    try {
      const formData = new FormData();
      formData.append("folioOS", folioOS);
      formData.append("folioPO", folioPO);
      formData.append("folioCot", folioCot);
      formData.append("empresa", empresa);
      formData.append("descripcion", descripcion);

      const fechaLimpia = fecha.includes("T") ? fecha.split("T")[0] : fecha;
      formData.append("fecha", fechaLimpia);

      if (archivo) {
        formData.append("archivoPO", archivo);
      } else if (modo === "editar" && ordenSeleccionada?.archivo_po) {
        formData.append("archivoActual", ordenSeleccionada.archivo_po);
      }

      if (modo === "crear") {
        await axios.post(`${import.meta.env.VITE_API_URL}/po`, formData);
        mostrarMensaje("Orden creada correctamente");
      } else {
        await axios.put(
          `${import.meta.env.VITE_API_URL}/po/${ordenSeleccionada.folio_orden}`,
          formData
        );
        mostrarMensaje("Orden actualizada correctamente");
      }

      setTimeout(() => {
        setShowModal(false);
        obtenerOrdenes();
        verificarNoLeidas();
        setMensaje("");
        setStatusClass("");
      }, 1500);
    } catch (error) {
      console.error("❌ Error al guardar orden:", error);
      const msg = error.response?.data?.message || "Error al guardar orden";
      setMensaje(msg);
      setStatusClass("showMessage");
      setTimeout(() => {
        setMensaje("");
        setStatusClass("");
      }, 3000);
    }
  };

  const mostrarMensaje = (msg) => {
    setMensaje(msg);
    setStatusClass("showMessage");
    setTimeout(() => {
      setMensaje("");
      setStatusClass("");
    }, 2500);
  };

  // Eliminar orden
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

  const limpiarFormulario = () => {
    setFolioOS("");
    setFolioPO("");
    setFolioCot("");
    setEmpresa("");
    setDescripcion("");
    setFecha("");
    setArchivo(null);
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
      <div className="po-header">
        <div className="title">
          <h1>Generar Órdenes de Servicio</h1>
        </div>
        <div className="search">
          <input type="text" placeholder="Buscar" value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}/>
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

      {/* BOTÓN NUEVA ORDEN */}
      <div className="po-container">
        <div className="po-filters">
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

        <button className="btn-new" onClick={abrirCrear}>
          <FaPlus className="icon" />
        </button>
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

      {/* TARJETAS */}
      <div className="cards-container">
        {ordenesFiltradas.map((orden) => (
          <div className="order-card" key={orden.folio_orden}>
            <div className="order-header">
              <h3>{orden.folio_orden}</h3>
              <FaRegFileAlt className="card-icon" />
            </div>

            <p className="order-desc">{orden.descripcion}</p>
            <p className="order-empresa">
              <FaBuilding /> {orden.empresa}
            </p>

            <div className="order-footer">
              <span className="order-date">
                <FaRegCalendarAlt /> {orden.fecha?.split("T")[0]}
              </span>

              <div className="card-actions">
                <FaEdit
                  className="edit-icon"
                  onClick={() => abrirEditar(orden.folio_orden)}
                />
                <FaTrash
                  className="delete-icon"
                  onClick={() => eliminarOrden(orden.folio_orden)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* MODAL */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>{modo === "crear" ? "Nueva Orden de Servicio" : "Editar Orden"}</h2>

            <form
              onSubmit={guardarOrden}
              className="form form-horizontal"
              encType="multipart/form-data"
            >
              {mensaje && <p className={`message ${statusClass}`}>{mensaje}</p>}

              {/* FOLIO OS (solo lectura, autogenerado) */}
              <div className="inputDiv">
                <label htmlFor="folioOS">Folio Orden de Servicio (auto)</label>
                <div className="input">
                  <FaRegFileAlt className="icon" />
                  <input
                    type="text"
                    id="folioOS"
                    value={folioOS}
                    readOnly
                    placeholder="Se genera"
                  />
                </div>
              </div>

              {/* FOLIO PO */}
              <div className="inputDiv">
                <label htmlFor="folioPO">Folio P.O.</label>
                <div className="input">
                  <FaFileInvoice className="icon" />
                  <input
                    type="text"
                    id="folioPO"
                    value={folioPO}
                    onChange={(e) => setFolioPO(e.target.value.toUpperCase())}
                    placeholder="Ej. PO-045"
                  />
                </div>
              </div>

              {/* FOLIO COT */}
              <div className="inputDiv">
                <label htmlFor="folioCot">Folio Cotización</label>
                <div className="input">
                  <FaClipboardList className="icon" />
                  <input
                    type="text"
                    id="folioCot"
                    value={folioCot}
                    onChange={(e) => setFolioCot(e.target.value.toUpperCase())}
                    placeholder="Ej. COT-120"
                  />
                </div>
              </div>

              {/* EMPRESA */}
              <div className="inputDiv">
                <label htmlFor="empresa">Empresa Cliente</label>
                <div className="input">
                  <FaBuilding className="icon" />
                  <input
                    type="text"
                    id="empresa"
                    value={empresa}
                    onChange={(e) => setEmpresa(e.target.value)}
                    placeholder="Nombre empresa"
                  />
                </div>
              </div>

              {/* DESCRIPCIÓN */}
              <div className="inputDiv full">
                <label htmlFor="descripcion">Descripción</label>
                <div className="input textarea">
                  <FaRegEdit className="icon" />
                  <textarea
                    id="descripcion"
                    rows="3"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    placeholder="Describa brevemente la orden"
                  ></textarea>
                </div>
              </div>

              {/* FECHA */}
              <div className="inputDiv">
                <label htmlFor="fecha">Fecha</label>
                <div className="input">
                  <FaRegCalendarAlt className="icon" />
                  <input
                    type="date"
                    id="fecha"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                  />
                </div>
              </div>

              {/* ARCHIVO PO */}
              <div className="inputDiv">
                <label htmlFor="archivoPO">Archivo P.O. (PDF)</label>
                <div className="input">
                  <FaPaperclip className="icon" />
                  <input
                    type="file"
                    id="archivoPO"
                    accept=".pdf"
                    onChange={(e) => manejarArchivo(e.target.files[0])}
                  />
                </div>
              </div>

              <div className="modal-buttons full">
                <button type="submit" className="btn">
                  {modo === "crear" ? "Guardar" : "Actualizar"}
                  <IoIosArrowRoundForward className="icon" />
                </button>
                <button
                  type="button"
                  className="btn cancel"
                  onClick={() => setShowModal(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PO;