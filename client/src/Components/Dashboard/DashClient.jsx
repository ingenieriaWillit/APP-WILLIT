import React, { useEffect } from "react";
import Sidebar from '../Dashboard/Components copy/SideBarSection/sidebarUser';
import { Outlet } from "react-router-dom";
import "../../App.scss";
import { getSocket } from "../../socket";

const DashClient = () => {

    useEffect(() => {
        const socket = getSocket();

        socket.on("connect", () => {
            console.log("🔌 Dashboard: socket conectado:", socket.id);
        });

        socket.on("connect_error", (err) => {
            console.error("❌ Error al conectar socket:", err.message);
        });

        return () => {
            socket.off("connect");
            socket.off("connect_error");
        };
    }, []);

    return (
        <div className="dashboard flex">
            <div className="dashboardContainer flex">
                <Sidebar />
                <Outlet />
            </div>
        </div>
    );
};

export default DashClient;