import React, {useState} from "react"
import './Register.css'
import '../../App.scss'
import { Link, useNavigate } from "react-router-dom"


//importar iconos
import {MdMarkEmailRead} from 'react-icons/md'
import { IoIosArrowRoundForward } from "react-icons/io"
import { FaUser } from "react-icons/fa";
import { BsFillTelephoneFill } from "react-icons/bs";
import { IoMdBusiness } from "react-icons/io";
//logos fontawesome 
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLock, faUnlock } from '@fortawesome/free-solid-svg-icons'
import Axios from 'axios';

const Register = () => {

    //USESTATE para inputs
    const [nombre, setNombre] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [number, setTelefono] = useState('')
    const [empresa, setEmpresa] = useState('')
    const [mensaje, setMensaje] = useState("");
    const [statusClass, setStatusClass] = useState("message");

    //mostrar-ocultar contraseña
    const [showPassword, setShowPassword] = useState(false);
    const navigateTo = useNavigate()

    //onclick
    const crearUsuario = async (e)=>{
        e.preventDefault();

        //validaciones
        if (!nombre || !email || !password || !number || !empresa) {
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
        
         try {
            await Axios.post("http://localhost:3002/register", {
                Nombre: nombre,
                Email: email,
                Contrasena: password,
                Telefono: number,
                Empresa: empresa,
            });

            setMensaje("Usuario registrado");
            setStatusClass("showMessage");

            // Limpiar campos
            setNombre("");
            setEmail("");
            setPassword("");
            setTelefono("");
            setEmpresa("");

            setTimeout(() => navigateTo("/"), 2000);
        } catch (error) {
            console.error(error);
            const msg = error.response?.data?.message || "Error al registrarse";
            setMensaje(msg);
            setStatusClass("showMessage");
        }

        // Ocultar mensaje después de unos segundos
        setTimeout(() => {
            setStatusClass("");
            setMensaje("");
        }, 3000);
    }

    return(
        <div className="registerPage flex">
        <div className="container flex">
            <div className="formDiv flex">
                <div className="headerDiv" style={{ position: "relative" }}>

                    {mensaje && (
                        <p className={`message ${statusClass}`}>
                        {mensaje}
                        </p>
                    )}
                </div>

                <form action="" className="form grid">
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
                        <label htmlFor="password">Contraseña</label>
                        <div className="input flex">
                            <FontAwesomeIcon className='icon' icon={showPassword ? faUnlock : faLock} 
                            onClick={() => setShowPassword(!showPassword)} style={{ cursor: "pointer" }}
                            title={showPassword
                                        ? "Ocultar contraseña"
                                        : "Mostrar contraseña"}/>
                            <input type={showPassword ? "text" : "password"} id="password" placeholder="Enter Password" 
                            value={password} onChange={(event)=>{
                                setPassword(event.target.value)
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

                    <button type='submit' className='btn flex' onClick={crearUsuario}>
                        <span>Crear Cuenta</span>
                        <IoIosArrowRoundForward className='icon'/>
                    </button>
                </form>
            </div>
        </div>   
        </div>
    )
}

export default Register