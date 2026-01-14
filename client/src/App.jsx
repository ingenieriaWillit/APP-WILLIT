import './App.css'
import Dashboard from './Components/Dashboard/Dashboard'
import Login from './Components/Login/Login'
import Register from './Components/Register/Register'
import DashClient from './Components/Dashboard/DashClient'
import StatusOrden from './Components/Dashboard/Components/Pages/StatusOrden'
import PO from './Components/Dashboard/Components/Pages/PO'
import ProgresoOrden from './Components/Dashboard/Components/Pages/ProgresoOrden'
import Historial from './Components/Dashboard/Components/Pages/Historial'
import Perfil from './Components/Dashboard/Components/Pages/Perfil'
import Body from './Components/Dashboard/Components/BodySection/body'
import GestionUsuario from './Components/Dashboard/Components/Pages/GestionUsuario'
import BodyUser from './Components/Dashboard/Components copy/BodySection/bodyUser'
import StatusU from './Components/Dashboard/Components copy/Pages/StatusOrden'
import HistorialU from './Components/Dashboard/Components copy/Pages/Historial'
import PerfilU from './Components/Dashboard/Components copy/Pages/Perfil'
import Noti from './Components/Dashboard/Components/Pages/Notification'
import Not from './Components/Dashboard/Components copy/Pages/Notification'

//importar react router dom
import {
  createBrowserRouter,
  RouterProvider,
  Navigate
} from 'react-router-dom'
//creacion de router
const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/login" replace />
  },
  {
    path: '/login',
    element: <Login />   // aquí ya tienes /login
  },
   {
    path: '/register',
    element: <div><Register/></div>
  },
  {
    path: '/dashboard',
    element: <div><Dashboard/></div>,
    children: [
      { path: '', element: <Body/> }, // contenido principal
      { path: 'status', element: <StatusOrden/> }, 
      { path: 'po', element: <PO/> }, 
      { path: 'progreso', element: <ProgresoOrden/> }, 
      { path: 'historial', element: <Historial/> }, 
      { path: 'perfil', element: <Perfil/> }, 
      { path: 'usuario', element: <GestionUsuario/> },
      { path: 'noti', element: <Noti empresa={JSON.parse(localStorage.getItem("user"))?.Empresa} /> },
    ],
  },
  {
    path: '/dashclient',
    element: <div><DashClient/></div>,
    children: [
      { path: '', element: <BodyUser/> },
      { path: 'statusU', element: <StatusU/> },
      { path: 'historialU', element: <HistorialU/> },
      { path: 'perfilU', element: <PerfilU/> },
      { path: 'not', element: <Not empresa={JSON.parse(localStorage.getItem("user"))?.Empresa} /> },
    ]
  },
])

function App() {

  return (
   <div>
    <RouterProvider router={router}/>
   </div>
  )
}

export default App
