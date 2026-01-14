import React, { useState, useEffect, useRef } from "react";
import "./Historial.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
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

  const menuContainerRef = useRef(null);

  const [hayNueva, setHayNueva] = useState(false);
  const location = useLocation();

  // 🔥 OBTENER USUARIO
  const user = JSON.parse(localStorage.getItem("user"));
  const idUsuario = user?.ID_Usuario;
  const empresaUsuario = user?.Empresa || "";
  const empresaUserNorm = empresaUsuario.trim().toLowerCase();
  const rolUsuario = user?.Rol_Usuario || "Cliente";

  const KEY = "notiClienteVistas";

  useEffect(() => {
    if (localStorage.getItem(KEY) === "true") setHayNueva(false);
  }, []);

  // Cargar órdenes
  useEffect(() => {
    obtenerOrdenes();
  }, []);

  const obtenerOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);

      let lista = res.data;

      // 🔥 FILTRAR SI ES CLIENTE
      if (rolUsuario === "Cliente") {
        lista = lista.filter(
          (o) =>
            o.Empresa?.toLowerCase() === empresaUsuario.toLowerCase()
        );
      }

      setOrdenes(lista);
    } catch (error) {
      console.error("Error al cargar órdenes:", error);
    }
  };

  // Detectar click fuera del menú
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

  // Buscador (filtra dentro de las órdenes ya filtradas por empresa)
  const ordenesFiltradas = ordenes.filter((orden) => {
     if (!orden) return false;

    const folio = orden.Folio_Orden?.toLowerCase() || "";
    const empresa = orden.Empresa?.toLowerCase() || "";
    const q = busqueda.toLowerCase().trim();;

    const coincideTexto =
      q === "" || folio.includes(q) || empresa.includes(q);

    // FECHA (RANGO)
    let coincideFecha = true;
    if (orden.Fecha) {
      const fechaOrden = orden.Fecha.split("T")[0];

      if (fechaDesde && fechaOrden < fechaDesde) coincideFecha = false;
      if (fechaHasta && fechaOrden > fechaHasta) coincideFecha = false;
    }

    return coincideTexto && coincideFecha;
  });

  const abrirModalVer = async (o) => {
    try {
      const folioReal = o.Folio_Orden || o.Folio_OS;

      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po/${folioReal}`);
      const os = res.data;

      setOrdenSeleccionada(os);
      setModo("editar");

      setFolioOS(os.Folio_Orden || os.Folio_OS);
      setFolioPO(os.Folio_PO || "");
      setFolioCot(os.Folio_Cot || "");
      setEmpresa(os.Empresa || "");
      setDescripcion(os.Descripcion || "");

      const fechaBD = os.Fecha || "";
      const fechaLimpia = fechaBD.includes("T") ? fechaBD.split("T")[0] : fechaBD;
      setFecha(fechaLimpia);

      setShowModal(true);
    } catch (error) {
      console.error("Error cargando orden:", error);
    }
  };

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
      } else if (ordenSeleccionada?.Archivo_PO) {
        formData.append("archivoActual", ordenSeleccionada.Archivo_PO);
      }

      const folioReal =
        ordenSeleccionada.Folio_Orden || ordenSeleccionada.Folio_OS;

      await axios.put(`${import.meta.env.VITE_API_URL}/po/${folioReal}`, formData);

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

  const eliminarOrden = async (folio) => {
    if (!window.confirm("¿Eliminar esta orden?")) return;

    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/po/${folio}`);
      obtenerOrdenes();
      alert("Orden eliminada");
    } catch (err) {
      console.error(err);
      alert("Error al eliminar");
    }
  };

// VERIFICAR NOTIFICACIONES NO LEÍDAS (BACKEND NUEVO)
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`);

      const hay = res.data.some(
        (n) => n.Leida === 0
      );

      setHayNueva(hay);
    } catch (err) {
      console.error("Error verificando notificaciones:", err);
    }
  };

  useEffect(() => {
    verificarNoLeidas();
  }, []);

  // SOCKET
  useEffect(() => {
    const socket = getSocket();

    const handler = (notif) => {
      const empresaNotif = notif.Empresa?.toLowerCase();
      if (empresaNotif !== empresaUserNorm) return;

      localStorage.setItem(KEY, "false");

      if (!location.pathname.includes("/dashclient/not")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname.includes("/dashclient/not")) {
      localStorage.setItem(KEY, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);


  return (
    <div className="upSection">
      {/* HEADER */}
      <div className="historial-header">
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

        <div className="adminDiv notif-wrapper">
          <NavLink to="/dashclient/not" onClick={() => setHayNueva(false)}>
            <MdNotificationsNone className={`icon ${hayNueva ? "new-alert" : ""}`} />
            {hayNueva && <span className="notif-dot"></span>}
          </NavLink>
        </div>
      </div>

      <div className="busqueda-u">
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
        </div>
      </div>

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
                const folioReal = o.Folio_Orden || o.Folio_OS;

                return (
                  <tr key={folioReal}>
                    <td>{folioReal}</td>
                    <td>{o.Empresa}</td>
                    <td>{o.Descripcion}</td>
                    <td>{o.Fecha}</td>
                    <td>{o.Fecha_Entrega || "Pendiente"}</td>

                    <td>
                      <span className={`status ${o.Estatus?.toLowerCase()}`}>
                        {o.Estatus}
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

                            {/* SOLO ADMINISTRATIVOS PUEDEN BORRAR */}
                            {rolUsuario !== "Cliente" && (
                              <button
                                className="delete"
                                onClick={() => eliminarOrden(folioReal)}
                              >
                                Eliminar
                              </button>
                            )}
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

                <button
                  type="button"
                  className="btn cancel"
                  onClick={() => setShowModal(false)}
                >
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