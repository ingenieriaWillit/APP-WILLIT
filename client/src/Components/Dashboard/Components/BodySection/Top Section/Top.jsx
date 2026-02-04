import React, { useEffect, useState } from "react";
import "./top.scss";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { MdNotificationsNone } from "react-icons/md";
import { BsTelephone } from "react-icons/bs";
import { FaLongArrowAltRight } from "react-icons/fa";
import { BsQuestionCircle } from "react-icons/bs";
import { getSocket } from "../../../../../socket";

const Top = () => {
    const location = useLocation();

    const storedUser = localStorage.getItem("user");
    const user = storedUser ? JSON.parse(storedUser) : null;

    const empresaUser = user?.empresa;
    const esInterno = user?.rol_usuario === "Interno";
    const idUsuario = user?.id_usuario;

    console.log("🔍 Usuario en Top:", user);
    console.log("🔍 ID Usuario en Top:", idUsuario);

    const [hayNueva, setHayNueva] = useState(false);
    const [ordenes, setOrdenes] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalMes, setTotalMes] = useState(0);

    const KEY_INTERNO = "notiInternoVistas";

    // VERIFICAR NO LEÍDAS
    const verificarNoLeidas = async () => {
        try {
            if (!idUsuario) {
                console.warn("⚠️ No hay idUsuario en Top.jsx, abortando verificación");
                return;
            }

            const res = await axios.get(`${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`);

            const hayPendientes = res.data.some(n => n.leida === 0);
            setHayNueva(hayPendientes);

        } catch (err) {
            console.error("Error verificando no leídas:", err);
        }
    };

    // SOCKET TIEMPO REAL
    useEffect(() => {
        verificarNoLeidas();

        const socket = getSocket();

        const handler = (data) => {
            const empresaNotif = data.empresa?.toLowerCase();
            const empresaUserNorm = empresaUser?.toLowerCase();

            // Interno → recibe TODO
            // Cliente → recibe solo su empresa
            if (!esInterno && empresaNotif !== empresaUserNorm) return;

            localStorage.setItem(KEY_INTERNO, "false");

            if (!location.pathname.includes("/dashboard/noti")) {
                setHayNueva(true);
            }

            verificarNoLeidas();
        };

        socket.on("nueva_notificacion", handler);
        return () => socket.off("nueva_notificacion", handler);

    }, [location.pathname]);

    // APAGAR CAMPANA AL VER NOTIFICACIONES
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

    // CARGAR ÓRDENES
    useEffect(() => {
        cargarOrdenes();
    }, []);

    const cargarOrdenes = async () => {
        try {
            const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
            const data = res.data;

            setOrdenes(data);
            setTotal(data.length);

            const hoy = new Date();
            const mesActual = hoy.getMonth() + 1;
            const añoActual = hoy.getFullYear();

            const totalMesCalc = data.filter((o) => {
                if (!o.fecha) return false;
                const f = new Date(o.fecha);
                return (
                    f.getMonth() + 1 === mesActual &&
                    f.getFullYear() === añoActual
                );
            }).length;

            setTotalMes(totalMesCalc);
        } catch (err) {
            console.error("Error cargando órdenes:", err);
        }
    };

    return (
        <div className="topSection">
            <div className="headerSection flex">
                <div className="title">
                    <h1>Bienvenido a WilliT Solutions</h1>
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
                            <span><small>{totalMes} Órdenes</small></span>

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
