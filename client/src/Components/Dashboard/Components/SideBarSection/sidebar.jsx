import React from "react";
import './sidebar.css'
import './sidebar.scss'
import { NavLink, useNavigate } from "react-router-dom";
import { disconnectSocket } from "../../../../socket"; 

//importar logo e iconos
import logo from '../../Assets/logo.png'
import { IoHomeOutline } from "react-icons/io5";
import { FaRegFileAlt } from "react-icons/fa";
import { FaCheckCircle } from "react-icons/fa";
import { TbReportSearch } from "react-icons/tb";
import { CgSearchFound } from "react-icons/cg";
import { BsQuestionCircle } from "react-icons/bs";
import { BsTelephone } from "react-icons/bs";
import { FaRegUserCircle } from "react-icons/fa";
import { FiLogOut } from "react-icons/fi";
import { FaUserCog } from "react-icons/fa";

const Sidebar = () => {

  const navigate = useNavigate();

  const handleLogout = () => {
    // Borrar datos de usuario
    localStorage.removeItem("user");

    // Desconectar socket
    disconnectSocket();

    // Mandar a login
    navigate("/login");
  };

  return (
    <div className="sideBar grid">
      <div className="logoDiv flex">
        <img src={logo} alt="Image Name" />
        <h2>WilliT Solutions</h2>
      </div>

      <div className="menuDiv">
        <h3 className="divTitle">
          MENU
        </h3>

        <ul className="menuLists grid">
          <li className="listItem">
            <NavLink to="/dashboard" className="menuLink flex">
                <IoHomeOutline className="icon" />
                <span className="smallText">
                    Inicio
                </span>
            </NavLink>
          </li>

          <li className="listItem">
            <NavLink to="/dashboard/po" className="menuLink flex">
              <FaRegFileAlt className="icon" />
              <span className="smallText">O.S.</span>
            </NavLink>
          </li>

          <li className="listItem">
            <NavLink to="/dashboard/progreso" className="menuLink flex">
              <FaCheckCircle className="icon" />
              <span className="smallText">Progreso Orden</span>
            </NavLink>
          </li>

          <li className="listItem">
            <NavLink to="/dashboard/status" className="menuLink flex">
              <CgSearchFound className="icon" />
              <span className="smallText">Estatus Orden</span>
            </NavLink>
          </li>

          <li className="listItem">
            <NavLink to="/dashboard/historial" className="menuLink flex">
              <TbReportSearch className="icon" />
              <span className="smallText">Historial</span>
            </NavLink>
          </li>

          <li className="listItem">
            <NavLink to="/dashboard/usuario" className="menuLink flex">
              <FaUserCog className="icon" />
              <span className="smallText">Gestión Usuario</span>
            </NavLink>
          </li>
        </ul>
      </div>

      <div className="settingsDiv">
        <h3 className="divTitle">
          CONFIGURACIÓN
        </h3>
        <ul className="menuLists grid">
          <li className="listItem">
            <NavLink to="/dashboard/perfil" className="menuLink flex">
              <FaRegUserCircle className="icon" />
              <span className="smallText">Mi Cuenta</span>
            </NavLink>
          </li>

          <li className="listItem">
            <a 
              className="menuLink flex"
              onClick={(e) => {
                e.preventDefault();
                handleLogout();
              }}
              style={{ cursor: "pointer" }}
            >
              <FiLogOut className="icon" />
              <span className="smallText">Cerrar Sesión</span>
            </a>
          </li>
        </ul>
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
  );
};

export default Sidebar;
