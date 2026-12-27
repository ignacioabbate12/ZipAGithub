# ZipAGitHub para el celular

La misma idea que la app de la compu: elegís un `.zip`, marcás qué archivos subir y van a tu
repositorio de GitHub en un solo commit. Funciona en Android y en iPhone, y se instala como una app.

## Ponerla en línea (una sola vez, desde la compu)

La app se aloja gratis en **GitHub Pages**, en tu propia cuenta.

1. En GitHub, creá un repositorio nuevo llamado **`zipagithub-movil`**, **público**
   (GitHub Pages gratis solo funciona con repos públicos; no hay ningún dato tuyo en estos archivos).
2. Subile el contenido de este zip. Lo más fácil es con tu **ZipAGitHub de la compu**: elegís este zip,
   repositorio `TU_USUARIO/zipagithub-movil`, y **Subir**.
3. En el repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   rama **main**, carpeta **/ (root)** → **Save**.
4. Esperá 1 o 2 minutos. Tu app queda en:
   **`https://TU_USUARIO.github.io/zipagithub-movil/`**

## Instalarla en el celular

- **Android (Chrome):** abrí esa dirección → menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").
- **iPhone (Safari):** abrí esa dirección → botón **Compartir** → **Agregar a inicio**.

Queda con el ícono de ZipAGitHub, como cualquier otra app.

## Usarla

1. **Elegí el ZIP** (de Descargas, WhatsApp, Drive…).
2. **Marcá qué archivos subir.** Están todos marcados. Tocá una carpeta para abrirla;
   su casilla marca o desmarca todo lo que tiene adentro.
3. **Subir a GitHub.** La primera vez abrí **⚙ Configuración de GitHub**, pegá tu token
   (podés usar el mismo de la compu), tocá **Mis repos** y elegí el repositorio.
   Marcá "Recordar el token" para no pegarlo cada vez.

**Android:** también podés mandar un zip directamente desde otra app con **Compartir → ZipAGitHub**.

## Bueno saber

- Igual que en la compu: si el zip trae todo dentro de una carpeta, se quita esa carpeta extra;
  solo se suben los archivos que cambiaron; y "Borrar del repo…" no borra los que solo desmarcaste.
- El token se guarda **solo en tu teléfono** (si marcás "Recordar") y solo se envía a GitHub.
- En el celular no hace falta extraer el zip para subirlo. Si tu navegador lo permite, aparece
  el botón **Guardar los archivos en una carpeta del teléfono**; en la mayoría de los celulares no aparece.
- Límites: archivos de hasta 100 MB (límite de GitHub) y zips de hasta unos pocos cientos de MB,
  según la memoria del teléfono. No abre zips con contraseña.
- Para actualizar la app más adelante, subí la versión nueva al mismo repo `zipagithub-movil`.
