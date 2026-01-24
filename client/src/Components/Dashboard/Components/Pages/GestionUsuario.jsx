import React from "react";
import { useState, useEffect, useRef } from "react";
import "../Pages/Usuarios.scss"
import axios from "axios";
//importar iconos
import {MdMarkEmailRead} from 'react-icons/md'
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLock, faUnlock } from "@fortawesome/free-solid-svg-icons";
import { IoIosArrowRoundForward } from "react-icons/io"
import { FaUser } from "react-icons/fa";
import { BsFillTelephoneFill } from "react-icons/bs";
import { IoMdBusiness } from "react-icons/io";
import { GoSearch } from "react-icons/go";
import { MdNotificationsNone } from "react-icons/md";
import { FaPlus } from "react-icons/fa";
import { NavLink, useLocation } from "react-router-dom";
import { getSocket } from "../../../../socket";

const GestionUsuario = () => {
    const [usuarios, setUsuarios] = useState([]);
    const [menuOpen, setMenuOpen] = useState(null);
    const [busqueda, setBusqueda] = useState("");
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState(null);

    //FORMULARIO
    const [nombre, setNombre] = useState('')
    const [email, setEmail] = useState('')
    const [number, setTelefono] = useState('')
    const [empresa, setEmpresa] = useState('')
    const [mensaje, setMensaje] = useState("");
    const [statusClass, setStatusClass] = useState("message");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [confirmPassword, setConfirmPassword] = useState("");
    const location = useLocation();
    const menuRef = useRef(null);

    // DATOS DEL USUARIO INTERNO
    const usuarioLogueado = JSON.parse(localStorage.getItem("user"));
    const idUsuario = usuarioLogueado?.id_usuario;
    const [hayNueva, setHayNueva] = useState(false);
    const KEY_INTERNO = "notiInternoVistas";

    //   RESTAURAR ESTADO DE LA CAMPANA AL CARGAR
    useEffect(() => {
        if (localStorage.getItem(KEY_INTERNO) === "true") {
        setHayNueva(false);
        }
    }, []);

    //   VERIFICAR NOTIFICACIONES NO LEÍDAS (BACKEND NUEVO)
  const verificarNoLeidas = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/notificaciones/${idUsuario}`
      );

      const hay = res.data.some((n) => n.leida === 0);
      setHayNueva(hay);

    } catch (error) {
      console.error("❌ Error verificando no leídas:", error);
    }
  };

  //   SOCKET EN TIEMPO REAL (INTERNO VE TODAS)
  useEffect(() => {
    verificarNoLeidas();

    const socket = getSocket();
    console.log("🔌 GestiónUsuario (interno) conectado al socket");

    const handler = () => {
      localStorage.setItem(KEY_INTERNO, "false");

      if (!location.pathname.includes("/dashboard/noti")) {
        setHayNueva(true);
      }
    };

    socket.on("nueva_notificacion", handler);

    return () => socket.off("nueva_notificacion", handler);
  }, [location.pathname]);

  //   APAGAR CAMPANA AL ENTRAR A /dashboard/noti
  useEffect(() => {
    if (location.pathname.includes("/dashboard/noti")) {
      localStorage.setItem(KEY_INTERNO, "true");
      setHayNueva(false);
    }
  }, [location.pathname]);

  const abrirNotificaciones = () => setHayNueva(false);

    // 🔹 Cargar usuarios desde el backend
    const fetchUsuarios = async () => {
      try {
        if (!usuarioLogueado?.correo) return;
        console.log("📩 Solicitando usuarios, correo logueado:", usuarioLogueado.correo);
        const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/usuarios/${encodeURIComponent(usuarioLogueado.correo)}`
      );
      setUsuarios(response.data);

      } catch (error) {
        console.error("Error al obtener usuarios:", error);
      }
    };

   useEffect(() => {
    fetchUsuarios();
    }, [usuarioLogueado]);

    //cerrar menu con click
    useEffect(() =>{
        const handleClickOutside = (e) => {
        if (!e.target.closest(".menu-wrapper")) {
            setMenuOpen(null);
        }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
        document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const toggleMenu = (id) => {
        setMenuOpen(menuOpen === id ? null : id);
    };

    //ABRIR MODAL EDITAR
    const handleUpdate = (u) => {
        setEditingUser(u.id_usuario);
        setNombre(u.nombre || "");
        setEmail(u.correo || "");
        setTelefono(u.telefono || "");
        setEmpresa(u.empresa || "");
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);

        setShowModal(true);
        setMenuOpen(null);
    };

    //ELIMINAR (INACTIVAR) USUARIO
    const handleDelete = async (id) => {
        if (!window.confirm("¿Seguro que deseas inactivar este usuario?")) return;

        try {
        await axios.put(`${import.meta.env.VITE_API_URL}/usuarios/inactivar/${id}`);
        alert("Usuario desactivado correctamente");
        fetchUsuarios();
        } catch (error) {
        console.error("Error al desactivar usuario:", error);
        alert("Error al desactivar usuario");
        }

        setMenuOpen(null);
    };

    //REGISTRAR USUARIO
    const crearUsuario = async (e)=>{
        e.preventDefault();

        //validaciones
        if (!nombre || !email || !number || !empresa) {
            setMensaje("Completa todos los campos");
            setStatusClass("showMessage");
            setTimeout(() => {
                setStatusClass("");
                setMensaje("");
            }, 3000);
            return;
        }
        const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!correoValido.test(email)) {
            setMensaje("Correo inválido");
            setStatusClass("showMessage");
            setTimeout(() => {
            setStatusClass("");
            setMensaje("");
            }, 3000);
            return;
        }

        try{
           if(editingUser){
            await axios.put(
                `${import.meta.env.VITE_API_URL}/usuarios/${editingUser}`,
                {
                    Nombre: nombre,
                    Correo: email,
                    Telefono: number,
                    Empresa: empresa,
                }
            );

            if (password || confirmPassword) {
                if (password !== confirmPassword) {
                    setMensaje("Las contraseñas no coinciden");
                    setStatusClass("showMessage");
                    return;
                }
                if (password.length < 6) {
                    setMensaje("La contraseña debe tener al menos 6 caracteres");
                    setStatusClass("showMessage");
                    return;
                }
                await axios.post(`${import.meta.env.VITE_API_URL}/password`, {
                    Email: email,
                    NewPassword: password,
                });
            }   
            setMensaje("Usuario actualizado");
           } else{
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/register`, {
                Nombre: nombre,
                Email: email,
                Telefono: number,
                Empresa: empresa,
            });
            console.log("Registro exitoso:", response.data);
            setMensaje("Usuario registrado");
           }

           setStatusClass("showMessage");
           // Actualizar tabla sin recargar
            fetchUsuarios();

            // Limpiar campos
            setNombre("");
            setEmail("");
            setTelefono("");
            setEmpresa("");

            // Cerrar modal
            setTimeout(() => {
                setShowModal(false);
                setMensaje("");
                setStatusClass("");
            }, 2000);
        }catch (error) {
            console.error("Error al guardar usuario:", error);
            console.error("Error en catch:", error.response || error);
            const msg = error.response?.data?.message || "Error al guardar usuario";
            setMensaje(msg);
            setStatusClass("showMessage");
        }

        // Ocultar mensaje después de unos segundos
        setTimeout(() => {
            setStatusClass("");
            setMensaje("");
        }, 3000);
    }

    //Filtro por nombre/correo
    const usuariosFiltrados = usuarios.filter(
        (u) =>
        u.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
        u.correo.toLowerCase().includes(busqueda.toLowerCase()) ||
        u.empresa.toLowerCase().includes(busqueda.toLowerCase())
    );

    return(
        <div className="upSection">
            <div className="u-header">
                <div className="title">
                    <h1>Usuarios</h1>
                </div>
                <div className="search">
                    <input type="text" placeholder="Buscar"
                    value={busqueda} onChange={(e) => setBusqueda(e.target.value)}/>
                    <GoSearch className="icon"/>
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

            <div className="usarios">
                <button className="btn-new" onClick={() => {
                    setEditingUser(null);
                    setNombre("");
                    setEmail("");
                    setTelefono("");
                    setEmpresa("");
                    setMensaje("");
                    setShowModal(true);
                }}>
                    <FaPlus className="icon"/>
                </button>
            </div>

            <div className="usuarios-table">
                    <table>
                        <thead>
                            <tr>
                                <th>Nombre</th>
                                <th>Correo</th>
                                <th>Empresa</th>
                                <th>Teléfono</th>
                                <th>Status</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {usuariosFiltrados.length === 0 ? (
                                <tr>
                                    <td colSpan="6" style={{ textAlign: "center", padding: "1rem" }}>
                                        No hay usuarios registrados
                                    </td>
                                    </tr>
                            ) : (
                                usuariosFiltrados.map((u) =>(
                                    <tr key={u.id_usuario}>
                                        <td>{u.nombre}</td>
                                        <td>{u.correo}</td>
                                        <td>{u.empresa}</td>
                                        <td>{u.telefono}</td>
                                        <td>
                                            <span className={`status ${u.estado}`}>{u.estado}</span>
                                        </td>
                                        <td className="menu-cell">
                                            <div className="menu-wrapper" ref={menuRef}>
                                                <button className="menu-btn" onClick={() => toggleMenu(u.id_usuario)}>
                                                    ⋮
                                                </button>
                                                {menuOpen === u.id_usuario && (
                                                    <div className="menu-dropdown">
                                                    <button className="update" onClick={() => handleUpdate(u)}>
                                                        Actualizar
                                                    </button>
                                                    <button className="delete" onClick={() => handleDelete(u.id_usuario)}>
                                                        Eliminar
                                                    </button>
                                                </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
            </div>

            {/* === MODAL DE REGISTRO === */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>
                            {editingUser ? "Actualizar usuario" : "Registrar nuevo usuario"}
                        </h2>

                        <form onSubmit={crearUsuario} className="form grid">
                            {mensaje && <p className={`message ${statusClass}`}>{mensaje}</p>}
                            <div className="inputDiv">
                                <label htmlFor="nombre">Nombre</label>
                                <div className="input flex">
                                    <FaUser className='icon'/>
                                    <input type="text" id="nombre" placeholder="Enter Nombre" value={nombre} 
                                    onChange={(event)=>{
                                        setNombre(event.target.value)
                                    }}/>
                                </div>
                            </div>

                            <div className="inputDiv">
                                <label htmlFor="email">Correo</label>
                                <div className="input flex">
                                    <MdMarkEmailRead className='icon'/>
                                    <input type="email" id="email" placeholder="Enter Email" value={email} 
                                    onChange={(event)=>{
                                        setEmail(event.target.value)
                                    }}/>
                                </div>
                            </div>

                            <div className="inputDiv">
                                <label htmlFor="number">Teléfono</label>
                                <div className="input flex">
                                    <BsFillTelephoneFill className='icon'/>
                                    <input type="text" id="number" placeholder="Enter Number" value={number} 
                                    onChange={(event)=>{
                                        setTelefono(event.target.value)
                                    }}/>
                                </div>
                            </div>

                            <div className="inputDiv">
                                <label htmlFor="empresa">Empresa</label>
                                <div className="input flex">
                                    <IoMdBusiness className='icon'/>
                                    <input type="text" id="empresa" placeholder="Enter Empresa" value={empresa} 
                                    onChange={(event)=>{
                                        setEmpresa(event.target.value)
                                    }}/>
                                </div>
                            </div>

                            <div className="inputDiv">
                                <label>Nueva contraseña</label>
                                <div className="input flex password-input">
                                    <input type={showPassword ? "text" : "password"}
                                    placeholder="Nueva contraseña" value={password}
                                    onChange={(e) => setPassword(e.target.value)}/>
                                    <FontAwesomeIcon className='icon' icon={showPassword ? faUnlock : faLock}
                                    onClick={() => setShowPassword(!showPassword)} title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}/>
                                </div>
                            </div>

                            <div className="inputDiv">
                                <label>Confirmar Contraseña</label>
                                <div className="input flex password-input">
                                    <input type={showPassword ? "text" : "password"}
                                    placeholder="Confirmar" value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}/>
                                    <FontAwesomeIcon className='icon' icon={showPassword ? faUnlock : faLock}
                                    onClick={() => setShowPassword(!showPassword)} title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}/>
                                </div>
                            </div>

                            <div className="modal-buttons flex">
                                <button type='submit' className='btn flex'>
                                    <span>
                                        {editingUser ? "Guardar cambios" : "Registrar"}
                                    </span>
                                    <IoIosArrowRoundForward className='icon'/>
                                </button>
                                <button type="button" className="btn cancel" onClick={() => {
                                    setShowModal(false);
                                    setEditingUser(null);
                                    setPassword("");
                                    setConfirmPassword("");
                                }}>
                                    Cancelar
                                </button>
                            </div>

                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
export default GestionUsuario;