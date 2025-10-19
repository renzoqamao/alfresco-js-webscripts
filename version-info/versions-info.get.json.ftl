{
  "entries": [
  <#list entries as e>
    {
      "uuid": "${e.uuid?js_string}",
      "contentUrl": <#if e.contentUrl??>"${e.contentUrl?js_string}"<#else>null</#if>,
      "filePath": <#if e.filePath??>"${e.filePath?js_string}"<#else>null</#if>,
      "mimetype": <#if e.mimetype??>"${e.mimetype?js_string}"<#else>null</#if>,
      "size": <#if e.size??>${e.size}<#else>null</#if>,
      "versionLabel": <#if e.versionLabel??>"${e.versionLabel?js_string}"<#else>null</#if>,
      "inTrashcan": ${e.inTrashcan?c},
      "store": "${e.store?js_string}"
    }<#if e_has_next>,</#if>
  </#list>
  ]
}
