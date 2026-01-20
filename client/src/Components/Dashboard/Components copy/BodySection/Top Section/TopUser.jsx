import React, { useEffect, useState } from "react";
import "./top.css";
import "./top.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { MdNotificationsNone } from "react-icons/md";
import { FaLongArrowAltRight } from "react-icons/fa";
import { BsQuestionCircle } from "react-icons/bs";
import { BsTelephone } from "react-icons/bs";
import { getSocket } from "../../../../../socket";

const Top = () => {
  const location = useLocation();

  const user = JSON.parse(localStorage.getItem("user")) || {};
  const empresaUsuario = user.empresa || "";
  const idUsuario = user.id_usuario;
  const rolUsuario = user.rol_usuario || "Cliente";
  const esInterno = rolUsuario === "Interno";

  const [hayNueva, setHayNueva] = useState(false);
  const [ordenes, setOrdenes] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalMes, setTotalMes] = useState(0);

  const KEY = "notiClienteVistas";

  // Revisar si ya había entrado a notificaciones
  useEffect(() => {
    const checkStorage = () => {
      const vistas = localStorage.getItem(KEY) === "true";
      setHayNueva(!vistas);
    };

    checkStorage();

    window.addEventListener("storage", checkStorage);

    return () => window.removeEventListener("storage", checkStorage);
  }, []);

  // VERIFICAR NO LEÍDAS (nuevo backend)
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`);
      const tienePendientes = res.data.some(n => n.leida === 0);
      setHayNueva(tienePendientes);
    } catch (error) {
      console.error("Error al verificar no leídas:", error);
    }
  };

  // SOCKET
  useEffect(() => {
    verificarNoLeidas();
    const socket = getSocket();

    const handler = (data) => {
      const empresaNotif = (data.empresa || "").toLowerCase();
      const empresaLocal = (empresaUsuario || "").toLowerCase();

      if (!esInterno && empresaNotif !== empresaLocal) return;

      localStorage.setItem(KEY, "false");

      if (!location.pathname.includes("/dashclient/not")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  useEffect(() => {
    verificarNoLeidas();
  }, [location.pathname]);

  // Apagar campana al entrar
  useEffect(() => {
    if (location.pathname.includes("/dashclient/not")) {
      localStorage.setItem(KEY, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => {
    localStorage.setItem(KEY, "true");
    setHayNueva(false);
    window.dispatchEvent(new Event("storage"));
  };

  // Cargar órdenes del cliente
  useEffect(() => {
    cargarOrdenes();
  }, []);

  const cargarOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
      let filtradas = res.data;

      if (!esInterno && empresaUsuario) {
        filtradas = filtradas.filter(
          (o) => o.empresa?.toLowerCase() === empresaUsuario.toLowerCase()
        );
      }

      setOrdenes(filtradas);
      setTotal(filtradas.length);

      const mes = new Date().getMonth() + 1;
      const año = new Date().getFullYear();

      const totalMesCalc = filtradas.filter((o) => {
        const f = new Date(o.fecha);
        return f.getMonth() + 1 === mes && f.getFullYear() === año;
      }).length;

      setTotalMes(totalMesCalc);
    } catch (err) {
      console.error("Error al cargar órdenes:", err);
    }
  };

  return (
    <div className="topSection">
      <div className="headerSection flex">
        <div className="title">
          <h1>Bienvenido a WilliT Solutions</h1>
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

      <div className="cardSection flex">
        <div className="rightCard flex">
          <div className="blueCard flex">
            <div className="total"><span>Total</span></div>
            <div className="percentage">
              <span className="text">Órdenes de Servicio</span>
              <div className="flex"><span className="line"></span></div>
            </div>
            <div className="total2"><h2>{total}</h2></div>
          </div>
        </div>

        <div className="leftCard flex">
          <div className="main flex">
            <div className="textDiv">
              <h1>Total Este Mes</h1>
              <small>{totalMes} Órdenes</small>

              <NavLink to="/dashboard/historial" className="flex link">
                Ir a mis órdenes <FaLongArrowAltRight className="icon" />
              </NavLink>
            </div>
          </div>

          <div className="sideBarCard">
            <BsQuestionCircle className="icon"/>
            <div className="cardContent">
              <div className="circle1"></div>
              <div className="circle2"></div>

              <h3>Atención al Cliente</h3>
              <p>Contáctanos para más preguntas</p>
              <p className="btn"> <BsTelephone /> 664 254 4074 </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Top;