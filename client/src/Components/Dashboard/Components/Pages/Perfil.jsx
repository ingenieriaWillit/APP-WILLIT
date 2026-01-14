import React, { useEffect, useState } from "react";
import "../Pages/Perfil.scss";
import { MdNotificationsNone } from "react-icons/md";
import { FaUser } from "react-icons/fa";
import { MdMarkEmailRead } from "react-icons/md";
import { IoMdBusiness } from "react-icons/io";
import { BsFillTelephoneFill } from "react-icons/bs";
import { IoDocuments } from "react-icons/io5";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { getSocket } from "../../../../socket"; 

const Perfil = () => {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [total, setTotal] = useState(0);

  //   DATOS USUARIO INTERNO
  const userLocal = JSON.parse(localStorage.getItem("user"));
  const idUsuario = userLocal?.ID_Usuario; // 🔥 NECESARIO PARA NOTIFICACIONES

  //   NOTIFICACIONES
  const [hayNueva, setHayNueva] = useState(false);
  const location = useLocation();
  const KEY_INTERNO = "notiInternoVistas";

  // Cargar estado inicial de campana
  useEffect(() => {
    const vistas = localStorage.getItem(KEY_INTERNO) === "true";
    if (vistas) setHayNueva(false);
  }, []);

//CARGAR PERFIL
  useEffect(() => {
    const userData = JSON.parse(localStorage.getItem("user"));
    if (!userData?.Correo) {
      console.error("Usuario no encontrado en sesión");
      setCargando(false);
      return;
    }

    fetch(`${import.meta.env.VITE_API_URL}/perfil/${userData.Correo}`)
      .then((res) => res.json())
      .then((data) => {
        setUsuario(data);
        setCargando(false);
      })
      .catch((error) => {
        console.error("Error al obtener perfil:", error);
        setCargando(false);
      });

      cargarOrdenes();
  }, []);

  // Obtener total de órdenes
  const cargarOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
      setTotal(res.data.length); 
    } catch (error) {
      console.error("Error al cargar órdenes:", error);
    }
  };

  // Verificar notificaciones pendientes
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );

      const hay = res.data.some((n) => n.Leida === 0);
      setHayNueva(hay);
    } catch (error) {
      console.error("Error verificando notificaciones:", error);
    }
  };

  useEffect(() => {
    verificarNoLeidas();
  }, []);

  // SOCKET EN TIEMPO REAL
  useEffect(() => {
    const socket = getSocket();
    console.log("🔌 Perfil interno escuchando sockets");

    const handler = () => {
      localStorage.setItem(KEY_INTERNO, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // APAGAR CAMPANA AL ABRIR NOTIFICACIONES
  useEffect(() => {
    if (location.pathname.includes("/dashboard/noti")) {
      localStorage.setItem(KEY_INTERNO, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => setHayNueva(false);

  if (cargando) return <p>Cargando perfil...</p>;
  if (!usuario) return <p>No se pudo cargar la información del usuario.</p>;

  return (
    <div className="upSection">
      <div className="header flex">
        <div className="title">
          <h1>Mi Cuenta</h1>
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

      <div className="perfil-wrapper">
        <div className="perfil-card">
          <div className="perfil-header">
            <div className="perfil-avatar">
              <FaUser />
            </div>
            <div className="perfil-nombre">
              <h2>{usuario.Nombre}</h2>
              <p>{usuario.Empresa}</p>
            </div>
          </div>

          <div className="perfil-info">
            <div className="info-item">
              <MdMarkEmailRead size={20} />
              <span>{usuario.Correo}</span>
            </div>
            <div className="info-item">
              <IoMdBusiness size={20} />
              <span>{usuario.Empresa}</span>
            </div>
            <div className="info-item">
              <BsFillTelephoneFill size={20} />
              <span>{usuario.Telefono}</span>
            </div>
            <div className="info-item total">
              <IoDocuments size={22} />
              <span>
                Total de órdenes de servicio:{" "}
                <strong>{total}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Perfil;
