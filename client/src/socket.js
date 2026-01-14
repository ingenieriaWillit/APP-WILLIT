// client/src/socket.js
import { io } from "socket.io-client";

let socket = null;

// ============================================================
// SOCKET GLOBAL (UNA SOLA INSTANCIA)
// ============================================================
export const getSocket = () => {
    if (!socket) {
        console.log("⚠️ Inicializando WebSocket global...");

        const API = import.meta.env.VITE_API_URL;
        const SOCKET_URL = API.replace(/\/api\/?$/, "");

        socket = io(SOCKET_URL, {
            transports: ["websocket"],
            reconnection: true,
            autoConnect: true
        });

        socket.on("connect", () => {
            console.log("🟢 Socket conectado:", socket.id);
        });

        socket.on("disconnect", () => {
            console.warn("🔌 Socket desconectado:", socket.id);
        });
    }

    return socket;
};

// ============================================================
// CONECTAR SOCKET TRAS LOGIN (MISMA CONEXIÓN)
// ============================================================
export const connectSocket = (user) => {
    const s = getSocket();

    s.auth = {
        correo: user?.Correo,
        empresa: user?.Empresa,
        id: user?.ID_Usuario
    };

    if (!s.connected) s.connect();

    return s;
};

// ============================================================
// DESCONECTAR SOCKET
// ============================================================
export const disconnectSocket = () => {
    if (socket) {
        socket.disconnect();
        console.log("❌ Socket desconectado manualmente");
    }
};