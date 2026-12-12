# PalCole | Reseñas de perfil

## Desarrollo

```sh
npm install
npm run dev
```

El servidor de desarrollo usa el puerto `4322` y reenvía las peticiones `/api`
a `http://localhost:8080` mediante el proxy de Vite, conservando el origen de
la sesión local y evitando depender de CORS en el navegador. Si el backend está
en otra dirección, configura `API_PROXY_TARGET` en `.env` (consulta
`.env.example`).

`npm run build` genera una versión estática. En producción, el servidor que
aloje la página debe reenviar las peticiones `/api` al backend; el proxy de
desarrollo de Vite no forma parte del build estático.

## API utilizada

- `GET /api/v1/auth/me` identifica al usuario mediante el JWT de
  `localStorage.access_token`.
- `GET /api/v1/reviews/users/{revieweeId}` lista sus reseñas recibidas.
- `GET /api/v1/users/public/{userId}` obtiene el nombre público del autor.
- `GET /api/v1/marketplace-transactions/{transactionId}` identifica al
  comprador, vendedor y artículo asociado.
- `GET /api/v1/academic-items/{itemId}` obtiene el nombre y la imagen del
  artículo. El enlace del producto apunta a este recurso mientras no exista
  una página de detalle de producto en este proyecto.

La vista de reseñas enviadas no puede consultar datos: el backend no expone un
endpoint que liste reseñas por autor. La solución propuesta es añadir una
consulta autenticada filtrada por el usuario del token (por ejemplo,
`GET /api/v1/reviews/me`), sin aceptar un ID de usuario proporcionado por el
cliente.

El backend entrega los JWT en el cuerpo de la respuesta de login y opera sin
estado; no configura cookies. Por eso esta versión mantiene el token en
`localStorage` y carga los datos en el navegador. Para renderizar el perfil
desde la primera respuesta HTML, el flujo de login tendría que emitir una cookie
`HttpOnly` y Astro necesitaría ejecutarse con SSR para leerla en el servidor.

Los nombres de avatar se muestran con iniciales porque los DTO públicos no
incluyen una URL de avatar. El promedio y el desglose por estrellas se calculan
a partir de las reseñas recibidas.
