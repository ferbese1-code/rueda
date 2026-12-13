# Mis datos de entrenamiento (servidor propio)

Servidor gratuito en Cloudflare Workers (plan Free) con base de datos D1:

- recoge de **Garmin Connect** (API personal) las actividades y la salud diaria cada 3 horas;
- recibe de la app **Rueda** cada salida de rodillo (con los pedales Favero y los bloques);
- es un **conector para Claude** (`/mcp`), protegido con contraseña, para que el entrenador lea los datos.

Nada de esto lleva claves: los secretos se ponen solo en el panel de Cloudflare.

## Puesta en marcha (una vez)

1. Cuenta gratis en Cloudflare. Entra una vez en **Workers y Pages** (crea tu subdominio `….workers.dev`).
2. Token de API: plantilla **Edit Cloudflare Workers** y añade **Cuenta · D1 · Editar**.
3. En GitHub, secretos del repositorio: `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
4. Lanza el flujo **Servidor de mis datos (Cloudflare)** (o haz cualquier cambio en `servidor/`). Crea la base de datos, las tablas y publica.
5. En Cloudflare › Workers › `rueda-datos` › Ajustes › Variables y secretos, añade dos secretos:
   - `CLAVE`: la contraseña del servidor (larga);
   - `GARMIN_API_KEY`: la clave personal de Garmin Connect (Ajustes › Personal API Key).
6. En Claude: Ajustes › Conectores › Añadir conector personalizado › `https://rueda-datos.<tu-subdominio>.workers.dev/mcp`.
7. En la app Rueda: Ajustes › Mis datos › la misma dirección y la contraseña.

La clave de Garmin caduca (como mucho al año): Garmin avisa por correo una semana antes; se crea otra y se cambia el secreto.

## Desarrollo

`npm install`, `npx wrangler d1 migrations apply rueda-datos --local`, `npx wrangler dev --test-scheduled` (con `.dev.vars`: `CLAVE`, `GARMIN_API_KEY` y, para pruebas, `GARMIN_BASE`). Pruebas: `npm test`.

Límite del plan gratuito: 10 ms de procesador por llamada. Por eso los cálculos pesados (mejores potencias, NP, bloques) los hace la app antes de enviar; el servidor solo guarda y consulta.
