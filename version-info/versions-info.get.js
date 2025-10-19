(function () {
  var uuid = (url.templateArgs.uuid || "").trim();
  var PREF = "[versions-info] ";  
  function bad(code, msg) { status.setCode(code, msg); logger.log(PREF + msg) ;throw new Error(msg); }

  if (!uuid) bad(status.STATUS_BAD_REQUEST, "uuid is required");
  if (!/^[0-9a-fA-F-]{36}$/.test(uuid)) bad(status.STATUS_BAD_REQUEST, "invalid uuid format");

  // --- main node (may be in workspace or archive) ---
  var baseRefs = [
    "workspace://SpacesStore/" + uuid,
    "archive://SpacesStore/"   + uuid
  ];
  var baseNode = null;
  for (var i = 0; i < baseRefs.length && !baseNode; i++) {
    try { baseNode = search.findNode(baseRefs[i]);  if (baseNode) logger.log(PREF + "Node found in " + baseRefs[i]); } catch (e) {logger.log(PREF + "Error searching for node in " + baseRefs[i] + ": " + e);}
  }
  if (!baseNode) bad(status.STATUS_NOT_FOUND, "Node not found or not readable");

  // Helpers Java
  var hasJava = (typeof Packages !== "undefined");
  var ctx, NodeService, ContentService, ContentModel, VersionService;
  if (hasJava) {
    ctx            = Packages.org.springframework.web.context.ContextLoader.getCurrentWebApplicationContext();
    NodeService    = ctx.getBean("NodeService");
    ContentService = ctx.getBean("ContentService");
    VersionService = ctx.getBean("VersionService");
    ContentModel   = Packages.org.alfresco.model.ContentModel;
    logger.log(PREF + "Java services loaded");
  }

  // Resolve filePath from store://... if FileContentStore está disponible
  function resolveFilePath(contentUrl) {
    
    try {
      if (!hasJava || !contentUrl || contentUrl.indexOf("store://") !== 0) return null;
      var fcs;
      try { fcs = ctx.getBean("fileContentStore"); } catch (e) {  logger.log(PREF + "Could not get fileContentStore: " + e); return null; }
      if (!(fcs instanceof Packages.org.alfresco.repo.content.filestore.FileContentStore)) return null;
      var root = String(fcs.getRootLocation());
      var File = Packages.java.io.File;
      var rel  = contentUrl.substring("store://".length()).replace(/\//g, File.separator);
      return root + File.separator + rel;
    } catch (e) { logger.log(PREF + "Error in resolveFilePath(): " + e); return null; }
  }

  // Try to get ContentData (real URL, mimetype, size) from a given nodeRef
  function readContentData(nRef) {
    var out = { contentUrl: null, mimetype: null, size: null };
    try {
      if (hasJava) {
        // first try NodeService (ContentData)
        try {
          var cd = NodeService.getProperty(nRef, ContentModel.PROP_CONTENT);
          if (cd !== null) {
            try { out.contentUrl = String(cd.getContentUrl()); } catch (e1) {}
            try { out.mimetype   = String(cd.getMimetype());   } catch (e2) {}
            try { out.size       = cd.getSize();               } catch (e3) {}
          }
        } catch (eNS) {logger.log(PREF + "Error NodeService.getProperty(): " + eNS); }

        // fallback con ContentReader
        if (!(out.contentUrl && out.contentUrl.indexOf("store://") === 0)) {
          try {
            var reader = ContentService.getReader(nRef, ContentModel.PROP_CONTENT);
            if (reader !== null) {
              try { out.contentUrl = String(reader.getContentUrl()); } catch (eCR) {}
              if (out.mimetype == null) { try { out.mimetype = String(reader.getMimetype()); } catch (eRM) {} }
              if (out.size == null)     { try { out.size     = reader.getSize();            } catch (eRS) {} }
            }
          } catch (eCS) {logger.log(PREF + "Error ContentService.getReader(): " + eCS);}
        }
      } else {
        // JS only (cm:content property from Script API, often returns /d/d/... paths)
        var node = search.findNode(String(nRef.toString()));
        var cdjs = node && node.properties["cm:content"];
        if (cdjs) {
          try {
            if (typeof cdjs.getContentUrl === "function") out.contentUrl = String(cdjs.getContentUrl());
            else if (typeof cdjs.contentUrl !== "undefined") out.contentUrl = String(cdjs.contentUrl);
            else if (typeof cdjs.getUrl === "function") out.contentUrl = String(cdjs.getUrl());
          } catch (eU) {}
          try { out.mimetype = cdjs.mimetype ? String(cdjs.mimetype) : (typeof cdjs.getMimetype === "function" ? String(cdjs.getMimetype()) : null); } catch (eM) {}
          try { out.size = (typeof cdjs.getSize === "function") ? cdjs.getSize() : (cdjs.size != null ? cdjs.size : null); } catch (eS) {}
        }
      }
    } catch (e) { logger.log(PREF + "Error in readContentData(): " + e); }
    return out;
  }

  //  Is it in the trashcan? (store = archive)
  function inTrashcan(nRef) {
    try { return String(nRef.getStoreRef().getProtocol()) === "archive"; } catch (e) { logger.log(PREF + "Error in Trashcan(): " + e); return false; }
  }


  // --- collect versions ---
  var entries = [];

  // define the first (current) element
  var currentEntry;
  (function addCurrent() {
    var nRef = baseNode.nodeRef;
    var cd   = readContentData(nRef);
    var fp   = resolveFilePath(cd.contentUrl);
    currentEntry={
      uuid:        String(nRef.getId()),
      contentUrl:  cd.contentUrl,
      filePath:    fp,
      mimetype:    cd.mimetype,
      size:        cd.size,
      versionLabel: (baseNode.hasAspect("cm:versionable") && baseNode.properties["cm:versionLabel"]) || null,
      inTrashcan:  inTrashcan(nRef),
      store:       String(nRef.getStoreRef().toString())
    };
  })();

  // 2) version history (VersionService)
  if (hasJava) {
    try {
        logger.log(PREF + "Getting version history...");
      var vh = VersionService.getVersionHistory(baseNode.nodeRef);
      if (vh !== null) {
        var versions = vh.getAllVersions().toArray();
        for (var i=1; i<versions.length; i++) {
          logger.log(PREF + "Processing version: " + v);
          var v = versions[i];
          var frozen = v.getFrozenStateNodeRef(); // version node (version2Store)
          var cdv = readContentData(frozen);
          var fpath = resolveFilePath(cdv.contentUrl);
          
          entries.push({
            uuid:        String(frozen.getId()),
            contentUrl:  cdv.contentUrl,
            filePath:    fpath,
            mimetype:    cdv.mimetype,
            size:        cdv.size,
            versionLabel: String(v.getVersionLabel()),
            inTrashcan:  false, // versions live in version2Store, not in archive
            store:       String(frozen.getStoreRef().toString()) // typical: workspace://version2Store
          });
        }
        logger.log(PREF + "Versions found: " + (versions.length-1));
      }
    } catch (eVH) {
      // if VersionService failed, skip
      logger.log(PREF + "Error getting versions: " + eVH);
    }
  }
  entries.reverse();
  entries.push(currentEntry);
  model.entries = entries;
})();
