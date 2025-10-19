# alfresco-js-webscripts

Un pequeño conjunto de **Web Scripts JavaScript del Repositorio** para **diagnóstico de contenido** en Alfresco Content Services.
Incluye utilidades para:

* Recuperar la `contentUrl` real (incluyendo `store://...`) de un nodo por **UUID**.
* Realizar una *búsqueda inversa* desde un **sufijo de `contentUrl` (UUID.bin)** hacia los **nodos** que lo referencian.
* Listar las **versiones** de un nodo con su `contentUrl`, tamaño, tipo MIME, etiqueta de versión, almacén, etc.

> Todos los endpoints se publican bajo `/custom/js/...` y requieren autenticación (**perfil admin** en los descriptores).

## Endpoints

### 1) Obtener contentUrl por UUID

**GET** `/alfresco/service/custom/js/content-url/{uuid}`
Devuelve el `contentUrl` (idealmente `store://...`), `mimetype` y `size`.

* Descriptor (URL, autenticación, familia).
* Lógica (JS): intenta primero con la API de Script, luego recurre a `NodeService` / `ContentService`.

**Ejemplo (curl)**

```bash
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/content-url/1a0b110f-1e09-4ca2-b367-fe25e4964a4e" \
  -H "Accept: application/json"
```

**Respuesta (resumen de campos)**

```json
{
  "entry": {
    "contentUrl": "store://2025/10/19/18/48/....bin",
    "filePath": "/opt/alf_data/contentstore/2025/10/19/18/48/....bin",  // experimental | -> null
    "mimetype": "application/pdf",
    "size": 123456
  }
}
```

### 2) UUID por contentUrl (búsqueda inversa)

**GET** `/alfresco/service/custom/js/uuid-by-contenturl?file=<uuid[.bin]>`
Busca los nodos cuyo `contentUrl` **contiene** el sufijo `<uuid>.bin`.
El parámetro acepta solo el **UUID** — el Web Script agrega automáticamente `.bin` y lo valida con una **expresión regular**.
Devuelve una lista con **`nodeId`, `uuid`, `storeId`, `contentUrl`**.

* Descriptor (URL, autenticación, familia + ejemplo curl).
* Lógica (JS): usa una consulta SQL `LIKE` con parámetros y construye un `JdbcTemplate` a partir del bean `dataSource`.

**Ejemplos (curl)**

```bash
# Pasando UUID
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/uuid-by-contenturl?file=cdaace56-2d03-48eb-aace-562d0378eb1a" \
  -H "Accept: application/json"

# Pasando UUID.bin (equivalente)
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/uuid-by-contenturl?file=cdaace56-2d03-48eb-aace-562d0378eb1a.bin" \
  -H "Accept: application/json"
```

**Respuesta (resumen de campos)**

```json
{
  "file": "cdaace56-2d03-48eb-aace-562d0378eb1a.bin",
  "count": 1,
  "entries": [
    {
      "nodeId": "1159",
      "uuid": "851186e4-0148-46f7-9186-e40148e6f745",
      "storeId": "6",
      "contentUrl": "store://2025/10/19/18/48/cdaace56-....bin"
    }
  ]
}
```
### 3) Información de versiones por UUID

**GET** `/alfresco/service/custom/js/versions-info/{uuid}`
Lista la **entrada actual** y cualquier **versión anterior** con `contentUrl`, `mimetype`, `size`, `versionLabel`, `store`, `inTrashcan` y, si está disponible, la ruta física (`filePath`).

* Descriptor (URL, autenticación, familia + ejemplo curl en la descripción).
* Lógica (JS): busca el nodo en `workspace` o `archive`, usa `VersionService`, resuelve `store://` y opcionalmente la ruta física.

**Ejemplo (curl)**

```bash
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/versions-info/851186e4-0148-46f7-9186-e40148e6f745" \
  -H "Accept: application/json"
```

**Respuesta (resumen de campos)**

```json
{
  "entries": [
    {
      "uuid": "....",            // versión o actual
      "contentUrl": "store://...",
      "filePath": "/opt/alf_data/....bin",  // experimental
      "mimetype": "application/pdf",
      "size": 12345,
      "versionLabel": "1.2",
      "inTrashcan": false,
      "store": "workspace://version2Store"
    },
    { "... entrada actual ..." }
  ]
}
```

## Instalación

1. Copia los archivos en tu repositorio AMP/JAR manteniendo la estructura:

   ```
   alfresco/extension/templates/webscripts/custom/js/content-url/
     ├─ content-url.get.desc.xml
     ├─ content-url.get.js
     └─ content-url.get.json.ftl

   alfresco/extension/templates/webscripts/custom/js/uuid-by-contenturl/
     ├─ uuid-by-contenturl.get.desc.xml
     ├─ uuid-by-contenturl.get.js
     └─ uuid-by-contenturl.get.json.ftl

   alfresco/extension/templates/webscripts/custom/js/versions-info/
     ├─ versions-info.get.desc.xml
     ├─ versions-info.get.js
     └─ versions-info.get.json.ftl
   ```

> 💡 Nota: También es posible desplegarlo ubicando los archivos en `/shared/classes/alfresco/extension/templates/`

2. Asegúrate de que los descriptores estén configurados con **`<authentication>admin</authentication>`** (ya lo están).

3. Despliega el módulo y **reinicia** el repositorio.

> Los descriptores ya incluyen `family` y el formato `json` por defecto. Los ejemplos curl están incrustados en la descripción de `content-url` y `versions-info`.

## Uso (HTTP)

* Prefijo: `/alfresco/service` (o `/alfresco/s` para URL corta).
* Autenticación: **Básica** (`-u usuario:contraseña`) o `alf_ticket`/Bearer según configuración.
* Formato: JSON (añadir `-H "Accept: application/json"`).

**Ejemplos rápidos**

```bash
# 1) content-url
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/content-url/<uuid>" \
  -H "Accept: application/json"

# 2) uuid-by-contenturl (UUID o UUID.bin)
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/uuid-by-contenturl?file=<uuid>" \
  -H "Accept: application/json"

# 3) versions-info
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/versions-info/<uuid>" \
  -H "Accept: application/json"
```

## Notas de seguridad

* Los endpoints están **restringidos a administradores**. Modifica `<authentication>` bajo tu propio riesgo.
* `uuid-by-contenturl` valida mediante **regex** y usa un `LIKE` **parametrizado** para prevenir *inyecciones SQL*.
* `content-url` y `versions-info` **no modifican** el repositorio; solo leen datos y propiedades.


## Solución de problemas

* **`Packages` es `null` o `undefined` tras el despliegue**
  → Si Alfresco **no se reinicia** después de desplegar nuevos Web Scripts — o si los scripts no se recargan correctamente desde el **classpath del sistema de archivos** — el motor JavaScript del servidor (Rhino/Nashorn) no tendrá acceso a las clases Java.
  Como resultado, cualquier llamada como:

  ```javascript
  Packages.org.springframework.jdbc.core.JdbcTemplate
  ```

  fallará con un `TypeError` (por ejemplo, *Cannot read property ... of null*).
  Para solucionarlo:

  * Siempre **reinicia el repositorio** tras desplegar nuevos Web Scripts que referencien clases Java.
  * Alternativamente, usa el endpoint de **reindexación de Web Scripts** (`/alfresco/service/index`) para forzar una recarga completa del registro.
    Una vez recargado, el espacio de nombres `Packages` expondrá correctamente todas las clases Java bajo el entorno de ejecución de Alfresco.
