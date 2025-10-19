(function () {
  var PREF = "[uuid-by-contenturl] ";
  function bad(code, msg) { status.setCode(code, msg); logger.log(PREF + msg); throw new Error(msg); }

  // Param: ?file=<uuid> o <uuid>.bin (only the suffix of content_url)
  var file = (args.file || "").trim();
  if (!file) bad(status.STATUS_BAD_REQUEST, "Missing 'file' parameter");

  // --- Regex validations ---
  var UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  var UUID_BIN_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.bin$/;

  // Disallow slashes or wildcard chars (prevents LIKE injection)
  if (/[\\\/%_]/.test(file)) bad(status.STATUS_BAD_REQUEST, "Invalid characters in 'file'");

  //  If it's a raw UUID, append ".bin"
  if (UUID_RE.test(file)) file = file + ".bin";
  if (!UUID_BIN_RE.test(file)) bad(status.STATUS_BAD_REQUEST, "Parameter 'file' must be <uuid> or <uuid>.bin");

  // LIKE '%<uuid>.bin'
  var likePattern = "%" + file;

  // Spring beans → build JdbcTemplate from dataSource
  var ctx = Packages.org.springframework.web.context.ContextLoader.getCurrentWebApplicationContext();
  var DataSource = Packages.javax.sql.DataSource;
  var JdbcTemplate = Packages.org.springframework.jdbc.core.JdbcTemplate;

  var ds = null;
  try { ds = ctx.getBean("dataSource"); } catch (e1) {
    try { ds = ctx.getBean("tenantDbDataSource"); } catch (e2) {
      bad(status.STATUS_INTERNAL_SERVER_ERROR, "No datasource bean available (dataSource/tenantDbDataSource)");
    }
  }
  if (!(ds instanceof DataSource)) bad(status.STATUS_INTERNAL_SERVER_ERROR, "Invalid dataSource bean type");
  logger.log(PREF + "dataSource class = " + ds.getClass().getName());

  var jdbcTemplate = new JdbcTemplate(ds);

  // SQL (your SELECT, with parametrized LIKE)
  var SQL =
    "SELECT n.id AS node_id, " +
    "       n.uuid AS document_uuid, " +
    "       n.store_id AS store_id, " +
    "       u.content_url AS location " +
    "FROM alf_node AS n, " +
    "     alf_node_properties AS p, " +
    "     alf_node_properties AS p1, " +
    "     alf_namespace AS ns, " +
    "     alf_qname AS q, " +
    "     alf_content_data AS d, " +
    "     alf_content_url AS u " +
    "WHERE n.id = p.node_id " +
    "  AND ns.id = q.ns_id " +
    "  AND p.qname_id = q.id " +
    "  AND p.long_value = d.id " +
    "  AND d.content_url_id = u.id " +
    "  AND p1.node_id = n.id " +
    "  AND p1.qname_id IN (SELECT id FROM alf_qname WHERE local_name = 'name') " +
    "  AND u.content_url LIKE ?";

  var rows = jdbcTemplate.queryForList(SQL, [likePattern]); // List<Map<String,Object>>

  // Transform into JSON-friendly objects
  var entries = [];
  var it = rows.iterator();
  while (it.hasNext()) {
    var r = it.next();
    var get = (typeof r.get === "function") ? function(k){return r.get(k);} : function(k){return r[k];};
    entries.push({
       nodeId:     String(get("node_id")),
    uuid:       String(get("document_uuid")),
    storeId:    String(get("store_id")),
    contentUrl: String(get("location"))
    });
  }

  model.file = file;   // normalized to <uuid>.bin
  model.count = entries.length;
  model.entries = entries;
})();
