# PalCole Frontend (`palcole-astro`)

Aplicación web de **PalCole**, la plataforma escolar para que los estudiantes del centro educativo puedan comprar, vender, intercambiar o regalar material académico de segunda mano, consultar promociones, gestionar favoritos, comunicarse mediante mensajería interna y editar su perfil de usuario.

## Stack tecnológico

### Frontend
- **Framework**: [Astro](https://astro.build/) `^7.4.13`
- **Lenguaje**: TypeScript y HTML/CSS con estilos responsive (`@media`) y paleta global basada en variables CSS
- **Autenticación en cliente**: JWT (`access_token` y `refresh_token`) gestionado en `sessionStorage` con renovación automática (`src/services/tokenService.ts`)

### Backend asociado (`palcole-backend`)
- **Framework**: Spring Boot `4.1.2` con **Java 25**
- **Base de datos**: MySQL 8 (`palcole`)
- **Seguridad**: Spring Security + JWT (`Bearer <token>`) y CORS habilitado para `http://localhost:4321`
- **Almacenamiento de imágenes**: Cloudinary (opcional)

---

## Requisitos

### Para el frontend
- **Node.js**: `>=22.23.4` (según el campo `engines` de `package.json`)
- **npm**: incluido con Node.js

### Para el backend (`palcole-backend`)
- **JDK 25** configurado (`JAVA_HOME`)
- **MySQL 8** en ejecución en `localhost:3306`
- Maven Wrapper incluido en el repositorio del backend (`mvnw` / `mvnw.cmd`)
- Cuenta de **Cloudinary** (opcional, necesaria solo para subir imágenes de artículos)

---

## Instalación y puesta en marcha

### 1. Arrancar el backend (`palcole-backend`)

1. Crea el esquema y carga los datos iniciales en MySQL 8 (en la carpeta del backend):

   ```bash
   mysql -u root -p < src/main/resources/db/mysql/schema.sql
   mysql -u root -p < src/main/resources/db/mysql/data.sql
   ```

2. Revisa `src/main/resources/application.yaml` si tu instancia de MySQL utiliza credenciales distintas de `root` / `root`.
3. (Opcional) Define `CLOUDINARY_URL` si vas a probar la subida de imágenes:

   ```powershell
   # Windows PowerShell
   $env:CLOUDINARY_URL = "cloudinary://<api_key>:<api_secret>@<cloud_name>"
   ```

   ```bash
   # Linux / macOS
   export CLOUDINARY_URL="cloudinary://<api_key>:<api_secret>@<cloud_name>"
   ```

4. Inicia el servidor Spring Boot:

   ```powershell
   # Windows
   .\mvnw.cmd spring-boot:run
   ```

   ```bash
   # Linux / macOS
   ./mvnw spring-boot:run
   ```

El backend quedará disponible en `http://localhost:8080/api/v1` y la documentación Swagger UI en `http://localhost:8080/swagger-ui/index.html`.

### 2. Instalar y arrancar el frontend (`palcole-astro`)

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea el archivo `.env` a partir de `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Arranca el servidor de desarrollo:

   ```bash
   npm run dev
   ```

La aplicación estará disponible en `http://localhost:4321`.

---

## Variables de entorno

Las variables públicas usadas por el cliente Astro se definen en `.env.example`:

| Variable | Valor de ejemplo | Descripción |
| --- | --- | --- |
| `PUBLIC_API_URL` | `http://localhost:8080/api/v1` | URL base de la API REST del backend. |
| `PUBLIC_AUTH_API_URL` | `http://localhost:8080/api/v1/auth` | URL base de los endpoints de autenticación (`/login`, `/register`, `/me`, `/refresh`). |

> Si no se definen en `.env`, los servicios del frontend utilizan `http://localhost:8080/api/v1` y `http://localhost:8080/api/v1/auth` como valores por defecto en desarrollo local.

---

## Scripts disponibles

Todos los comandos se ejecutan desde la raíz del proyecto:

| Comando | Acción |
| --- | --- |
| `npm install` | Instala las dependencias del proyecto. |
| `npm run dev` | Inicia el servidor de desarrollo local en `http://localhost:4321`. |
| `npm run build` | Genera la compilación de producción en `./dist/`. |
| `npm run preview` | Sirve localmente la build generada para previsualizarla. |
| `npm run astro ...` | Ejecuta comandos del CLI de Astro (`astro --help`, etc.). |

---

## Conexión con el backend

### Endpoints integrados

| Área | Endpoints consumidos (`/api/v1`) | Uso en el frontend |
| --- | --- | --- |
| **Autenticación** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me` | Registro, inicio de sesión, renovación automática de tokens y comprobación de sesión (`/auth`, `/profile`). |
| **Perfil propio** | `GET /users/{userId}`, `PUT /users/{userId}`, `PUT /users/me/password` | Carga de perfil (incluido centro educativo), edición de `username`/`email` y cambio de contraseña (`/perfil/editar`). |
| **Perfil público y reseñas** | `GET /users/public/{userId}`, `GET /reviews/users/{revieweeId}` | Perfil público de vendedor, artículos activos y reseñas (`/profile`, `/seller-profile`, `/seller-reviews`). |
| **Mercado y artículos** | `GET /academic-items/`, `GET /academic-items/explore`, `GET /academic-items/{itemId}`, `POST /academic-items/` (multipart), `GET /categories/` | Listado con filtros, exploración, detalle de artículo y publicación con imágenes (`/market`, `/academicItem`, `/sell`). |
| **Promociones** | `GET /promotions/`, `GET /categories/` | Catálogo de descuentos y filtrado por categoría/porcentaje (`/promotions`). |
| **Favoritos** | `GET/POST/DELETE /favorite-items/{userId}/{itemId}`, `GET/POST/DELETE /favorite-promotions/{userId}/{promotionId}` | Marcado y consulta de artículos y promociones favoritas (`/market`, `/promotions`, `/favorites`, `/academicItem`). |
| **Transacciones y chat** | `POST /marketplace-transactions/items/{itemId}/reserve`, `POST /conversations/`, `POST /messages/` | Reserva de artículos e inicio/envío de mensajes (`/academicItem`, `/inbox`). |

### Limitaciones / endpoints pendientes en el backend actual

- **Buzón (`/inbox`)**: `src/services/messageService.ts` requiere `GET /api/v1/conversations/mine` y `GET /api/v1/conversations/{conversationId}/messages`, rutas que actualmente no están expuestas en `ConversationController` ni `MessageController`.
- **Edición de perfil (`/perfil/editar`)**: `PUT /api/v1/users/{userId}` (`UpdateOwnProfileDTO`) solo permite actualizar `username`, `email` y `password`. Campos visuales como avatar, nombre/apellidos, teléfono, biografía, curso, ubicación o preferencias de notificación no tienen soporte en el backend actual.

---

## Estructura de carpetas

```text
palcole-astro/
├── .env.example
├── .gitignore
├── astro.config.mjs
├── package.json
├── package-lock.json
├── public/
│   └── images/                  # Iconos, logotipo e imágenes estáticas
└── src/
    ├── components/              # Componentes Astro organizados por módulo
    │   ├── academic-item/       # Detalle de artículo y reserva
    │   ├── auth/                # Login, registro y estado de sesión
    │   ├── home/                # Portada y tarjetas de funcionalidades
    │   ├── inbox/               # Interfaz de mensajería
    │   ├── market/              # Tarjetas del mercadillo
    │   ├── navigation/          # Barra de navegación principal
    │   ├── profile/             # Perfil público y reseñas de vendedor
    │   ├── promotions/          # Tarjetas y página de promociones
    │   ├── sell/                # Formulario de publicación de artículos
    │   └── *.astro              # Secciones y barra lateral de editar perfil
    ├── config/
    │   └── api.ts               # URLs base y rutas de la API
    ├── layouts/
    │   ├── AuthLayout.astro     # Layout de acceso (login/registro)
    │   ├── Layout.astro         # Documento HTML base y paleta global CSS
    │   └── MainLayout.astro     # Layout principal con barra de navegación
    ├── pages/
    │   ├── index.astro          # Página de inicio (/)
    │   ├── auth.astro           # Acceso (/auth)
    │   ├── market.astro         # Mercado (/market)
    │   ├── promotions.astro     # Promociones (/promotions)
    │   ├── favorites.astro      # Favoritos (/favorites)
    │   ├── sell.astro           # Publicar producto (/sell)
    │   ├── inbox.astro          # Buzón de mensajes (/inbox)
    │   ├── academicItem.astro   # Detalle de producto (/academicItem)
    │   ├── profile.astro        # Perfil de usuario (/profile)
    │   ├── perfil/editar.astro  # Edición de perfil (/perfil/editar)
    │   ├── seller-profile.astro # Perfil público de vendedor (/seller-profile)
    │   └── seller-reviews.astro # Reseñas de vendedor (/seller-reviews)
    ├── scripts/
    │   └── profile.ts           # Lógica cliente de edición de perfil
    ├── services/                # Clientes HTTP para la API REST y gestión JWT
    ├── styles/                  # Hojas de estilo por módulo (con CSS responsive)
    ├── types/                   # Tipos TypeScript alineados con los DTOs del backend
    └── utils/                   # Utilidades de renderizado (tarjetas, reseñas)
```
