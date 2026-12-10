# ApoyoTec

Sistema web de gestión de préstamos de equipos tecnológicos.

## Descripción del proyecto

ApoyoTec es una plataforma web desarrollada para facilitar la gestión
de préstamos de equipos tecnológicos a estudiantes de la Universidad
Técnica Nacional.

El sistema centraliza las solicitudes, la revisión de documentos,
la administración del inventario, las entregas, las devoluciones,
las incidencias, el mantenimiento y las notificaciones.

## Integrantes

- Stacy Montero Monge
- Daniel López Barrientos
- Siany Solís Barboza
- Abdiel Torres Gómez

## Información académica

- Universidad Técnica Nacional
- Sede del Pacífico
- Ingeniería en Tecnologías de Información
- ITI-621 – Tecnologías y Sistemas Web III
- Profesor: Jorge Ruiz
- III Cuatrimestre, 2026

## Aplicación publicada

Frontend:

https://apoyotec-fe497.web.app

Backend:

https://apoyotec-api.onrender.com

Verificación del servidor:

https://apoyotec-api.onrender.com/api/health

## Tecnologías utilizadas

- React
- Vite
- JavaScript
- HTML y CSS
- Node.js
- Express
- Firebase Authentication
- Cloud Firestore
- Firebase Hosting
- Firebase Cloud Messaging
- Cloudflare R2
- Render
- GitHub
- Mermaid

## Funcionalidades principales

- Registro e inicio de sesión.
- Administración de usuarios y roles.
- Administración del inventario.
- Configuración de períodos y convocatorias.
- Gestión de solicitudes de préstamo.
- Carga y revisión de documentos.
- Entrega y devolución de equipos.
- Control de accesorios.
- Gestión de incidencias.
- Gestión de mantenimiento.
- Gestión de incumplimientos.
- Mensajería y soporte.
- Notificaciones internas y push.
- Generación de reportes PDF.

## Roles del sistema

| Rol | Función |
| --- | --- |
| Administrador | Administración general del sistema. |
| Estudiante | Solicitud y seguimiento de préstamos. |
| Supervisor | Revisión y evaluación de solicitudes. |
| Encargado de entrega | Registro de entregas y devoluciones. |
| Técnico | Revisión y mantenimiento de equipos. |

## Requisitos de instalación

- Git
- Node.js 22
- npm
- Conexión a Internet

## Clonar el repositorio

```bash
git clone https://github.com/Web-III-AbdielTG-UTN-ITI-621/ProyectoWebIII-2026.git

cd ProyectoWebIII-2026
```

## Ejecutar el frontend

Instalar las dependencias:

```bash
npm --prefix frontend ci
```

Verificar que el archivo frontend/.env contenga la configuración
pública de Firebase y la siguiente variable:

```env
VITE_API_URL=https://apoyotec-api.onrender.com
```

Iniciar la aplicación:

```bash
npm --prefix frontend run dev
```

Ingresar desde el navegador a:

http://127.0.0.1:5173

Esta modalidad permite utilizar el backend publicado en Render
sin necesidad de instalar ni ejecutar el servidor localmente.

## Ejecutar el backend localmente

Instalar las dependencias:

```bash
npm --prefix backend ci
```

Configurar las variables de entorno tomando como referencia
el archivo backend/.env.example.

Para ejecutar el backend localmente se requieren credenciales
autorizadas de Firebase y Cloudflare R2.

Iniciar el servidor:

```bash
npm --prefix backend run dev
```

El servidor local utiliza el puerto 3001 por defecto.

Para utilizarlo desde el frontend, dejar VITE_API_URL vacío
y reiniciar Vite.

## Compilar para producción

```bash
npm --prefix frontend run build
```

## Publicar el frontend

Con Firebase CLI instalado y una cuenta autorizada:

```bash
firebase deploy --only hosting --project apoyotec-fe497
```


