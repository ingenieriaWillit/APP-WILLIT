import React, { useEffect, useState } from "react";
import "./Login.css";
import "../../App.scss";
import { Link, useNavigate } from "react-router-dom";
import Axios from "axios";

// Importar iconos
import { MdMarkEmailRead } from "react-icons/md";
import { IoIosArrowRoundForward } from "react-icons/io";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLock, faUnlock } from "@fortawesome/free-solid-svg-icons";

// 👉 Importar socket (nuevo flujo)
import { connectSocket } from "../../socket";

const Login = () => {
  // Estados
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginStatus, setLoginStatus] = useState("");
  const [statusClass, setStatusClass] = useState("message");
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();

const handleSubmit = async (e) => {
  e.preventDefault();

  if (!loginEmail || !loginPassword) {
    setLoginStatus("Completa todos los campos.");
    return;
  }

  try {
    const response = await Axios.post(`${import.meta.env.VITE_API_URL}/login`, {
      LoginEmail: loginEmail.trim(),
      LoginPassword: loginPassword.trim(),
    });

    if (response.data.success) {
      // 👇 sacamos el usuario de la respuesta
      const user = response.data.user;
      console.log("📦 RESPONSE DATA:", response.data);

      // ✅ Guardar usuario en localStorage
      const usuarioNormalizado = {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        correo: user.correo,
        empresa: user.empresa,
        rol_usuario: user.rol_usuario
      };

      localStorage.setItem("user", JSON.stringify(usuarioNormalizado));

      // ✅ Conectar socket SOLO DESPUÉS DEL LOGIN y con datos del usuario
      connectSocket(user);

      setLoginEmail("");
      setLoginPassword("");
      setLoginStatus("");

      // Redirección según el rol
      const redirectPath = response.data.redirect;
      navigate(redirectPath);
    } else {
      setLoginStatus("Datos incorrectos.");
    }
  } catch (error) {
    console.error(error);
    setLoginStatus(error.response?.data?.message || "Error al iniciar sesión.");
  }
};

  // Mostrar mensaje temporal
  useEffect(() => {
    if (loginStatus !== "") {
      setStatusClass("showMessage");
      const timer = setTimeout(() => setStatusClass("message"), 4000);
      return () => clearTimeout(timer);
    }
  }, [loginStatus]);

  return (
    <div className="loginPage flex">
      <div className="container flex">
        {/* Lado izquierdo (video + texto) */}
        <div className="videoDiv">
          <video src="/video.mp4" autoPlay muted loop></video>
          <div className="textDiv"></div>
        </div>

        {/* Lado derecho (formulario) */}
        <div className="formDiv flex">
          <div className="headerDiv" style={{ position: "relative" }}>
            <img src="/logo.png" alt="Logo de la empresa" />
            {loginStatus && (
              <span className={`message ${statusClass}`}>
                {loginStatus}
              </span>
            )}
          </div>

          <form className="form grid">
            {/*<span className={statusClass}>{loginStatus}</span>*/}

            {/* Campo de correo */}
            <div className="inputDiv">
              <label htmlFor="email">Correo</label>
              <div className="input flex">
                <MdMarkEmailRead className="icon" />
                <input
                  type="email"
                  id="email"
                  placeholder="Ingresa tu correo"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Campo de contraseña */}
            <div className="inputDiv">
              <label htmlFor="password">Contraseña</label>
              <div className="input flex">
                <FontAwesomeIcon
                  className="icon"
                  icon={showPassword ? faUnlock : faLock}
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ cursor: "pointer" }}
                  title={
                    showPassword
                      ? "Ocultar contraseña"
                      : "Mostrar contraseña"
                  }
                />
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  placeholder="Ingresa tu contraseña"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>
            </div>

            <button type="button" className="btn flex" onClick={handleSubmit}>
              <span>Iniciar Sesión</span>
              <IoIosArrowRoundForward className="icon" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;