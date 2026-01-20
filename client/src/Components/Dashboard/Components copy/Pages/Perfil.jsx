import React, { useEffect, useState } from "react";
import "../Pages/Perfil.scss";
import { MdNotificationsNone } from "react-icons/md";
import { FaUser } from "react-icons/fa";
import { MdMarkEmailRead } from "react-icons/md";
import { IoMdBusiness } from "react-icons/io";
import { BsFillTelephoneFill } from "react-icons/bs";
import { IoDocuments } from "react-icons/io5";
import axios from "axios";

import { getSocket } from "../../../../socket";
import { NavLink, useLocation } from "react-router-dom";

const Perfil = () => {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  // Campana
  const [hayNueva, setHayNueva] = useState(false);
  const location = useLocation();

  const userLocal = JSON.parse(localStorage.getItem("user"));
  const idUsuario = userLocal?.id_usuario;
  const empresaUserNorm = userLocal?.empresa?.trim().toLowerCase();

  const KEY = "notiClienteVistas";

  useEffect(() => {
    if (localStorage.getItem(KEY) === "true") setHayNueva(false);
  }, []);

  // Cargar perfil
  useEffect(() => {
    const userData = JSON.parse(localStorage.getItem("user"));
    if (!userData?.correo) {
      console.error("Usuario no encontrado en sesión");
      setCargando(false);
      return;
    }

    fetch(`${import.meta.env.VITE_API_URL}/perfil/${userData.correo}`)
      .then((res) => res.json())
      .then((data) => {
        setUsuario(data);
        setCargando(false);
      })
      .catch((error) => {
        console.error("Error al obtener perfil:", error);
        setCargando(false);
      });
  }, []);

  // VERIFICAR NO LEÍDAS
  useEffect(() => {
    const verificar = async () => {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`);
      const hay = res.data.some(n => n.leida === 0);
      setHayNueva(hay);
    };
    verificar();
  }, []);

  // SOCKET
  useEffect(() => {
    const socket = getSocket();

    const handler = notif => {
      if (notif.empresa?.toLowerCase() !== empresaUserNorm) return;

      localStorage.setItem(KEY, "false");

      if (!location.pathname.includes("/dashclient/not")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);
    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  // APAGAR CAMPANA
  useEffect(() => {
    if (location.pathname.includes("/dashclient/not")) {
      localStorage.setItem(KEY, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  if (cargando) return <p>Cargando perfil...</p>;
  if (!usuario) return <p>No se pudo cargar la información del usuario.</p>;

  return (
    <div className="upSection">
      <div className="user-header flex">
        <div className="title">
          <h1>Mi Cuenta</h1>
        </div>

        <div className="adminDiv notif-wrapper">
          <NavLink to="/dashclient/not" onClick={() => setHayNueva(false)}>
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
              <h2>{usuario.nombre}</h2>
              <p>{usuario.empresa}</p>
            </div>
          </div>

          <div className="perfil-info">
            <div className="info-item">
              <MdMarkEmailRead size={20} />
              <span>{usuario.correo}</span>
            </div>

            <div className="info-item">
              <IoMdBusiness size={20} />
              <span>{usuario.empresa}</span>
            </div>

            <div className="info-item">
              <BsFillTelephoneFill size={20} />
              <span>{usuario.telefono}</span>
            </div>

            <div className="info-item total">
              <IoDocuments size={22} />
              <span>
                Total de órdenes de servicio:{" "}
                <strong>{usuario.totalOrdenes}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Perfil;