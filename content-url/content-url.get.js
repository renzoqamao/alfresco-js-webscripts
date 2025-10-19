(function () {
  var uuid = (url.templateArgs.uuid || "").trim();
  logger.log("[contenturl] start uuid=" + uuid);

  try {
    if (!uuid) { 
      status.setCode(status.STATUS_BAD_REQUEST, "uuid is required"); 
      logger.warn("[contenturl] uuid missing"); 
      return; 
    }
    if (!/^[0-9a-fA-F-]{36}$/.test(uuid)) { 
      status.setCode(status.STATUS_BAD_REQUEST, "invalid uuid format"); 
      logger.warn("[contenturl] invalid uuid format: " + uuid); 
      return; 
    }

    var nodeRef = "workspace://SpacesStore/" + uuid;
    var node = search.findNode(nodeRef);
    logger.log("[contenturl] nodeRef=" + nodeRef + " found=" + (!!node));
    if (!node) { 
      status.setCode(status.STATUS_NOT_FOUND, "Node not found or not readable"); 
      logger.warn("[contenturl] node not found or not readable"); 
      return; 
    }

    logger.log("[contenturl] node.name=" + node.name + " node.type=" + node.type);

    // --- Values to return ---
    var contentUrl = null, mimetype = null, size = null, filePath = null;

    //  1) Script API (JS): get what is available without Java (usually /d/d..., plus mimetype and size)
    var cd = node.properties["cm:content"];
    logger.log("[contenturl] cm:content present=" + (!!cd));
    if (cd) {
      //  URL (typically a download URL, not the real store URL)
      try {
        if (typeof cd.getContentUrl === "function") {          
          contentUrl = String(cd.getContentUrl());
          logger.log("[contenturl] JS url via getContentUrl=" + contentUrl);
        } else if (typeof cd.getUrl === "function") {
          contentUrl = String(cd.getUrl()); // usually /d/d/...                     
          logger.log("[contenturl] JS url via getUrl=" + contentUrl);
        } else if (typeof cd.contentUrl !== "undefined") {
          contentUrl = String(cd.contentUrl);
          logger.log("[contenturl] JS url via prop contentUrl=" + contentUrl);
        } else if (typeof cd.url !== "undefined") {
          contentUrl = String(cd.url);   // usually /d/d/...                       
          logger.log("[contenturl] JS url via prop url=" + contentUrl);
        }
      } catch (eU) { logger.warn("[contenturl] JS url error: " + eU); }
      // mimetype
      try {
        if (typeof cd.getMimetype === "function") mimetype = String(cd.getMimetype());
        else if (cd.mimetype)                     mimetype = String(cd.mimetype);
        logger.log("[contenturl] mimetype=" + mimetype);
      } catch (eM) { logger.warn("[contenturl] mimetype error: " + eM); }
      // size
      try {
        if (typeof cd.getSize === "function") size = cd.getSize();
        else if (cd.size != null)             size = cd.size;
        logger.log("[contenturl] size=" + size);
      } catch (eS) { logger.warn("[contenturl] size error: " + eS); }
    }

    // 2) Java (NodeService / ContentService): try to obtain the real contentUrl (store://...)
    try {
      var hasPackages = (typeof Packages !== "undefined");
      logger.log("[contenturl] Packages available=" + hasPackages + " current contentUrl=" + contentUrl);

      if (hasPackages) {
        var ctx = Packages.org.springframework.web.context.ContextLoader.getCurrentWebApplicationContext();
        var ContentModel = Packages.org.alfresco.model.ContentModel;

        // 2.a) First, try NodeService.getProperty(..., PROP_CONTENT)
        try {
          var nodeService = ctx.getBean("NodeService");
          var cdNative = nodeService.getProperty(node.nodeRef, ContentModel.PROP_CONTENT); // ContentData
          if (cdNative !== null) {
            var nativeUrl = null;
            try { nativeUrl = String(cdNative.getContentUrl()); } catch (e1) {}
            if (nativeUrl) {
              logger.log("[contenturl] Java ContentData contentUrl=" + nativeUrl);
              contentUrl = nativeUrl; // replace /d/d with store:// when available
            }
            if (mimetype == null) { try { mimetype = String(cdNative.getMimetype()); } catch (e2) {} }
            if (size == null)     { try { size = cdNative.getSize(); } catch (e3) {} }
          } else {
            logger.log("[contenturl] NodeService returned null ContentData");
          }
        } catch (eNS) {
          logger.warn("[contenturl] NodeService path failed: " + eNS);
        }

       // 2.b) If still not store://, try ContentService.getReader(...)
        if (!(contentUrl && contentUrl.indexOf("store://") === 0)) {
          try {
            var contentService = ctx.getBean("ContentService");
            var reader = contentService.getReader(node.nodeRef, ContentModel.PROP_CONTENT);
            if (reader !== null) {
              var readerUrl = null;
              try { readerUrl = String(reader.getContentUrl()); } catch (eCR) {}
              if (readerUrl) {
                logger.log("[contenturl] Java ContentReader contentUrl=" + readerUrl);
                contentUrl = readerUrl;  // if store://, it replaces the /d/d URL
              }
              if (mimetype == null) { try { mimetype = String(reader.getMimetype()); } catch (eRM) {} }
              if (size == null)     { try { size     = reader.getSize(); }          catch (eRS) {} }
            } else {
              logger.log("[contenturl] ContentReader is null");
            }
          } catch (eCS) {
            logger.warn("[contenturl] ContentService path failed: " + eCS);
          }
        }
      }
    } catch (eJava) {
      logger.warn("[contenturl] error while trying Java lookup: " + eJava);
    }

     // 3) Resolve filePath ONLY if contentUrl is store:// and FileContentStore is present || ⚠️ Experimental
    try {
      if (typeof Packages !== "undefined" && contentUrl && contentUrl.indexOf("store://") === 0) {
        var ctx2 = Packages.org.springframework.web.context.ContextLoader.getCurrentWebApplicationContext();
        var fcs = null;
        try { fcs = ctx2.getBean("fileContentStore"); } catch (eNoBean) { logger.log("[contenturl] fileContentStore bean not found"); }
        if (fcs && (fcs instanceof Packages.org.alfresco.repo.content.filestore.FileContentStore)) {
          var root = String(fcs.getRootLocation());
          var File = Packages.java.io.File;
          var rel  = contentUrl.substring("store://".length()).replace(/\//g, File.separator);
          filePath = root + File.separator + rel;
          logger.log("[contenturl] resolved filePath=" + filePath);
        } else {
          logger.log("[contenturl] cannot resolve filePath (no FileContentStore)");
        }
      } else {
        logger.log("[contenturl] skip filePath (no store:// contentUrl)");
      }
    } catch (eMap) {
      logger.warn("[contenturl] filePath mapping error: " + eMap);
    }

    // Normalizar undefined -> null for the model
    if (typeof contentUrl === "undefined") contentUrl = null;
    if (typeof mimetype   === "undefined") mimetype   = null;
    if (typeof size       === "undefined") size       = null;
    if (typeof filePath   === "undefined") filePath   = null;

    model.entry = {
      contentUrl: contentUrl,   // ideally store://... if Java is available
      filePath: filePath,        // resolved only with FileContentStore
      mimetype: mimetype,
      size: size
    };

    logger.log("[contenturl] result contentUrl=" + contentUrl + " filePath=" + filePath + " mimetype=" + mimetype + " size=" + size);

  } catch (e) {
    status.setCode(status.STATUS_INTERNAL_SERVER_ERROR, (e && e.message) ? e.message : "unexpected error");
    logger.error("[contenturl] exception: " + e);
  }
})();
