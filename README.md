# alfresco-js-webscripts

A small set of **Repository JavaScript Web Scripts** for **content diagnostics** in Alfresco Content Services.
Includes utilities to:

* Retrieve the real `contentUrl` (including `store://...`) of a node by **UUID**.
* Perform a *reverse lookup* from a **`contentUrl` suffix (UUID.bin)** to the **nodes** that reference it.
* List **versions** of a node with their `contentUrl`, size, mimetype, versionLabel,store,etc.

> All endpoints are published under `/custom/js/...` and require authentication (**admin** profile in descriptors).

## Endpoints

### 1) Get contentUrl by UUID

**GET** `/alfresco/service/custom/js/content-url/{uuid}`
Returns the `contentUrl` (ideally `store://...`), `mimetype`, and `size`.

* Descriptor (URL, auth, family).
* Logic (JS): tries Script API first, then falls back to `NodeService`/`ContentService`.

**Example (curl)**

```bash
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/content-url/1a0b110f-1e09-4ca2-b367-fe25e4964a4e" \
  -H "Accept: application/json"
```

**Response (field summary)**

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

### 2) UUID by contentUrl (reverse lookup)

**GET** `/alfresco/service/custom/js/uuid-by-contenturl?file=<uuid[.bin]>`
Searches for nodes whose `contentUrl` **contains** the suffix `<uuid>.bin`.
The parameter accepts the **UUID** only — the Web Script automatically appends `.bin` and validates it with a **regex**.
Returns a list of **`nodeId`, `uuid`, `storeId`, `contentUrl`**.

* Descriptor (URL, auth, family + curl example).
* Logic (JS): uses a parameterized SQL `LIKE` query, builds a `JdbcTemplate` from the `dataSource` bean.

**Examples (curl)**

```bash
# Passing UUID
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/uuid-by-contenturl?file=cdaace56-2d03-48eb-aace-562d0378eb1a" \
  -H "Accept: application/json"

# Passing UUID.bin (equivalent)
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/uuid-by-contenturl?file=cdaace56-2d03-48eb-aace-562d0378eb1a.bin" \
  -H "Accept: application/json"
```

**Response (field summary)**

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
### 3) Versions info by UUID

**GET** `/alfresco/service/custom/js/versions-info/{uuid}`
Lists the **current** entry and any **versioned** ones with `contentUrl`, `mimetype`, `size`, `versionLabel`, `store`, `inTrashcan`, and, if available, the resolved `filePath`.

* Descriptor (URL, auth, family + curl example in description).
* Logic (JS): finds the node in `workspace` or `archive`, uses `VersionService`, resolves `store://` and optionally physical path.

**Example (curl)**

```bash
curl -u admin:admin \
  "http://localhost:8080/alfresco/service/custom/js/versions-info/851186e4-0148-46f7-9186-e40148e6f745" \
  -H "Accept: application/json"
```

**Response (field summary)**

```json
{
  "entries": [
    {
      "uuid": "....",            // versioned or current
      "contentUrl": "store://...",
      "filePath": "/opt/alf_data/....bin",  // experimental
      "mimetype": "application/pdf",
      "size": 12345,
      "versionLabel": "1.2",
      "inTrashcan": false,
      "store": "workspace://version2Store"
    },
    { "... current entry ..." }
  ]
}
```

## Installation

1. Copy the files into your repo AMP/JAR, keeping the structure:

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
> 💡 **Note:** You can also deploy it by placing the files in `/shared/classes/alfresco/extension/templates/`.


2. Ensure the descriptors are configured with **`<authentication>admin</authentication>`** (they already are).

3. Deploy the module and **restart** the repository.

> Descriptors already include `family` and default `json` format. Curl examples are embedded in the `description` for `content-url` and `versions-info`.

---

## Usage (HTTP)

* Prefix: `/alfresco/service` (or `/alfresco/s` for short URL).
* Authentication: **Basic** (`-u user:pass`) or `alf_ticket`/Bearer depending on setup.
* Format: JSON (add `-H "Accept: application/json"`).

**Quick examples**

```bash
# 1) content-url
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/content-url/<uuid>" \
  -H "Accept: application/json"

# 2) uuid-by-contenturl (UUID or UUID.bin)
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/uuid-by-contenturl?file=<uuid>" \
  -H "Accept: application/json"

# 3) versions-info
curl -u admin:admin \
  "http://<host>:<port>/alfresco/service/custom/js/versions-info/<uuid>" \
  -H "Accept: application/json"
```

---

## Security Notes

* Endpoints are **restricted to admins**. Modify `<authentication>` at your own risk.
* `uuid-by-contenturl` validates via **regex** and uses a **parameterized** `LIKE` to prevent *SQL injection*.
* `content-url` and `versions-info` **do not modify** the repository; they only read data and properties.


## Troubleshooting

* **`Packages` is `null` or `undefined` after deployment**
  → If Alfresco is **not restarted** after deploying new Web Script files — or if the scripts are not properly reloaded from the **file system classpath** — the server’s JavaScript runtime (Rhino/Nashorn) will not have access to Java classes.
  As a result, any call such as:

  ```javascript
  Packages.org.springframework.jdbc.core.JdbcTemplate
  ```

  will fail with a `TypeError` (e.g., *Cannot read property ... of null*).
  To fix this:

  * Always **restart the repository** after deploying new Web Scripts that reference Java classes.
  * Alternatively, use the **Web Script reindex endpoint** (`/alfresco/service/index`) to force a full reload of the Web Script registry.
    Once reloaded, the `Packages` namespace will correctly expose all Java classes under the Alfresco runtime.
