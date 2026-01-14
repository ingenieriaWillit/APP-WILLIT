import React, { useEffect, useState } from "react";
import './listing.scss'
import axios from "axios";

import { FaLongArrowAltRight, FaRegFileAlt } from "react-icons/fa";

const Listing = () => {
  const [ultimasOrdenes, setUltimasOrdenes] = useState([]);

  useEffect(() => {
    obtenerUltimasOrdenes();
  }, []);

  const obtenerUltimasOrdenes = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/po`);
      const ordenadas = res.data.sort(
        (a, b) => new Date(b.Fecha) - new Date(a.Fecha)
      );
      setUltimasOrdenes(ordenadas.slice(0, 4));
    } catch (err) {
      console.error("Error al cargar últimas órdenes:", err);
    }
  };

  return (
    <div className="listingSection">
      <div className="heading flex">
        <h1>Mi Lista</h1>
        <a href="/dashboard/historial" className="btn flex">
          Ver Todas <FaLongArrowAltRight className="icon" />
        </a>
      </div>

      <div className="listingLayout">
        <div className="secContainer">
        {ultimasOrdenes.length === 0 ? (
          <p>No hay órdenes recientes</p>
        ) : (
          ultimasOrdenes.map((orden) => (
            <div
              key={orden.Folio_Orden}
              className={`cardUI ${
                orden.Estatus ? orden.Estatus.toLowerCase() : ""
              }`}
            >
              <div className="cardIcon">
                <FaRegFileAlt />
              </div>

              <div className="cardHeader">
                <h3 className="folio">{orden.Folio_Orden}</h3>
              </div>

              <div className="cardContent">
                <div className="cardRow">
                  <span className="label">Fecha</span>
                  <span className="value">{orden.Fecha}</span>
                </div>

                <div className="cardRow">
                  <span className="label">Estatus</span>
                  <span className="value">{orden.Estatus}</span>
                </div>

                <div className="cardRow">
                  <span className="label">Empresa</span>
                  <span className="value">{orden.Empresa}</span>
                </div>
              </div>
            </div>
          ))
        )}
        </div>

        <aside className="statusLegend">
          <h4>Estatus</h4>

          <div className="legendItem activo">
            <span className="dot"></span>
            <span>Activo</span>
          </div>

          <div className="legendItem administrativo">
            <span className="dot"></span>
            <span>Administrativo</span>
          </div>

          <div className="legendItem operaciones">
            <span className="dot"></span>
            <span>Operaciones</span>
          </div>

          <div className="legendItem entregado">
            <span className="dot"></span>
            <span>Entregado</span>
          </div>

          <div className="legendItem pendiente">
            <span className="dot"></span>
            <span>Pendiente</span>
          </div>
      </aside>
      </div>
    </div>
  );
};

export default Listing;