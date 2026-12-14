# PalCole Astro

[![Astro 7.4.13](https://img.shields.io/badge/Astro-7.4.13-6F2DBD?style=flat-square&logo=astro&logoColor=white)](#stack-tecnológico)
[![TypeScript](https://img.shields.io/badge/TypeScript-3278C6?style=flat-square&logo=typescript&logoColor=white)](#stack-tecnológico)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.23.4-43853D?style=flat-square&logo=nodedotjs&logoColor=white)](#puesta-en-marcha)
[![CSS](https://img.shields.io/badge/CSS-663399?style=flat-square&logo=css&logoColor=white)](#stack-tecnológico)
[![API REST](https://img.shields.io/badge/API-REST-2F7A4B?style=flat-square)](#integración-con-el-backend)

Frontend del mercadillo escolar **PalCole**, proyecto de 2.º de DAW para la comunidad educativa de Santa Joaquina de Vedruna. Desde esta web se puede explorar material de segunda mano, publicar anuncios, guardar favoritos y acordar entregas en el centro mediante el buzón.

[Backend Spring Boot](https://github.com/Student-Pocket-Loop/palcole-backend) · [Panel de administración React](https://github.com/Student-Pocket-Loop/palcole-react) · [Licencia](LICENSE)

## Índice

1. [Puesta en marcha](#puesta-en-marcha)
2. [Demo del mercadillo](#demo-del-mercadillo)
3. [Funcionalidades y rutas](#funcionalidades-y-rutas)
4. [Stack tecnológico](#stack-tecnológico)
5. [Arquitectura](#arquitectura)
6. [Estructura del proyecto](#estructura-del-proyecto)
7. [Autenticación y sesión](#autenticación-y-sesión)
8. [Integración con el backend](#integración-con-el-backend)
9. [Verificación y compilación](#verificación-y-compilación)
10. [Diagnóstico](#diagnóstico)
11. [Licencia](#licencia)

## Puesta en marcha

Necesitas Git, npm y **Node.js 22.23.4 o posterior**, según `package.json`. Para probar el inicio de sesión, el mercado y el resto de funciones conectadas, también necesitas la API de PalCole en ejecución.

### 1. Preparar el backend

Sigue la [puesta en marcha de PalCole Backend](https://github.com/Student-Pocket-Loop/palcole-backend#puesta-en-marcha) para configurar MySQL, cargar los datos de demostración y arrancar la API. Su dirección local es `http://localhost:8080/api/v1`. Puedes comprobar que responde en [el endpoint público](http://localhost:8080/api/v1/main/public).

### 2. Instalar el frontend

```bash
git clone https://github.com/Student-Pocket-Loop/palcole-astro.git
cd palcole-astro
npm ci
```

Crea un archivo `.env` en la raíz a partir de [`.env.example`](.env.example). Para el entorno local, utiliza estos valores:

```dotenv
PUBLIC_API_URL=http://localhost:8080/api/v1
PUBLIC_AUTH_API_URL=http://localhost:8080/api/v1/auth
```

| Variable | Uso | Valor local por defecto |
| --- | --- | --- |
| `PUBLIC_API_URL` | URL base de los recursos de la API. Incluye `/api/v1`. | `http://localhost:8080/api/v1` |
| `PUBLIC_AUTH_API_URL` | URL base del servicio de autenticación. | La URL base de la API con `/auth` al final. |

Ambas variables se exponen al navegador. Las credenciales de MySQL y Cloudinary se configuran en el backend. Reinicia Astro si modificas `.env` mientras el servidor está activo.

### 3. Arrancar Astro

```bash
npm run dev -- --background
```

Abre [http://localhost:4321](http://localhost:4321). Puedes usar `npm run astro -- dev status` para consultar el estado, `npm run astro -- dev logs` para revisar los mensajes y `npm run astro -- dev stop` para detener el servidor.

## Demo del mercadillo

Las cuentas siguientes están disponibles al cargar los datos de ejemplo del backend. La contraseña de demostración es `Abcd1234`.

| Cuenta | Papel en la demo |
| --- | --- |
| `lucia` | Compradora del libro de Java. Puede reservarlo, confirmar la recepción y valorar la entrega. |
| `manuel` | Vendedor del libro. Puede consultarlo en Mi catálogo y hablar con Lucía desde el buzón. |
| `joaquin` | Administrador. Sus tareas de gestión se muestran en el panel React. |

1. Entra como `lucia`, abre **Mercado** y busca el libro de programación de Manuel. Si ya está reservado o entregado, elige otro artículo disponible de otro usuario.
2. En la ficha, pulsa **Comprar**. Revisa el resumen, edita el lugar y el día si quieres proponer una quedada y selecciona **Pago en mano**. Al confirmar se crea una reserva.
3. Pulsa **Chatear con el vendedor** para acordar la entrega. Si preparaste una propuesta de quedada, podrás revisar el borrador y enviarlo desde el buzón.
4. Cuando Lucía reciba el artículo, vuelve a su ficha y pulsa **Confirmar recepción**. La compra se completa y aparece el formulario opcional de valoración con estrellas y comentario.
5. Con la cuenta de Manuel, entra en **Perfil → Mi catálogo** para probar la edición o el borrado de un artículo disponible. Para demostrar el borrado con cualquier versión de la API, publica un anuncio de prueba y elimínalo antes de que tenga transacciones.

## Funcionalidades y rutas

| Pantalla | Ruta | Funciones |
| --- | --- | --- |
| Inicio | `/` | Presentación del proyecto y acceso a sus secciones. |
| Acceso | `/auth` | Registro e inicio de sesión. |
| Mercado | `/market` | Consulta del catálogo y filtros de artículos. |
| Detalle | `/academicItem?id=1` | Galería, datos del vendedor, favoritos, contacto y reserva de artículos disponibles. |
| Promociones | `/promotions` | Consulta de ofertas vigentes y códigos promocionales. |
| Favoritos | `/favorites` | Artículos y promociones guardados por el usuario. |
| Vender | `/sell` | Publicación de anuncios con datos del artículo e imágenes. |
| Buzón | `/inbox` | Conversaciones y mensajes para acordar la entrega. |
| Perfil | `/profile` | Datos de la sesión y acceso a la gestión de la cuenta. |
| Mi catálogo | `/perfil/catalogo` | Filtros de disponibles, reservados y entregados. Edición y borrado en los artículos disponibles. |
| Compras y ventas | `/perfil/compras` y `/perfil/ventas` | Historial de transacciones y filtros por estado. |
| Datos y reseñas del perfil | `/perfil/editar` y `/perfil/resenas` | Edición de la cuenta y consulta de valoraciones. |
| Vendedor y valoraciones | `/seller-profile?id=2` y `/seller-reviews?id=2` | Perfil público, anuncios y reseñas. |

El pago se acuerda en persona. Bizum y tarjeta aparecen en el modal como opciones pendientes de integración y muestran un aviso cuando se pulsan.

## Stack tecnológico

| Tecnología | Uso |
| --- | --- |
| Astro 7.4.13 | Rutas por archivos, componentes, layouts y generación de un sitio estático. |
| TypeScript | Tipos de la API y lógica de las interacciones en el navegador. |
| HTML y CSS | Componentes, estilos adaptables y paleta compartida de PalCole. |
| Vite | Procesamiento de los scripts y estilos durante el desarrollo y la compilación. |
| Node.js y npm | Entorno de desarrollo e instalación de dependencias. |
| API REST de PalCole | Sesión, artículos, promociones, favoritos, transacciones, reseñas y chat. |

## Arquitectura

Las páginas `.astro` definen rutas y componen layouts con los componentes de cada pantalla. Los scripts del navegador gestionan formularios, filtros y diálogos. Las llamadas HTTP viven en `src/services` y los contratos de sus datos en `src/types`.

Por ejemplo, al reservar un artículo, el formulario de la ficha llama a `academicItemService`. El servicio añade el token de sesión, llama a la API y devuelve la transacción. La ficha cambia a **Reservado** cuando recibe la confirmación del servidor. Las reglas de negocio y el control de permisos se aplican en Spring Boot.

## Estructura del proyecto

```text
palcole-astro/
├── public/images/  Recursos gráficos, logotipos e iconos
├── src/
│   ├── components/ Componentes por funcionalidad
│   ├── config/     Configuración de la API y rutas de autenticación
│   ├── layouts/    Estructura compartida, navegación y paleta
│   ├── pages/      Rutas de Astro
│   ├── scripts/    Interacciones de páginas como Mi catálogo
│   ├── services/   Llamadas HTTP y gestión de sesión
│   ├── styles/     Hojas de estilo por pantalla o funcionalidad
│   ├── types/      Tipos de dominio y de respuestas de la API
│   └── utils/      Funciones de presentación y transformación
├── .env.example
├── astro.config.mjs
├── package.json
└── package-lock.json
```

## Autenticación y sesión

El formulario de acceso envía las credenciales a la API y `tokenService.ts` mantiene el token de acceso, el token de renovación y su vencimiento en `sessionStorage`. Los servicios autenticados usan `withAccessToken` para enviar `Authorization: Bearer`, renovar la sesión si corresponde y reintentar la petición cuando el servidor rechaza el token de acceso.

Cerrar sesión limpia los datos locales de la sesión. Las vistas privadas y las acciones como reservar validan que haya una sesión. El backend comprueba, además, que el usuario tenga permiso para actuar sobre ese recurso.

## Integración con el backend

| Flujo | Petición principal |
| --- | --- |
| Iniciar sesión y renovar | `POST /auth/login` y `POST /auth/refresh` |
| Explorar el mercadillo | `GET /academic-items/explore` |
| Publicar un artículo | `POST /academic-items/` |
| Editar o eliminar un artículo | `PUT /academic-items/{id}` o `DELETE /academic-items/{id}` |
| Reservar | `POST /marketplace-transactions/items/{itemId}/reserve` |
| Consultar las transacciones propias | `GET /marketplace-transactions/mine` |
| Confirmar la recepción | `POST /marketplace-transactions/{transactionId}/complete` |
| Publicar una valoración | `POST /reviews/` |
| Consultar el buzón | `GET /conversations/mine` |

Las rutas de la tabla son relativas a `/api/v1`. La publicación envía `multipart/form-data` con los datos del anuncio en la parte `item` y los archivos en `images`. Astro envía los archivos al backend, que gestiona su almacenamiento.

Las operaciones desde **Mi catálogo** se muestran para los artículos disponibles. La API puede rechazar una edición o un borrado si el estado cambió desde que se cargó la página. El borrado de un anuncio disponible con una reserva cancelada requiere la versión del backend que admite esa operación.

## Verificación y compilación

| Comando | Resultado |
| --- | --- |
| `npm ci` | Instala las dependencias de `package-lock.json`. |
| `npm run dev -- --background` | Arranca el entorno de desarrollo. |
| `npm run build` | Compila las páginas estáticas en `dist/`. |
| `npm run preview` | Sirve la compilación para revisarla en local. |

Para revisar un cambio funcional, compila el sitio y recorre el apartado de la demo afectado con la API local. Al desplegar `dist/`, configura las URL públicas del backend antes de compilar y autoriza el origen del frontend en la configuración CORS de la API.

## Diagnóstico

| Síntoma | Qué comprobar |
| --- | --- |
| El mercado o el inicio de sesión no cargan | Comprueba que Spring Boot esté en ejecución y que las URL de `.env` incluyan los prefijos indicados. |
| El navegador bloquea una petición por CORS | Comprueba que el origen exacto del frontend, incluido el puerto, figure entre los orígenes permitidos en el backend. |
| La sesión ha caducado | Vuelve a iniciar sesión si el token de renovación ya no es válido. |
| El backend devuelve `403` | Revisa que la cuenta sea la propietaria del anuncio o la participante autorizada en la operación. |
| El backend devuelve `409` | Recarga el artículo y comprueba su estado o su historial antes de repetir la operación. |
| Las fotos de ejemplo no cargan | Comprueba la conexión a Internet, ya que el conjunto de demostración incluye URL externas. |

## Licencia

El código se distribuye bajo la [GNU General Public License, versión 3](LICENSE).
